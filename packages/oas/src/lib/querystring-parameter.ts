import type { OpenAPIDocument, ParameterObject } from '../types.js';

import { isOpenAPI32 } from '../types.js';

import { getParameterContentType } from './get-parameter-content-type.js';
import matchesMimeType from './matches-mimetype.js';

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
