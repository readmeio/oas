import type { DataForHAR } from './types.js';
import type { MediaTypeObject, OpenAPIDocument, ParameterObject, SchemaObject } from 'oas/types';

import { isRef } from 'oas/types';
import { dereferenceRef, matchesMimeType } from 'oas/utils';

import { formatFormUrlEncodedProperty } from './style-formatting/index.js';
import { getParameterContentSchema, getParameterContentType } from './utils.js';

function hasUsableDefault(schema: unknown): schema is SchemaObject {
  if (!schema || typeof schema !== 'object' || isRef(schema)) {
    return false;
  }

  // Matches `in: query` parameters: `0` and `false` are usable defaults, `''` is not.
  const { default: value } = schema as SchemaObject;
  return Boolean(value || value === 0 || value === false);
}

/**
 * Whether a closed query object allows `name`. Keys a schema could allow through
 * `patternProperties` or composition are not evaluated, so those schemas allow every key.
 */
function allowsKey(schema: SchemaObject, name: string): boolean {
  const closed = schema.additionalProperties === false || schema.unevaluatedProperties === false;
  if (!closed || schema.patternProperties || schema.allOf || schema.anyOf || schema.oneOf) {
    return true;
  }

  return Boolean(schema.properties && Object.hasOwn(schema.properties, name));
}

/**
 * Query parameters for an OpenAPI 3.2 form-urlencoded `querystring` parameter, as name and
 * serialized value pairs ready for HAR `queryString`.
 *
 * `query` is the query object, and each of its properties becomes a query parameter named after
 * it; the `querystring` parameter's own `name` is never serialized. Each property is encoded with
 * the media type's Encoding Object for it (see `formatFormUrlEncodedProperty`). Like `in: query`
 * parameters, a required property with no value uses its schema `default` (whenever the query
 * string is sent: the parameter is required or has values), and a closed object drops keys it
 * does not declare.
 *
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#encoding-the-x-www-form-urlencoded-media-type}
 */
export function formQuerystringParameters(
  param: ParameterObject,
  query: DataForHAR['query'],
  api: OpenAPIDocument,
): [name: string, value: unknown][] {
  const contentType = getParameterContentType(param);
  if (!contentType) {
    return [];
  }

  const mediaType = dereferenceRef(param.content?.[contentType], api) as MediaTypeObject | undefined;
  const encoding = (mediaType && !isRef(mediaType) ? mediaType.encoding : undefined) ?? {};
  const schema = getParameterContentSchema(param, contentType, api);
  const values: Record<string, unknown> =
    query && typeof query === 'object' && !Array.isArray(query) ? { ...query } : {};

  if (schema && (param.required || Object.keys(values).length)) {
    for (const name of Array.isArray(schema.required) ? schema.required : []) {
      const property = dereferenceRef(schema.properties?.[name], api);
      if (values[name] === undefined && hasUsableDefault(property)) {
        values[name] = property.default;
      }
    }
  }

  return Object.entries(values)
    .filter(([name]) => !schema || allowsKey(schema, name))
    .map(([name, value]) => [name, formatFormUrlEncodedProperty(name, value, encoding[name])]);
}

/**
 * The query string for an OpenAPI 3.2 `querystring` parameter whose media type is not
 * form-urlencoded, or undefined when there is no value.
 *
 * Its value is the whole query string, so it has no name of its own: `query[param.name]` holds it,
 * as it would an `in: query` parameter's value, and a required parameter with no value uses its
 * schema `default`. JSON media types are JSON-encoded, strings are used as-is, and the result is
 * percent-encoded, matching the spec's examples (`?%7B%22numbers%22%3A%5B1%2C2%5D%7D`).
 *
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#parameter-object-examples}
 */
export function nonFormQuerystring(
  param: ParameterObject,
  contentType: string,
  query: DataForHAR['query'],
  api: OpenAPIDocument,
): string | undefined {
  let value: unknown = query && typeof query === 'object' ? query[param.name] : undefined;
  if (value === undefined && param.required) {
    const schema = getParameterContentSchema(param, contentType, api);
    if (hasUsableDefault(schema)) {
      value = schema.default;
    }
  }

  if (value === undefined) {
    return undefined;
  }

  const serialized = typeof value === 'string' && !matchesMimeType.json(contentType) ? value : JSON.stringify(value);

  return encodeURIComponent(serialized);
}
