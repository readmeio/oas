import type { OASDocument, ParameterObject } from '../../types.js';

import { isOpenAPI32 } from '../../types.js';

/**
 * Fixed Path Item method fields. A method outside this set is an OpenAPI 3.2
 * `additionalOperations` entry.
 *
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-item-object}
 */
const fixedPathItemMethods = new Set(['delete', 'get', 'head', 'options', 'patch', 'post', 'put', 'query', 'trace']);

function isFixedPathItemMethod(method: string): boolean {
  return fixedPathItemMethods.has(method.toLowerCase());
}

/**
 * Operation fields needed to name a parameter list the same way `@readme/openapi-parser` does.
 */
interface ParameterLocation {
  isWebhook(): boolean;
  method: string;
  path: string;
}

/**
 * Identifier `@readme/openapi-parser` prints for an operation's combined parameter list.
 *
 * Path keys keep their leading slash (`/paths` + `/search`), webhook names do not, and an
 * OpenAPI 3.2 custom method is `additionalOperations/<METHOD>`.
 */
function parameterListId(operation: ParameterLocation): string {
  const prefix = operation.isWebhook() ? `/webhooks/${operation.path}` : `/paths${operation.path}`;
  const method = isFixedPathItemMethod(operation.method)
    ? operation.method
    : `additionalOperations/${operation.method}`;
  return `${prefix}/${method}`;
}

function hasSchema(param: ParameterObject): boolean {
  return 'schema' in param && param.schema !== undefined;
}

function hasContent(param: ParameterObject): boolean {
  return 'content' in param && !!param.content && typeof param.content === 'object';
}

/**
 * Error for a `querystring` parameter that uses `schema`, sets both `schema` and `content`, or
 * omits `content`. Returns undefined when the parameter is shaped the way OpenAPI 3.2 requires.
 */
function querystringShapeError(id: string, param: ParameterObject): string | undefined {
  const schema = hasSchema(param);
  const content = hasContent(param);

  if (schema && content) {
    return `\`${id}\` \`querystring\` parameter sets both \`schema\` and \`content\`. Only \`content\` is allowed.`;
  }

  if (schema || !content) {
    return `\`${id}\` \`querystring\` parameter must use \`content\` instead of \`schema\`.`;
  }

  return undefined;
}

/**
 * Reject an OpenAPI 3.2 parameter list that misuses `querystring`.
 *
 * The list is the operation's parameters plus the path item's, with operation entries winning on
 * the same name and location. OpenAPI 3.0 and 3.1 do not define this location, so those
 * parameters are ignored.
 *
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#parameter-locations}
 * @throws {Error} When the list has more than one `querystring`, mixes `querystring` with `query`, or a `querystring` parameter does not use `content` alone.
 */
export function assertQuerystringParameters(
  operation: ParameterLocation,
  api: OASDocument,
  params: readonly ParameterObject[],
): void {
  if (!isOpenAPI32(api)) {
    return;
  }

  const querystrings = params.filter(param => param.in === 'querystring');
  if (!querystrings.length) {
    return;
  }

  const id = parameterListId(operation);
  const messages: string[] = [];

  if (querystrings.length > 1) {
    messages.push(`\`${id}\` has ${querystrings.length} \`querystring\` parameters. Only one is allowed.`);
  }

  if (params.some(param => param.in === 'query')) {
    messages.push(`\`${id}\` has \`query\` and \`querystring\` parameters. Only one or the other is allowed.`);
  }

  for (const param of querystrings) {
    const shape = querystringShapeError(id, param);
    if (shape) {
      messages.push(shape);
      break;
    }
  }

  if (messages.length) {
    throw new Error(messages.join('\n'));
  }
}

/**
 * The `querystring` parameter in a list.
 *
 * Returns undefined for OpenAPI 3.0 and 3.1, where this location is ignored. Callers reject an
 * invalid list with {@link assertQuerystringParameters} before using the parameter.
 */
export function findQuerystringParameter(
  api: OASDocument,
  params: readonly ParameterObject[],
): ParameterObject | undefined {
  if (!isOpenAPI32(api)) {
    return undefined;
  }

  return params.find(param => param.in === 'querystring');
}
