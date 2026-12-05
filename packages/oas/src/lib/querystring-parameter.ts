import type { OpenAPIDocument, ParameterObject, SchemaObject } from '../types.js';

import { isOpenAPI32, isRef } from '../types.js';

import { cloneObject } from './clone-object.js';
import { getParameterContentType } from './get-parameter-content-type.js';
import matchesMimeType from './matches-mimetype.js';
import { dereferenceRef } from './refs.js';

/**
 * An OpenAPI 3.2 `querystring` parameter and how its content is serialized.
 */
export interface QuerystringParameter {
  /**
   * The media type of the parameter's `content`.
   */
  contentType: string;

  /**
   * Whether `contentType` is `application/x-www-form-urlencoded`. That media type serializes an
   * object to separate `key=value` query parameters, so its properties stand in for `in: query`
   * parameters. Any other media type serializes the whole value as one query string with no name.
   */
  form: boolean;

  parameter: ParameterObject;
}

/**
 * The OpenAPI 3.2 `querystring` parameter of a parameter list, when it has `content`.
 *
 * Returns undefined for OpenAPI 3.0 and 3.1, which do not define this location. A list with more
 * than one `querystring`, or with both `query` and `querystring`, is rejected by
 * `@readme/openapi-parser` and is not checked again here.
 *
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#parameter-locations}
 */
export function findQuerystringParameter(
  api: OpenAPIDocument,
  params: readonly ParameterObject[] | undefined,
): QuerystringParameter | undefined {
  if (!isOpenAPI32(api)) {
    return undefined;
  }

  const parameter = params?.find(({ in: location }) => location === 'querystring');
  const contentType = parameter?.content ? getParameterContentType(Object.keys(parameter.content)) : undefined;
  if (!parameter || !contentType) {
    return undefined;
  }

  return { parameter, contentType, form: matchesMimeType.formUrlEncoded(contentType) };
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
 * In a merged `metadata` schema every group sits in one `allOf`, so whatever the query object says
 * about keys it does not declare also applies to path, header, and cookie keys (`otherKeys`). The
 * query object's own rules are kept, so each `oneOf` branch still describes the query keys it
 * allows, and `otherKeys` are carved out of them:
 *
 * - closed objects (`additionalProperties`, `unevaluatedProperties`) get a `patternProperties`
 *   entry that matches exactly `otherKeys`, which keeps them out of `additionalProperties` and
 *   counts them as evaluated for `unevaluatedProperties`,
 * - existing `patternProperties` stop matching `otherKeys`, so their value schemas do not apply,
 * - `dependentRequired` and `dependentSchemas` entries keyed by an `otherKeys` name that is not
 *   also a query property are dropped,
 * - `propertyNames` also accepts `otherKeys`, and
 * - `maxProperties` is raised by their count.
 *
 * This applies to the schema and to each `allOf`, `anyOf`, and `oneOf` branch, resolving `$ref`s
 * on the way so a closed component is reached too. A `$ref` with sibling keywords becomes an
 * `allOf` of the two, so neither replaces the other.
 *
 * Not covered: `minProperties` also counts `otherKeys`, so it is looser than written; a query
 * property with the same name as one of `otherKeys` is the same key in the merged object; and key
 * rules inside `if`/`then`/`else`, `not`, or property schemas are left alone.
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

    const component = { ...cloneObject(resolved as SchemaObject) };
    widened = Object.keys(siblings).length
      ? { ...siblings, allOf: [...(Array.isArray(siblings.allOf) ? siblings.allOf : []), component] }
      : component;
  } else {
    widened = { ...schema };
  }

  const others = otherKeys.map(escapeRegExp).join('|');

  if (widened.patternProperties) {
    // `[\s\S]*?` keeps an unanchored pattern matching anywhere in the key, as it did before.
    widened.patternProperties = Object.fromEntries(
      Object.entries(widened.patternProperties).map(([pattern, value]) => [
        `^(?!(?:${others})$)[\\s\\S]*?(?:${pattern})`,
        value,
      ]),
    );
  }

  for (const keyword of ['dependentRequired', 'dependentSchemas'] as const) {
    const dependents = widened[keyword];
    if (dependents && typeof dependents === 'object') {
      widened[keyword] = Object.fromEntries(
        Object.entries(dependents).filter(([key]) => !otherKeys.includes(key) || key in (widened.properties ?? {})),
      );
    }
  }

  const restrictsAdditional = widened.additionalProperties !== undefined && widened.additionalProperties !== true;
  const restrictsUnevaluated = widened.unevaluatedProperties !== undefined && widened.unevaluatedProperties !== true;
  if (restrictsAdditional || restrictsUnevaluated) {
    widened.patternProperties = { ...widened.patternProperties, [`^(?:${others})$`]: true };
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
