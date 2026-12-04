import { getParameterContentType } from './lib/get-parameter-content-type.js';
import matchesMimeType from './lib/matches-mimetype.js';
import { findFormQuerystringParameter } from './lib/querystring-parameter.js';
import { dereferenceRef, dereferenceRefDeep } from './lib/refs.js';
import { types as jsonSchemaTypes } from './operation/transformers/get-parameters-as-json-schema.js';

export const supportedMethods = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace', 'query'] as const;

export { SERVER_VARIABLE_REGEX } from '@readme/openapi-parser/lib/urls';

export {
  findFormQuerystringParameter,
  getParameterContentType,
  jsonSchemaTypes,
  matchesMimeType,
  dereferenceRef,
  dereferenceRefDeep,
};
