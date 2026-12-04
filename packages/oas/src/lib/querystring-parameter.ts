import type { OpenAPIDocument, ParameterObject, SchemaObject } from '../types.js';

import { isOpenAPI32, isRef } from '../types.js';

import { cloneObject } from './clone-object.js';
import { getParameterContentType } from './get-parameter-content-type.js';
import matchesMimeType from './matches-mimetype.js';
import { dereferenceRef } from './refs.js';

/**
 * The OpenAPI 3.2 `querystring` parameter of a parameter list, when its content is
 * `application/x-www-form-urlencoded`. That is the only media type that serializes to separate
 * query parameters, so it is the only one that can stand in for `in: query` parameters.
 *
 * Returns undefined for OpenAPI 3.0 and 3.1, which do not define this location. A list with more
 * than one `querystring`, or with both `query` and `querystring`, is rejected by
 * `@readme/openapi-parser` and is not checked again here.
 *
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#parameter-locations}
 */
export function findFormQuerystringParameter(
  api: OpenAPIDocument,
  params: readonly ParameterObject[] | undefined,
): ParameterObject | undefined {
  if (!isOpenAPI32(api)) {
    return undefined;
  }

  const param = params?.find(({ in: location }) => location === 'querystring');
  const contentType = param?.content ? getParameterContentType(Object.keys(param.content)) : undefined;
  if (!contentType || !matchesMimeType.formUrlEncoded(contentType)) {
    return undefined;
  }

  return param;
}

/**
 * Escape `value` for an ECMA-262 pattern. `-` is left alone: outside a character class it is
 * literal, and escaping it is a syntax error under the `u` flag JSON Schema validators use.
 */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/**
 * Copy of a `querystring` schema that can share one object with the other metadata groups.
 *
 * In a merged `metadata` schema every group sits in one `allOf`, so a closed query object
 * (`additionalProperties`, `unevaluatedProperties`, `propertyNames`, `maxProperties`) would also
 * reject path, header, and cookie keys. Those keywords are kept, so each `oneOf` branch still
 * describes the query keys it allows, and the other metadata keys are let through alongside them:
 *
 * - a `patternProperties` entry that matches exactly `otherKeys` keeps them out of
 *   `additionalProperties` and counts them as evaluated for `unevaluatedProperties`,
 * - `propertyNames` also accepts them, and
 * - `maxProperties` is raised by their count.
 *
 * This applies to the schema and to each `allOf`, `anyOf`, and `oneOf` branch, resolving `$ref`s
 * on the way so a closed component is reached too. Property schemas are left alone, and so are
 * `if`/`then`/`else`, `not`, and `dependentSchemas`: a key restriction inside one of those still
 * applies to the other metadata keys.
 */
export function allowMetadataKeys(
  schema: SchemaObject,
  otherKeys: string[],
  api: OpenAPIDocument,
  seenRefs: Set<string> = new Set<string>(),
): SchemaObject {
  if (!otherKeys.length || !schema || typeof schema !== 'object' || Array.isArray(schema)) {
    return schema;
  }

  let widened: SchemaObject & Record<string, unknown>;
  if (isRef(schema)) {
    const { $ref, ...siblings } = schema as SchemaObject & { $ref: string };
    const resolved = dereferenceRef(schema, api, seenRefs);
    if (isRef(resolved)) {
      // Circular or unresolvable: leave the pointer in place.
      return schema;
    }

    widened = { ...cloneObject(resolved as SchemaObject), ...siblings };
  } else {
    widened = { ...schema };
  }

  const restrictsAdditional = widened.additionalProperties !== undefined && widened.additionalProperties !== true;
  const restrictsUnevaluated = widened.unevaluatedProperties !== undefined && widened.unevaluatedProperties !== true;
  if (restrictsAdditional || restrictsUnevaluated) {
    const pattern = `^(?:${otherKeys.map(escapeRegExp).join('|')})$`;
    widened.patternProperties = { ...widened.patternProperties, [pattern]: true };
  }

  if (widened.propertyNames !== undefined && widened.propertyNames !== true) {
    widened.propertyNames = { anyOf: [widened.propertyNames, { enum: otherKeys }] };
  }

  if (typeof widened.maxProperties === 'number') {
    widened.maxProperties += otherKeys.length;
  }

  for (const combinator of ['allOf', 'anyOf', 'oneOf'] as const) {
    const branches = widened[combinator];
    if (Array.isArray(branches)) {
      widened[combinator] = branches.map(branch =>
        allowMetadataKeys(branch as SchemaObject, otherKeys, api, new Set(seenRefs)),
      );
    }
  }

  return widened;
}
