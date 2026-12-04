/**
 * This file has been extracted and modified from Swagger UI.
 *
 * @license Apache-2.0
 * @see {@link https://github.com/swagger-api/swagger-ui/blob/master/src/core/plugins/samples/fn.js}
 */
import type { OpenAPIDocument, SchemaObject } from '../types.js';

import mergeJSONSchemaAllOf from 'json-schema-merge-allof';

import { isRef, schemaObject } from '../types.js';
import { dereferenceRef, dereferenceRefDeep } from '../utils.js';

import { isFunc, normalizeArray, objectify, usesPolymorphism } from './utils.js';

const sampleDefaults = (genericSample: boolean | number | string) => {
  return (schema: SchemaObject): typeof genericSample => {
    const value = schema.default;
    if (
      (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') &&
      typeof value === typeof genericSample
    ) {
      return value;
    }

    return genericSample;
  };
};

const primitives: Record<string, (arg: SchemaObject) => boolean | number | string> = {
  string: sampleDefaults('string'),
  string_email: sampleDefaults('user@example.com'),
  'string_date-time': sampleDefaults(new Date().toISOString()),
  string_date: sampleDefaults(new Date().toISOString().substring(0, 10)),
  'string_YYYY-MM-DD': sampleDefaults(new Date().toISOString().substring(0, 10)),
  string_uuid: sampleDefaults('3fa85f64-5717-4562-b3fc-2c963f66afa6'),
  string_hostname: sampleDefaults('example.com'),
  string_ipv4: sampleDefaults('198.51.100.42'),
  string_ipv6: sampleDefaults('2001:0db8:5b96:0000:0000:426f:8e17:642a'),
  number: sampleDefaults(0),
  number_float: sampleDefaults(0.0),
  integer: sampleDefaults(0),
  boolean: sampleDefaults(true),
};

const primitive = (schema: SchemaObject) => {
  const objectifiedSchema = objectify(schema);
  const { format } = objectifiedSchema;
  let { type } = objectifiedSchema;

  if (type === 'null') {
    return null;
  } else if (Array.isArray(type)) {
    if (type.length === 1) {
      type = type[0];
    } else {
      // If one of our types is `null` then we should generate a sample for the non-null value.
      if (type.includes('null')) {
        type = type.filter(t => t !== 'null');
      }

      type = type.shift();
    }
  }

  // @todo add support for if `type` is an array
  const fn = primitives[`${type}_${format}`] || primitives[type as string];
  if (isFunc(fn)) {
    return fn(objectifiedSchema);
  }

  return `Unknown Type: ${objectifiedSchema.type}`;
};

/**
 * Collect the types a schema declares, following `$ref`s and `allOf`/`anyOf`/`oneOf` branches.
 *
 * Returns `undefined` when an `anyOf`/`oneOf` branch declares no type, since the value could then
 * be anything.
 */
function getDeclaredTypes(
  schema: unknown,
  definition?: OpenAPIDocument,
  seenRefs = new Set<string>(),
): string[] | undefined {
  const resolved = objectify(dereferenceRef(schema, definition, seenRefs));
  const inferredType = resolved.properties || resolved.additionalProperties ? 'object' : resolved.items ? 'array' : [];
  const types: string[] = [resolved.type ?? inferredType].flat();

  for (const key of ['allOf', 'anyOf', 'oneOf'] as const) {
    for (const branch of resolved[key] ?? []) {
      const branchTypes = getDeclaredTypes(branch, definition, seenRefs);
      if (!branchTypes || (key !== 'allOf' && !branchTypes.length)) {
        return undefined;
      }

      types.push(...branchTypes);
    }
  }

  return types;
}

/**
 * Parse a schema-level example that was written as a JSON-encoded string when the schema says the
 * value is meant to be an array or object.
 */
function parseStringifiedExample(example: unknown, schema: unknown, definition?: OpenAPIDocument) {
  if (typeof example !== 'string' || !/^\s*[[{]/.test(example)) {
    return example;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(example);
  } catch {
    return example;
  }

  const types = getDeclaredTypes(schema, definition);
  const kind = Array.isArray(parsed) ? 'array' : 'object';
  return types && !types.includes('string') && types.includes(kind) ? parsed : example;
}

/**
 * Generate a piece of sample data from a JSON Schema object. If `example` declarations are present
 * they will be utilized, but generally this will generate fake data for the information present in
 * the schema.
 *
 * @param schema JSON Schema to generate a sample for.
 */
export default function sampleFromSchema(
  schema: SchemaObject | boolean,
  opts: {
    /**
     * An OpenAPI definition to use when resolving `$ref` pointers.
     */
    definition?: OpenAPIDocument;

    /**
     * If you wish to include data that's flagged as `readOnly`.
     */
    includeReadOnly?: boolean;

    /**
     * If you wish to include data that's flatted as `writeOnly`.
     */
    includeWriteOnly?: boolean;

    /**
     * Collection of `$ref` pointers to keep track of when dereferencing schemas here in order to
     * prevent infinite loops on circular references
     */
    seenRefs?: Set<string>;
  } = {},
): Record<string, unknown> | unknown[] | boolean | number | string | null | undefined {
  if (typeof schema !== 'object' || schema === null) {
    schema = {};
  }

  const seenRefs = opts.seenRefs || new Set<string>();
  let objectifySchema = objectify(schema);

  // If this is a `$ref` pointer we should make an attempt to resolve it so we can generate a full
  // sample for this schema.
  let refToRelease: string | undefined;
  if (opts.definition && isRef(objectifySchema)) {
    refToRelease = objectifySchema.$ref;
    if (seenRefs.has(refToRelease)) {
      return undefined;
    }

    objectifySchema = dereferenceRef(objectifySchema, opts.definition, seenRefs);
    if (!objectifySchema || isRef(objectifySchema)) {
      return undefined;
    }
  }

  try {
    return sampleFromResolvedSchema(objectifySchema, opts, seenRefs);
  } finally {
    // In order to support generating samples from schemas that have circular references we're
    // releasing our `$ref` from the `seenRefs` store here so, it's re-used again in another
    // top-level property we're processing, we can generated another sample for it.
    if (refToRelease) {
      seenRefs.delete(refToRelease);
    }
  }
}

function sampleFromResolvedSchema(
  schema: Record<string, any>,
  opts: {
    definition?: OpenAPIDocument;
    includeReadOnly?: boolean;
    includeWriteOnly?: boolean;
    seenRefs?: Set<string>;
  },
  seenRefs: Set<string>,
) {
  let { type } = schema;
  const { example, additionalProperties, properties, items } = schema;
  const { includeReadOnly, includeWriteOnly } = opts;

  if (example !== undefined) {
    // Schema-level examples are explicit authored data, so they should win before we try to merge
    // polymorphic schemas. Merged allOf schemas can retain a `$ref` alongside sibling metadata,
    // which would otherwise be dereferenced as a plain ref and drop this example.
    return dereferenceRefDeep(parseStringifiedExample(example, schema, opts.definition), opts.definition, seenRefs);
  }

  const hasPolymorphism = usesPolymorphism(schema);
  if (hasPolymorphism === 'allOf') {
    try {
      const definition = opts.definition;
      const resolvedAllOf = schema.allOf.map((subSchema: SchemaObject) => {
        let sub = objectify(subSchema);
        if (definition && isRef(sub)) {
          // We need to dereference `$ref` pointers before mmerging our schemas together because
          // `json-schema-merge-allof` does not support `$ref` resolutions.
          const resolved = dereferenceRef(sub, definition, new Set<string>());
          if (resolved && !isRef(resolved)) {
            sub = resolved as SchemaObject;
          }
        }

        return sub;
      });

      return sampleFromSchema(
        schemaObject(
          mergeJSONSchemaAllOf(
            { ...schema, allOf: resolvedAllOf },
            {
              resolvers: {
                // Ignore any unrecognized OAS-specific keywords that might be present on the schema
                // (like `xml`).
                defaultResolver: mergeJSONSchemaAllOf.options.resolvers.title,
              },
            },
          ),
        ),
        {
          ...opts,
          seenRefs,
        },
      );
    } catch {
      return;
    }
  } else if (hasPolymorphism) {
    const samples = (schema[hasPolymorphism] as SchemaObject[]).map(s => {
      return sampleFromSchema(s, { ...opts, seenRefs });
    });

    if (samples.length === 1) {
      return samples[0];
    } else if (samples.some(s => s === null)) {
      // If one of our samples is null then we should try to surface the first non-null one.
      return samples.find(s => s !== null);
    }

    // If we still don't have a sample then we should just return whatever the first sample we've
    // got is. The sample might not be a _full_ example but it should be enough to act as a sample.
    return samples[0];
  }

  if (!type) {
    if (properties || additionalProperties) {
      type = 'object';
    } else if (items) {
      type = 'array';
    } else {
      return;
    }
  }

  if (type === 'object' || (Array.isArray(type) && type.includes('object'))) {
    const props = objectify(properties);
    const obj: Record<string, any> = {};
    for (const name in props) {
      if (props?.[name].deprecated) {
        continue;
      }

      if (props?.[name].readOnly && !includeReadOnly) {
        continue;
      }

      if (props?.[name].writeOnly && !includeWriteOnly) {
        continue;
      }

      if (props[name].examples?.length) {
        obj[name] = parseStringifiedExample(props[name].examples[0], props[name], opts.definition);
        continue;
      }

      obj[name] = sampleFromSchema(props[name], { ...opts, seenRefs });
    }

    if (additionalProperties === true) {
      obj.additionalProp = {};
    } else if (additionalProperties) {
      const additionalProps = objectify(additionalProperties);
      const additionalPropVal = sampleFromSchema(additionalProps, { ...opts, seenRefs });

      obj.additionalProp = additionalPropVal;
    }

    return obj;
  }

  if (type === 'array' || (Array.isArray(type) && type.includes('array'))) {
    // `items` should always be present on arrays, but if it isn't we should at least do our best
    // to support its absence.
    if (typeof items === 'undefined') {
      return [];
    }

    if (Array.isArray(items.anyOf)) {
      return items.anyOf.map((i: SchemaObject) =>
        sampleFromSchema(i, {
          ...opts,
          seenRefs,
        }),
      );
    }

    if (Array.isArray(items.oneOf)) {
      return items.oneOf.map((i: SchemaObject) =>
        sampleFromSchema(i, {
          ...opts,
          seenRefs,
        }),
      );
    }

    return [sampleFromSchema(items, { ...opts, seenRefs })];
  }

  if (schema.enum) {
    if (schema.default) {
      return schema.default;
    }

    return normalizeArray(schema.enum as string[])[0];
  }

  if (type === 'file') {
    return;
  }

  return primitive(schema);
}
