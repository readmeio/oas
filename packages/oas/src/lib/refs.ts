import type { OpenAPIDocument, SchemaObject } from '../types.js';

import jsonpointer from 'jsonpointer';

import { isRef } from '../types.js';

import { isPrimitive } from './helpers.js';

/**
 * Normalize a `$ref` pointer (`#/components/schemas/Pet`) into a plain JSON pointer
 * (`/components/schemas/Pet`) so it can be compared against `jsonpath-plus` result pointers, which
 * never carry the leading `#`.
 *
 */
export function toPointer($ref: string): string {
  return $ref.startsWith('#') ? $ref.slice(1) : $ref;
}

/**
 * Decorate component schemas within the API definition with a `x-readme-ref-name` property so we
 * can retin their original schema names during dereferencing or `$ref` resolution operations.
 *
 */
export function decorateComponentSchemasWithRefName(api: OpenAPIDocument): void {
  if (!api?.components?.schemas || typeof api.components.schemas !== 'object') {
    return;
  }

  Object.keys(api.components.schemas).forEach(schemaName => {
    // As of OpenAPI 3.1 component schemas can be primitives or arrays. If this happens then we
    // shouldn't try to add `x-readme-ref-name` properties because we can't. We'll have some data
    // loss on these schemas but as they aren't objects they likely won't be used in ways that
    // would require needing a `title` or `x-readme-ref-name` anyways.
    if (
      isPrimitive(api.components?.schemas?.[schemaName]) ||
      Array.isArray(api.components?.schemas?.[schemaName]) ||
      api.components?.schemas?.[schemaName] === null
    ) {
      return;
    }

    // oxlint-disable-next-line no-unsafe-optional-chaining
    (api.components?.schemas?.[schemaName] as SchemaObject)['x-readme-ref-name'] = schemaName;
  });
}

/**
 * Encode a string to be used as a JSON pointer.
 *
 * @see {@link https://tools.ietf.org/html/rfc6901}
 * @param str String to encode into string that can be used as a JSON pointer.
 */
export function encodePointer(str: string): string {
  return str.replaceAll('~', '~0').replaceAll('/', '~1');
}

/**
 * Decode a JSON pointer string.
 *
 * Per RFC 6901, `~0` is unescaped to `~` and `~1` to `/`. A single-pass replacement is required:
 * the sequence `~01` must decode to `~1` (tilde then one), not `~/`. Replacing `~1` before `~0`
 * would incorrectly turn `~01` into `~/`.
 *
 * @see {@link https://tools.ietf.org/html/rfc6901}
 * @param str String to decode a JSON pointer from
 */
export function decodePointer(str: string): string {
  return str.replace(/~([01])/g, (_, digit) => (digit === '0' ? '~' : '/'));
}

/**
 * Lookup a reference pointer within a JSON object and return the value it resolves to.
 *
 * An empty pointer returns `false`. An external `$ref`, a pointer that does not exist, or a
 * fragment that cannot be decoded throws.
 *
 * @param $ref Reference to look up a schema for.
 * @param definition OpenAPI definition to look for the `$ref` pointer in.
 */
export function findRef($ref: string, definition: OpenAPIDocument | SchemaObject): any {
  let currRef = $ref.trim();
  if (currRef === '') {
    // If this ref is empty, don't bother trying to look for it.
    return false;
  }

  if (currRef.startsWith('#')) {
    // Decode URI fragment representation.
    currRef = decodeURIComponent(currRef.substring(1));
  } else {
    throw new Error(`Could not find a definition for ${$ref}.`);
  }

  const current = jsonpointer.get(definition, currRef);
  if (current === undefined) {
    throw new Error(`Could not find a definition for ${$ref}.`);
  }

  return current;
}

/**
 * Lookup a local reference pointer like `findRef()` does, but only through properties that the
 * definition itself owns.
 *
 * A pointer such as `#/__proto__` resolves to `Object.prototype` with `findRef()`. That is harmless
 * to read from, but the result of this lookup can be handed to code that modifies it.
 *
 * @param $ref Reference to look up.
 * @param definition OpenAPI definition to look for the `$ref` pointer in.
 * @returns The value within the definition, or `undefined` if the pointer is external, malformed,
 *    or does not resolve.
 */
export function findOwnRef($ref: string, definition: OpenAPIDocument | SchemaObject): unknown {
  const ref = $ref.trim();
  if (!ref.startsWith('#')) {
    return undefined;
  }

  let pointer: string;
  try {
    pointer = decodeURIComponent(ref.substring(1));
  } catch {
    return undefined;
  }

  if (pointer === '') {
    return definition;
  } else if (!pointer.startsWith('/')) {
    return undefined;
  }

  let current: unknown = definition;
  for (const token of pointer.substring(1).split('/')) {
    const key = decodePointer(token);
    if (current === null || typeof current !== 'object' || !Object.hasOwn(current, key)) {
      return undefined;
    }

    current = (current as Record<string, unknown>)[key];
  }

  return current;
}

/**
 * Dereference a `$ref` pointer if present, otherwise return the value as-is.
 *
 * This function handles `$ref` pointers on-the-fly without requiring full dereferencing and
 * prevents infinite loops by tracking seen `$ref` pointers and not re-processing circular
 * references.
 *
 * @param value The value that may contain a `$ref` pointer.
 * @param definition OpenAPI definition to look for the `$ref` pointer in.
 * @param seenRefs Optional Set to track `$ref` pointers that have already been processed to prevent circular references.
 * @returns The dereferenced value if it was a `$ref`, otherwise the original value. Returns the original `$ref` if it's circular.
 */
export function dereferenceRef<T>(
  value: T,
  definition?: OpenAPIDocument | SchemaObject,
  seenRefs: Set<string> = new Set<string>(),
): T {
  if (value === undefined) {
    return undefined as T;
  }

  if (isRef(value)) {
    if (!definition) {
      return value as T;
    }

    const ref = value.$ref;

    // If we've seen this `$ref` before then it's circular and we should return the original `$ref`
    // to prevent infinite loops
    if (seenRefs.has(ref)) {
      return value as T;
    }

    // Track this `$ref` as having been seen so we can avoid infinitely processing circular
    // references.
    seenRefs.add(ref);

    try {
      const dereferenced = findRef(ref, definition);

      // If the dereferenced value is itself a `$ref` then recursively dereference it (but with
      // `seenRefs` tracking).
      if (isRef(dereferenced)) {
        return dereferenceRef(dereferenced, definition, seenRefs) as T;
      }

      return {
        ...dereferenced,
      } as T;
    } catch {
      // If dereferencing fails return the original `$ref`.
      return value as T;
    }
  }

  return value;
}

/**
 * Recursively resolve `$ref` pointers inside a given schema.
 *
 * Uses the same `seenRefs` logic as `dereferenceRef` for protection against circular references.
 *
 * @see {@link dereferenceRef}
 */
export function dereferenceRefDeep<T>(
  value: T,
  definition?: OpenAPIDocument | SchemaObject,
  seenRefs: Set<string> = new Set<string>(),
): T {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;

  if (isRef(value)) {
    if (!definition) return value;

    const resolved = dereferenceRef(value, definition, seenRefs);
    if (isRef(resolved)) return resolved as T;

    return dereferenceRefDeep(resolved, definition, seenRefs) as T;
  }

  if (Array.isArray(value)) {
    return value.map(entry => dereferenceRefDeep(entry, definition, seenRefs)) as T;
  }

  const out: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    out[key] = dereferenceRefDeep((value as Record<string, unknown>)[key], definition, seenRefs);
  }

  return out as T;
}

/**
 * Recursively collect all `$ref` pointers in a schema.
 *
 */
export function collectRefsInSchema(schema: unknown): Set<string> {
  const refs = new Set<string>();
  if (!schema || typeof schema !== 'object') return refs;
  const obj = schema as Record<string, unknown>;
  if (isRef(obj)) {
    refs.add(obj.$ref);
  }

  for (const value of Object.values(obj)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        for (const r of collectRefsInSchema(item)) refs.add(r);
      }
    } else if (value && typeof value === 'object') {
      for (const r of collectRefsInSchema(value)) refs.add(r);
    }
  }

  return refs;
}

/**
 * Given a set of `$ref` pointers and a full set of schema objects, mapped to their reference
 * locations, return only the schemas that are transitively referenced from those schemas.
 *
 */
export function filterRequiredRefsToReferenced(
  requiredRefs: Set<string>,
  usedSchemas: Map<string, SchemaObject>,
): Map<string, SchemaObject> {
  const referenced = new Set(requiredRefs);

  let prevSize = 0;
  while (referenced.size > prevSize) {
    prevSize = referenced.size;
    for (const ref of referenced) {
      const schema = usedSchemas.get(ref);
      if (schema) {
        for (const r of collectRefsInSchema(schema)) {
          referenced.add(r);
        }
      }
    }
  }

  const filtered = new Map<string, SchemaObject>();
  for (const ref of referenced) {
    const s = usedSchemas.get(ref);
    if (s !== undefined) {
      filtered.set(ref, s);
    }
  }

  return filtered;
}

/**
 * Parse a `$ref` pointers (e.g. `#/x-definitions/MySchema` or `#/components/schemas/Foo`) into
 * path segments. Returns `null` if the first segment is reserved (we should not embed at root
 * under that key).
 *
 */
function getRefPathSegments(ref: string): string[] | null {
  if (!ref.startsWith('#/')) return null;
  const path = ref
    .slice(2)
    .split('/')
    .map(seg => {
      // We need to decode these segments twice because the first decode is to decode encoded JSON
      // pointer segments, and the second is to decode any URI-encoded segments.
      return decodeURIComponent(decodePointer(seg));
    });

  if (path.length < 2) {
    // We need at least two pieces of a `$ref` for it to be valid. e.g. `#/x-definitions/MySchema`
    // or `#/components/schemas/Foo`.
    return null;
  }

  return path;
}

function isArrayIndexSegment(seg: string): boolean {
  return /^\d+$/.test(seg);
}

function childShouldBeSchemaArray(parentKey: string, childSeg: string | undefined): boolean {
  if (!childSeg || !isArrayIndexSegment(childSeg)) {
    return false;
  }

  return parentKey === 'allOf' || parentKey === 'anyOf' || parentKey === 'oneOf';
}

/**
 * Merge referenced schemas into the root schema at the paths defined by their reference location.
 *
 * @example `#/components/schemas/MySchema` -> `root.components.schemas.MySchema`
 */
export function mergeReferencedSchemasIntoRoot(root: SchemaObject, refToSchema: Map<string, unknown>): void {
  // we need to sort this so parent schemas are placed before child schemas to
  // prevent a parent from overwriting a child's synthetically created path
  // sorting by path depth (shallowest first)
  const sortedEntries = [...refToSchema.entries()].toSorted((a, b) => {
    const aDepth = a[0].split('/').length;
    const bDepth = b[0].split('/').length;
    return aDepth - bDepth;
  });

  for (const [ref, schema] of sortedEntries) {
    const segments = getRefPathSegments(ref);
    if (!segments || segments.length === 0) {
      continue;
    }

    let current: SchemaObject | unknown[] = root;
    let pathInvalid = false;

    for (let i = 0; i < segments.length - 1; i++) {
      const seg = segments[i];
      const nextSeg = segments[i + 1];

      if (Array.isArray(current)) {
        const idx = Number(seg);
        if (!Number.isInteger(idx) || idx < 0) {
          pathInvalid = true;
          break;
        }

        const slot = current[idx];
        if (slot === undefined || slot === null || typeof slot !== 'object' || Array.isArray(slot)) {
          const nextObj: SchemaObject = {};
          current[idx] = nextObj;
          current = nextObj;
        } else {
          current = slot as SchemaObject;
        }

        continue;
      }

      const cur = current as Record<string, unknown>;
      const existing = cur[seg];

      if (childShouldBeSchemaArray(seg, nextSeg)) {
        if (!Array.isArray(existing)) {
          cur[seg] = [];
        }

        current = cur[seg] as unknown[];
        continue;
      }

      let next: Record<string, unknown>;
      if (existing !== undefined && existing !== null && typeof existing === 'object' && !Array.isArray(existing)) {
        next = existing as Record<string, unknown>;
      } else {
        next = {};
        cur[seg] = next;
      }

      current = next as SchemaObject;
    }

    if (pathInvalid) {
      continue;
    }

    const lastSeg = segments[segments.length - 1];
    if (Array.isArray(current)) {
      const idx = Number(lastSeg);
      if (!Number.isInteger(idx) || idx < 0) {
        continue;
      }

      current[idx] = schema;
    } else {
      (current as Record<string, unknown>)[lastSeg] = schema;
    }
  }
}
