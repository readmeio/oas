// oxlint-disable vitest/expect-expect -- assertions live in the helpers below
import type { DataForHAR } from '../src/lib/types.js';
import type { Request } from 'har-format';
import type { OperationObject, ParameterObject } from 'oas/types';

import toBeAValidHAR from 'jest-expect-har';
import Oas from 'oas';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import oasToHar from '../src/index.js';

import commonParameters from './__datasets__/common-parameters.json' with { type: 'json' };

// oxlint-disable-next-line vitest/require-hook
expect.extend({ toBeAValidHAR });

// Path-level parameters come after the ones on the operation, so the query param is found first.
const specWithSharedParamName = (pathParam: Partial<ParameterObject>) =>
  Oas.init({
    paths: {
      '/users/{id}': {
        parameters: [{ name: 'id', in: 'path', required: true, ...pathParam }],
        get: {
          parameters: [{ name: 'id', in: 'query', schema: { type: 'string' } }],
        },
      },
    },
  });

function specFor(openapi: string, parameter: ParameterObject, path = '/anything/documents/search') {
  return Oas.init({
    openapi,
    info: { title: 'querystring', version: '1.0.0' },
    paths: {
      [path]: {
        get: {
          operationId: 'searchDocuments',
          parameters: [parameter],
        },
      },
    },
  });
}

function requestFor(parameter: ParameterObject, query?: DataForHAR['query']) {
  const spec = specFor('3.2.0', parameter);
  return oasToHar(spec, spec.operation('/anything/documents/search', 'get'), query ? { query } : {}).log.entries[0]
    .request;
}

function queryStringFor(parameter: ParameterObject, query?: DataForHAR['query']) {
  return requestFor(parameter, query).queryString;
}

function nonFormParameter(contentType: string, schema: Record<string, unknown>, extra: Partial<ParameterObject> = {}) {
  return {
    name: 'selector',
    in: 'querystring',
    content: { [contentType]: { schema } },
    ...extra,
  } as ParameterObject;
}

// oxlint-disable vitest/no-standalone-expect -- these run when a test calls the helper
const assertPath = vi.defineHelper(async (operation: OperationObject, formData: DataForHAR, expected: string) => {
  const spec = Oas.init({
    paths: {
      '/path-param/{id}': {
        get: operation,
      },
    },
  });

  const har = oasToHar(spec, spec.operation('/path-param/{id}', 'get'), formData);

  await expect(har).toBeAValidHAR();

  expect(har.log.entries[0].request.url).toBe(expected);
});

const assertQueryParams = vi.defineHelper(
  async (operation: OperationObject, formData: DataForHAR, expected: Request['queryString']) => {
    const spec = Oas.init({
      paths: {
        '/query': {
          get: operation,
        },
      },
    });

    const har = oasToHar(spec, spec.operation('/query', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.queryString).toStrictEqual(expected);
  },
);

const assertCookies = vi.defineHelper(
  async (operation: OperationObject, formData: DataForHAR, expected: Request['cookies']) => {
    const spec = Oas.init({
      paths: {
        '/cookie': {
          get: operation,
        },
      },
    });

    const har = oasToHar(spec, spec.operation('/cookie', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.cookies).toStrictEqual(expected);
  },
);

const assertHeaders = vi.defineHelper(
  async (operation: OperationObject, formData: DataForHAR, expected: Request['headers']) => {
    const spec = Oas.init({
      paths: {
        '/header': {
          post: operation,
        },
      },
    });

    const har = oasToHar(spec, spec.operation('/header', 'post'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.headers).toStrictEqual(expected);
  },
);
// oxlint-enable vitest/no-standalone-expect

describe('parameter handling', () => {
  describe('querystring', () => {
    const searchParameter: ParameterObject = {
      name: 'search',
      in: 'querystring',
      content: {
        'application/x-www-form-urlencoded': {
          schema: {
            type: 'object',
            properties: {
              term: { type: 'string' },
              limit: { type: 'integer' },
            },
          },
        },
      },
    };

    it('writes a form-urlencoded querystring from `formData.query`', async () => {
      const spec = specFor('3.2.0', searchParameter);
      const har = oasToHar(spec, spec.operation('/anything/documents/search', 'get'), {
        query: { term: 'readme', limit: 5 },
      });

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.queryString).toStrictEqual([
        { name: 'term', value: 'readme' },
        { name: 'limit', value: '5' },
      ]);
    });

    it('encodes reserved characters in a form-urlencoded querystring and keeps an already-encoded value', async () => {
      const spec = specFor('3.2.0', searchParameter);
      const har = oasToHar(spec, spec.operation('/anything/documents/search', 'get'), {
        query: { term: 'a&limit=100', limit: encodeURIComponent('already&encoded') },
      });

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.queryString).toStrictEqual([
        { name: 'term', value: 'a%26limit%3D100' },
        { name: 'limit', value: 'already%26encoded' },
      ]);
    });

    it('keeps the key of array and object properties in a form-urlencoded querystring', async () => {
      const spec = specFor('3.2.0', searchParameter);
      const har = oasToHar(spec, spec.operation('/anything/documents/search', 'get'), {
        query: { term: 'readme', tags: ['a', 'b'], filter: { limit: 1, sort: 'asc' } },
      });

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.queryString).toStrictEqual([
        { name: 'term', value: 'readme' },
        { name: 'tags', value: 'a' },
        { name: 'tags', value: 'b' },
        { name: 'filter', value: encodeURIComponent('{"limit":1,"sort":"asc"}') },
      ]);
    });

    function withSchema(schema: Record<string, unknown>, mediaType: Record<string, unknown> = {}): ParameterObject {
      return {
        ...searchParameter,
        content: { 'application/x-www-form-urlencoded': { schema, ...mediaType } },
      };
    }

    it('JSON-encodes each object item of an array property', () => {
      expect(queryStringFor(searchParameter, { term: 'x', filters: [{ a: 1 }, { b: 2 }] })).toStrictEqual([
        { name: 'term', value: 'x' },
        { name: 'filters', value: encodeURIComponent('{"a":1}') },
        { name: 'filters', value: encodeURIComponent('{"b":2}') },
      ]);
    });

    it('serializes a property like a query parameter when its encoding sets `style`, `explode`, or `allowReserved`', () => {
      const parameter = withSchema(
        { type: 'object', properties: { t: { type: 'array' }, f: { type: 'object' }, p: { type: 'string' } } },
        {
          encoding: {
            t: { style: 'form', explode: false },
            f: { style: 'deepObject', explode: true },
            p: { allowReserved: true },
          },
        },
      );

      expect(queryStringFor(parameter, { t: ['x', 'y'], f: { a: 1 }, p: 'a/b' })).toStrictEqual([
        { name: 't', value: 'x,y' },
        { name: 'f[a]', value: '1' },
        { name: 'p', value: 'a/b' },
      ]);
    });

    it('JSON-encodes a property whose encoding `contentType` is JSON', () => {
      const parameter = withSchema(
        { type: 'object', properties: { term: { type: 'string' } } },
        { encoding: { term: { contentType: 'application/json' } } },
      );

      expect(queryStringFor(parameter, { term: 'x' })).toStrictEqual([
        { name: 'term', value: encodeURIComponent('"x"') },
      ]);
    });

    it('fills a required property from its default when the querystring is required', () => {
      const schema = {
        type: 'object',
        required: ['limit', 'term'],
        properties: {
          limit: { type: 'integer', default: 25 },
          offset: { type: 'integer', default: 5 },
          term: { type: 'string' },
        },
      };

      expect(queryStringFor({ ...withSchema(schema), required: true })).toStrictEqual([{ name: 'limit', value: '25' }]);
      // Optional and empty: the query string is not sent, so no defaults either.
      expect(queryStringFor(withSchema(schema))).toStrictEqual([]);
      expect(queryStringFor(withSchema(schema), { term: 'x' })).toStrictEqual([
        { name: 'term', value: 'x' },
        { name: 'limit', value: '25' },
      ]);
    });

    it('drops keys a closed query object does not declare', () => {
      const closed = withSchema({
        type: 'object',
        properties: { term: { type: 'string' } },
        additionalProperties: false,
      });

      expect(queryStringFor(closed, { term: 'x', page: 2 })).toStrictEqual([{ name: 'term', value: 'x' }]);
      expect(queryStringFor(searchParameter, { term: 'x', page: 2 })).toStrictEqual([
        { name: 'term', value: 'x' },
        { name: 'page', value: '2' },
      ]);
    });

    it('leaves out an undefined property whose encoding `contentType` is JSON', () => {
      const parameter = withSchema(
        { type: 'object', properties: { a: { type: 'array' }, b: { type: 'string' } } },
        { encoding: { a: { contentType: 'application/json' } } },
      );

      expect(queryStringFor(parameter, { a: undefined, b: 'x' })).toStrictEqual([{ name: 'b', value: 'x' }]);
      expect(queryStringFor(parameter, { a: [1, undefined] })).toStrictEqual([{ name: 'a', value: '1' }]);
    });

    it('ignores a `required` that is not an array', () => {
      const parameter = withSchema({ type: 'object', required: true, properties: { a: { type: 'string' } } });

      expect(queryStringFor({ ...parameter, required: true }, { a: 'x' })).toStrictEqual([{ name: 'a', value: 'x' }]);
    });

    it('reads the schema of a `content` entry that is a `$ref` to `components.mediaTypes`', () => {
      const spec = Oas.init({
        openapi: '3.2.0',
        info: { title: 'querystring', version: '1.0.0' },
        paths: {
          '/search': {
            get: {
              parameters: [
                {
                  name: 'search',
                  in: 'querystring',
                  content: { 'application/x-www-form-urlencoded': { $ref: '#/components/mediaTypes/Query' } },
                },
              ],
            },
          },
        },
        components: {
          mediaTypes: {
            Query: {
              schema: {
                type: 'object',
                required: ['page'],
                properties: { page: { type: 'integer', default: 1 } },
                additionalProperties: false,
              },
            },
          },
        },
      } as Parameters<typeof Oas.init>[0]);

      const har = oasToHar(spec, spec.operation('/search', 'get'), { query: { extra: 'z' } });

      expect(har.log.entries[0].request.queryString).toStrictEqual([{ name: 'page', value: '1' }]);
    });

    describe('media types that are not form-urlencoded', () => {
      it('appends the whole query string to the URL with no name', async () => {
        // The examples from the OpenAPI 3.2 Parameter Object.
        const json = nonFormParameter('application/json', { type: 'object' });
        const jsonPath = nonFormParameter('application/jsonpath', { type: 'string' });
        const url = 'https://example.com/anything/documents/search';

        expect(requestFor(json, { selector: { numbers: [1, 2], flag: null } })).toMatchObject({
          url: `${url}?%7B%22numbers%22%3A%5B1%2C2%5D%2C%22flag%22%3Anull%7D`,
          queryString: [],
        });
        expect(requestFor(jsonPath, { selector: '$.a.b[1:1]' })).toMatchObject({
          url: `${url}?%24.a.b%5B1%3A1%5D`,
          queryString: [],
        });

        const spec = specFor('3.2.0', json);

        await expect(
          oasToHar(spec, spec.operation('/anything/documents/search', 'get'), { query: { selector: { a: 1 } } }),
        ).toBeAValidHAR();
      });

      it('uses the schema default when the parameter is required and has no value', () => {
        const parameter = nonFormParameter('text/plain', { type: 'string', default: 'a b' }, { required: true });

        expect(requestFor(parameter).url).toBe('https://example.com/anything/documents/search?a%20b');
        expect(requestFor({ ...parameter, required: false }).url).toBe('https://example.com/anything/documents/search');
      });
    });

    it('ignores `querystring` on OpenAPI 3.0', async () => {
      const spec = specFor('3.0.3', searchParameter);
      const har = oasToHar(spec, spec.operation('/anything/documents/search', 'get'), {
        query: { term: 'readme', limit: 5 },
      });

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.queryString).toStrictEqual([]);
    });
  });

  describe('path', () => {
    it('should replace path params that have a `.` in their name', () => {
      const spec = Oas.init({
        paths: {
          '/users/{user.id}/posts/{post.id}': {
            get: {
              parameters: [
                { name: 'user.id', in: 'path', required: true, schema: { type: 'string' } },
                { name: 'post.id', in: 'path', required: true, schema: { type: 'string' } },
              ],
            },
          },
        },
      });

      const operation = spec.operation('/users/{user.id}/posts/{post.id}', 'get');

      expect(oasToHar(spec, operation, { path: { 'user.id': 'a b', 'post.id': 42 } }).log.entries[0].request.url).toBe(
        'https://example.com/users/a%20b/posts/42',
      );
      expect(oasToHar(spec, operation).log.entries[0].request.url).toBe(
        'https://example.com/users/user.id/posts/post.id',
      );
    });

    describe('when a query param has the same name', () => {
      it('should use the default of the path param', () => {
        const spec = specWithSharedParamName({ schema: { type: 'string', default: 'me' } });

        expect(oasToHar(spec, spec.operation('/users/{id}', 'get')).log.entries[0].request.url).toBe(
          'https://example.com/users/me',
        );
      });

      it('should use the style of the path param', () => {
        const spec = specWithSharedParamName({ style: 'label', schema: { type: 'string' } });
        const har = oasToHar(spec, spec.operation('/users/{id}', 'get'), { path: { id: '42' }, query: { id: '7' } });

        expect(har.log.entries[0].request.url).toBe('https://example.com/users/.42');
        expect(har.log.entries[0].request.queryString).toStrictEqual([{ name: 'id', value: '7' }]);
      });
    });

    it('should pass through unknown path params', () => {
      const spec = Oas.init({
        paths: {
          '/path-param/{id}': {
            get: {},
            post: {
              parameters: [
                {
                  name: 'something-else',
                  in: 'path',
                  required: true,
                },
              ],
            },
          },
        },
      });

      expect(oasToHar(spec, spec.operation('/path-param/{id}', 'get')).log.entries[0].request.url).toBe(
        'https://example.com/path-param/id',
      );

      expect(oasToHar(spec, spec.operation('/path-param/{id}', 'post')).log.entries[0].request.url).toBe(
        'https://example.com/path-param/id',
      );
    });

    it('should not error if empty object passed in for values', async () => {
      await assertPath(
        {
          parameters: [{ name: 'id', in: 'path', required: true }],
        },
        {},
        'https://example.com/path-param/id',
      );
    });

    it('should use default if no value', async () => {
      await assertPath(
        {
          parameters: [{ name: 'id', in: 'path', required: true, schema: { default: '123' } }],
        },
        {},
        'https://example.com/path-param/123',
      );
    });

    it.each([0, false])('should use a default of `%s` if no value provided but is required', async value => {
      await assertPath(
        {
          parameters: [{ name: 'id', in: 'path', required: true, schema: { default: value } }],
        },
        {},
        `https://example.com/path-param/${value}`,
      );
    });

    it('should use the default of a required parameter that has an explicit `style`', async () => {
      await assertPath(
        {
          parameters: [
            { name: 'id', in: 'path', required: true, style: 'simple', explode: false, schema: { default: 'value' } },
          ],
        },
        {},
        'https://example.com/path-param/value',
      );
    });

    it('should use the parameter name when a required schema has no default', async () => {
      await assertPath(
        {
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        },
        {},
        'https://example.com/path-param/id',
      );
    });

    it('should use the parameter name when a required `$ref` schema has no default', async () => {
      const spec = Oas.init({
        paths: {
          '/path-param/{id}': {
            get: {
              parameters: [
                {
                  name: 'id',
                  in: 'path',
                  required: true,
                  schema: { $ref: '#/components/schemas/Id' },
                },
              ],
            },
          },
        },
        components: {
          schemas: {
            Id: { type: 'string' },
          },
        },
      });

      const har = oasToHar(spec, spec.operation('/path-param/{id}', 'get'), {});

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.url).toBe('https://example.com/path-param/id');
    });

    it('should set defaults from a `$ref` schema when required', async () => {
      const spec = Oas.init({
        paths: {
          '/path-param/{id}': {
            get: {
              parameters: [
                {
                  name: 'id',
                  in: 'path',
                  required: true,
                  schema: { $ref: '#/components/schemas/Id' },
                },
              ],
            },
          },
        },
        components: {
          schemas: {
            Id: { type: 'string', default: '99' },
          },
        },
      });

      const har = oasToHar(spec, spec.operation('/path-param/{id}', 'get'), {});

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.url).toBe('https://example.com/path-param/99');
    });

    it('should add path values to the url', async () => {
      await assertPath(
        {
          parameters: [{ name: 'id', in: 'path', required: true }],
        },
        { path: { id: '456' } },
        'https://example.com/path-param/456',
      );
    });

    it('should add falsy values to the url', async () => {
      await assertPath(
        {
          parameters: [{ name: 'id', in: 'path', required: true }],
        },
        { path: { id: 0 } },
        'https://example.com/path-param/0',
      );
    });
  });

  describe('query', () => {
    it.each([undefined, 'form'] as const)('should expand object query properties with style %s', async style => {
      await assertQueryParams(
        {
          parameters: [
            {
              name: 'filter',
              in: 'query',
              ...(style ? { style } : {}),
              schema: { type: 'object', properties: { role: { type: 'string' }, active: { type: 'boolean' } } },
            },
          ],
        },
        { query: { filter: { role: 'reader', active: true } } },
        [
          { name: 'role', value: 'reader' },
          { name: 'active', value: 'true' },
        ],
      );
    });

    it('should keep an object query parameter together when explode is false', async () => {
      await assertQueryParams(
        { parameters: [{ name: 'filter', in: 'query', explode: false, schema: { type: 'object' } }] },
        { query: { filter: { role: 'reader', active: true } } },
        [{ name: 'filter', value: 'role,reader,active,true' }],
      );
    });

    it('should not add on empty unrequired values', async () => {
      await assertQueryParams({ parameters: [{ name: 'a', in: 'query' }] }, {}, []);
    });

    it('should not add the parameter name as a value if required but missing', async () => {
      await assertQueryParams({ parameters: [{ name: 'a', in: 'query', required: true }] }, {}, []);
    });

    it('should set defaults if no value provided but is required', async () => {
      await assertQueryParams(
        {
          parameters: [{ name: 'a', in: 'query', required: true, schema: { default: 'value' } }],
        },
        {},
        [{ name: 'a', value: 'value' }],
      );
    });

    it('should use the default of a required parameter that has an explicit `style`', async () => {
      await assertQueryParams(
        {
          parameters: [
            { name: 'a', in: 'query', required: true, style: 'form', explode: true, schema: { default: 'value' } },
          ],
        },
        {},
        [{ name: 'a', value: 'value' }],
      );
    });

    it.each([0, false])('should set a default of `%s` if no value provided but is required', async value => {
      await assertQueryParams(
        {
          parameters: [{ name: 'a', in: 'query', required: true, schema: { default: value } }],
        },
        {},
        [{ name: 'a', value: String(value) }],
      );
    });

    it('should set defaults from a `$ref` schema when required', async () => {
      const spec = Oas.init({
        paths: {
          '/query': {
            get: {
              parameters: [
                {
                  name: 'limit',
                  in: 'query',
                  required: true,
                  schema: { $ref: '#/components/schemas/Limit' },
                },
              ],
            },
          },
        },
        components: {
          schemas: {
            Limit: { type: 'integer', default: 25 },
          },
        },
      });

      const har = oasToHar(spec, spec.operation('/query', 'get'), {});

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.queryString).toStrictEqual([{ name: 'limit', value: '25' }]);
    });

    it('should pass in value if one is set and prioritize provided values', async () => {
      await assertQueryParams(
        {
          parameters: [{ name: 'a', in: 'query', required: true, schema: { default: 'value' } }],
        },
        { query: { a: 'test' } },
        [{ name: 'a', value: 'test' }],
      );
    });

    it('should add falsy values to the querystring', async () => {
      await assertQueryParams(
        {
          parameters: [{ name: 'id', in: 'query' }],
        },
        { query: { id: 0 } },
        [{ name: 'id', value: '0' }],
      );
    });

    it('should handle null array values', async () => {
      await assertQueryParams(
        {
          parameters: [{ name: 'id', in: 'query' }],
        },
        { query: { id: [null, null] } },
        [{ name: 'id', value: 'null&id=null' }],
      );
    });

    it('should handle null values', async () => {
      await assertQueryParams(
        {
          parameters: [{ name: 'id', in: 'query' }],
        },
        { query: { id: null } },
        [{ name: 'id', value: 'null' }],
      );
    });

    it('should handle null default values', async () => {
      await assertQueryParams(
        {
          parameters: [
            {
              name: 'id',
              in: 'query',
              required: true,
              schema: {
                type: 'array',
                items: {
                  type: 'string',
                },
                default: [null, null],
              },
            },
          ],
        },
        { query: {} },
        [{ name: 'id', value: 'null&id=null' }],
      );
    });

    it('should handle mixed array with null, undefined, and normal values', async () => {
      await assertQueryParams(
        {
          parameters: [{ name: 'id', in: 'query' }],
        },
        { query: { id: [null, undefined, 'normal', null, 'test'] } },
        [{ name: 'id', value: 'null&id=&id=normal&id=null&id=test' }],
      );
    });

    it('should handle array with only undefined values', async () => {
      await assertQueryParams(
        {
          parameters: [{ name: 'id', in: 'query' }],
        },
        { query: { id: [undefined, undefined] } },
        [{ name: 'id', value: '&id=' }],
      );
    });

    describe('URI encoding', () => {
      let spec: Oas;

      beforeEach(() => {
        spec = Oas.init({
          servers: [{ url: 'https://httpbin.org/' }],
          paths: {
            '/anything': {
              get: {
                parameters: [
                  { name: 'stringPound', in: 'query', schema: { type: 'string' } },
                  { name: 'stringPound2', in: 'query', schema: { type: 'string' } },
                  { name: 'stringHash', in: 'query', schema: { type: 'string' } },
                  { name: 'stringArray', in: 'query', schema: { type: 'string' } },
                  { name: 'stringWeird', in: 'query', schema: { type: 'string' } },
                  { name: 'array', in: 'query', schema: { type: 'array', items: { type: 'string' } } },
                ],
              },
            },
          },
        });
      });

      it('should encode query parameters', async () => {
        const formData = {
          query: {
            stringPound: 'something&nothing=true',
            stringHash: 'hash#data',
            stringArray: 'where[4]=10',
            stringWeird: 'properties["$email"] == "testing"',
            array: [
              encodeURIComponent('something&nothing=true'), // This is already encoded so it shouldn't be double encoded.
              'nothing&something=false',
              'another item',
            ],
          },
        };

        const operation = spec.operation('/anything', 'get');

        const har = oasToHar(spec, operation, formData);

        await expect(har).toBeAValidHAR();

        expect(har.log.entries[0].request.queryString).toStrictEqual([
          { name: 'stringPound', value: 'something%26nothing%3Dtrue' },
          { name: 'stringHash', value: 'hash%23data' },
          { name: 'stringArray', value: 'where%5B4%5D%3D10' },
          {
            name: 'stringWeird',
            value: 'properties%5B%22%24email%22%5D%20%3D%3D%20%22testing%22',
          },
          { name: 'array', value: 'something%26nothing%3Dtrue&array=nothing%26something%3Dfalse&array=another%20item' },
        ]);
      });

      it('should not double encode query parameters that are already encoded', async () => {
        const formData = {
          query: {
            stringPound: encodeURIComponent('something&nothing=true'),
            stringHash: encodeURIComponent('hash#data'),
            stringArray: encodeURIComponent('where[4]=10'),
            stringWeird: encodeURIComponent('properties["$email"] == "testing"'),
            array: [
              'something&nothing=true', // Should still encode this one eventhrough the others are already encoded.
              encodeURIComponent('nothing&something=false'),
              encodeURIComponent('another item'),
            ],
          },
        };

        const operation = spec.operation('/anything', 'get');

        const har = oasToHar(spec, operation, formData);

        await expect(har).toBeAValidHAR();

        expect(har.log.entries[0].request.queryString).toStrictEqual([
          { name: 'stringPound', value: 'something%26nothing%3Dtrue' },
          { name: 'stringHash', value: 'hash%23data' },
          { name: 'stringArray', value: 'where%5B4%5D%3D10' },
          {
            name: 'stringWeird',
            value: 'properties%5B%22%24email%22%5D%20%3D%3D%20%22testing%22',
          },
          { name: 'array', value: 'something%26nothing%3Dtrue&array=nothing%26something%3Dfalse&array=another%20item' },
        ]);
      });
    });

    describe('content-based parameters', () => {
      it('should JSON-encode query parameters with content: application/json', async () => {
        await assertQueryParams(
          {
            parameters: [
              {
                name: 'contentJson',
                in: 'query',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        foo: { type: 'string' },
                        bar: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            ],
          },
          {
            query: {
              contentJson: { foo: 'test', bar: 123 },
            },
          },
          [{ name: 'contentJson', value: encodeURIComponent('{"foo":"test","bar":123}') }],
        );
      });

      it('should handle empty object for content-based query parameters', async () => {
        await assertQueryParams(
          {
            parameters: [
              {
                name: 'contentJson',
                in: 'query',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        foo: { type: 'string' },
                        bar: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            ],
          },
          {
            query: {
              contentJson: {},
            },
          },
          [{ name: 'contentJson', value: encodeURIComponent('{}') }],
        );
      });

      it('should ignore style and explode when content is present', async () => {
        await assertQueryParams(
          {
            parameters: [
              {
                name: 'contentJson',
                in: 'query',
                style: 'form',
                explode: true,
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        foo: { type: 'string' },
                        bar: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            ],
          },
          {
            query: {
              contentJson: { foo: 'test', bar: 123 },
            },
          },
          // Should be JSON-encoded and URL-encoded, not form-encoded (style/explode should be ignored)
          [{ name: 'contentJson', value: encodeURIComponent('{"foo":"test","bar":123}') }],
        );
      });

      it('should use the first content type when multiple content types are present', async () => {
        await assertQueryParams(
          {
            parameters: [
              {
                name: 'contentJson',
                in: 'query',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        foo: { type: 'string' },
                      },
                    },
                  },
                  'application/xml': {
                    schema: {
                      type: 'string',
                    },
                  },
                },
              },
            ],
          },
          {
            query: {
              contentJson: { foo: 'test' },
            },
          },
          [{ name: 'contentJson', value: encodeURIComponent('{"foo":"test"}') }],
        );
      });

      it('should not add content-based parameter if value is undefined and not required', async () => {
        await assertQueryParams(
          {
            parameters: [
              {
                name: 'contentJson',
                in: 'query',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        foo: { type: 'string' },
                      },
                    },
                  },
                },
              },
            ],
          },
          {},
          [],
        );
      });

      it('should set defaults if no value provided but is required', async () => {
        await assertQueryParams(
          {
            parameters: [
              {
                name: 'contentJson',
                in: 'query',
                required: true,
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        foo: { type: 'string' },
                        bar: { type: 'integer' },
                      },
                      default: { foo: 'default', bar: 42 },
                    },
                  },
                },
              },
            ],
          },
          {},
          [{ name: 'contentJson', value: encodeURIComponent('{"foo":"default","bar":42}') }],
        );
      });

      it('should set defaults from a content `$ref` schema when required', async () => {
        const spec = Oas.init({
          paths: {
            '/query': {
              get: {
                parameters: [
                  {
                    name: 'contentJson',
                    in: 'query',
                    required: true,
                    content: {
                      'application/json': {
                        schema: { $ref: '#/components/schemas/QueryPayload' },
                      },
                    },
                  },
                ],
              },
            },
          },
          components: {
            schemas: {
              QueryPayload: {
                type: 'object',
                properties: {
                  foo: { type: 'string' },
                  bar: { type: 'integer' },
                },
                default: { foo: 'default', bar: 42 },
              },
            },
          },
        });

        const har = oasToHar(spec, spec.operation('/query', 'get'), {});

        await expect(har).toBeAValidHAR();
        expect(har.log.entries[0].request.queryString).toStrictEqual([
          { name: 'contentJson', value: encodeURIComponent('{"foo":"default","bar":42}') },
        ]);
      });

      it('should handle arrays in content-based query parameters', async () => {
        await assertQueryParams(
          {
            parameters: [
              {
                name: 'contentJson',
                in: 'query',
                content: {
                  'application/json': {
                    schema: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'integer' },
                          name: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
            ],
          },
          {
            query: {
              contentJson: [
                { id: 1, name: 'first' },
                { id: 2, name: 'second' },
              ],
            },
          },
          [{ name: 'contentJson', value: encodeURIComponent('[{"id":1,"name":"first"},{"id":2,"name":"second"}]') }],
        );
      });

      it('should serialize XML content type as string (for now)', async () => {
        await assertQueryParams(
          {
            parameters: [
              {
                name: 'contentXml',
                in: 'query',
                content: {
                  'application/xml': {
                    schema: {
                      type: 'string',
                    },
                  },
                },
              },
            ],
          },
          {
            query: {
              contentXml: '<root><foo>test</foo><bar>123</bar></root>',
            },
          },
          [{ name: 'contentXml', value: encodeURIComponent('<root><foo>test</foo><bar>123</bar></root>') }],
        );
      });
    });
  });

  describe('cookie', () => {
    it('should not add on empty unrequired values', async () => {
      await assertCookies({ parameters: [{ name: 'a', in: 'cookie' }] }, {}, []);
    });

    it('should not add the parameter name as a value if required but missing', async () => {
      await assertCookies({ parameters: [{ name: 'a', in: 'cookie', required: true }] }, {}, []);
    });

    it('should set defaults if no value provided but is required', async () => {
      await assertCookies(
        {
          parameters: [{ name: 'a', in: 'cookie', required: true, schema: { default: 'value' } }],
        },
        {},
        [{ name: 'a', value: 'value' }],
      );
    });

    it('should use the default of a required parameter that has an explicit `style`', async () => {
      await assertCookies(
        {
          parameters: [
            { name: 'a', in: 'cookie', required: true, style: 'form', explode: true, schema: { default: 'value' } },
          ],
        },
        {},
        [{ name: 'a', value: 'value' }],
      );
    });

    it('should set defaults from a `$ref` schema when required', async () => {
      const spec = Oas.init({
        paths: {
          '/cookie': {
            get: {
              parameters: [
                {
                  name: 'session',
                  in: 'cookie',
                  required: true,
                  schema: { $ref: '#/components/schemas/Session' },
                },
              ],
            },
          },
        },
        components: {
          schemas: {
            Session: { type: 'string', default: 'anon' },
          },
        },
      });

      const har = oasToHar(spec, spec.operation('/cookie', 'get'), {});

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.cookies).toStrictEqual([{ name: 'session', value: 'anon' }]);
    });

    it('should pass in value if one is set and prioritize provided values', async () => {
      await assertCookies(
        {
          parameters: [{ name: 'a', in: 'cookie', required: true, schema: { default: 'value' } }],
        },
        { cookie: { a: 'test' } },
        [{ name: 'a', value: 'test' }],
      );
    });

    it('should add falsy values to the cookies', async () => {
      await assertCookies(
        {
          parameters: [{ name: 'id', in: 'cookie' }],
        },
        { cookie: { id: 0 } },
        [{ name: 'id', value: '0' }],
      );
    });
  });

  describe('header', () => {
    it('should not add on empty unrequired values', async () => {
      await assertHeaders({ parameters: [{ name: 'a', in: 'header' }] }, {}, []);
    });

    it('should not add the parameter name as a value if required but missing', async () => {
      await assertHeaders({ parameters: [{ name: 'a', in: 'header', required: true }] }, {}, []);
    });

    it('should set defaults if no value provided but is required', async () => {
      await assertHeaders(
        {
          parameters: [{ name: 'a', in: 'header', required: true, schema: { default: 'value' } }],
        },
        {},
        [{ name: 'a', value: 'value' }],
      );
    });

    it('should use the default of a required parameter that has an explicit `style`', async () => {
      await assertHeaders(
        {
          parameters: [
            { name: 'a', in: 'header', required: true, style: 'simple', explode: false, schema: { default: 'value' } },
          ],
        },
        {},
        [{ name: 'a', value: 'value' }],
      );
    });

    it('should set defaults from a `$ref` schema when required', async () => {
      const spec = Oas.init({
        paths: {
          '/header': {
            post: {
              parameters: [
                {
                  name: 'X-Auth',
                  in: 'header',
                  required: true,
                  schema: { $ref: '#/components/schemas/Token' },
                },
              ],
            },
          },
        },
        components: {
          schemas: {
            Token: { type: 'string', default: 'secret-token' },
          },
        },
      });

      const har = oasToHar(spec, spec.operation('/header', 'post'), {});

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.headers).toStrictEqual([{ name: 'X-Auth', value: 'secret-token' }]);
    });

    it('should set defaults from a content `$ref` schema when required', async () => {
      const spec = Oas.init({
        paths: {
          '/header': {
            post: {
              parameters: [
                {
                  name: 'X-Auth',
                  in: 'header',
                  required: true,
                  content: {
                    'text/plain': {
                      schema: { $ref: '#/components/schemas/Token' },
                    },
                  },
                },
              ],
            },
          },
        },
        components: {
          schemas: {
            Token: { type: 'string', default: 'secret-token' },
          },
        },
      });

      const har = oasToHar(spec, spec.operation('/header', 'post'), {});

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request.headers).toStrictEqual([{ name: 'X-Auth', value: 'secret-token' }]);
    });

    it('should pass in value if one is set and prioritize provided values', async () => {
      await assertHeaders(
        {
          parameters: [{ name: 'a', in: 'header', required: true, schema: { default: 'value' } }],
        },
        { header: { a: 'test' } },
        [{ name: 'a', value: 'test' }],
      );
    });

    it('should retain defined header casing', async () => {
      await assertHeaders(
        {
          parameters: [{ name: 'reqKey', in: 'header', required: true, schema: { default: 'value' } }],
        },
        { header: { reqKey: 'test' } },
        [{ name: 'reqKey', value: 'test' }],
      );
    });

    it('should match a header parameter case-insensitively against the supplied form data', async () => {
      await assertHeaders(
        {
          parameters: [{ name: 'X-Customer-Code', in: 'header', schema: { type: 'string' } }],
        },
        // `api/core` normalizes incoming header keys to lowercase before oas-to-har ever sees
        // them, so the form data key won't necessarily match the parameter's defined casing.
        { header: { 'x-customer-code': 'abc123' } },
        [{ name: 'X-Customer-Code', value: 'abc123' }],
      );
    });

    it('should pass an `accept` header if endpoint expects a content back from response', async () => {
      await assertHeaders(
        {
          parameters: [{ name: 'a', in: 'header', required: true, schema: { default: 'value' } }],
          responses: {
            200: {
              description: 'ok',
              content: {
                'application/xml': { schema: { type: 'array', items: {} } },
                'text/plain': { schema: { type: 'array', items: {} } },
              },
            },
          },
        },
        {},
        [
          { name: 'accept', value: 'application/xml' },
          { name: 'a', value: 'value' },
        ],
      );
    });

    it('should pass an `accept` header if endpoint expects a content back from response, but prioritize JSON', async () => {
      await assertHeaders(
        {
          parameters: [{ name: 'a', in: 'header', required: true, schema: { default: 'value' } }],
          responses: {
            200: {
              description: 'ok',
              content: {
                'application/xml': { schema: { type: 'array', items: {} } },
                'application/json': { schema: { type: 'array', items: {} } },
              },
            },
          },
        },
        {},
        [
          { name: 'accept', value: 'application/json' },
          { name: 'a', value: 'value' },
        ],
      );
    });

    it('should only add one `accept` header when multiple responses are present', async () => {
      await assertHeaders(
        {
          responses: {
            200: {
              description: 'OK',
              content: {
                'application/xml': {},
              },
            },
            400: {
              description: 'Bad Request',
              content: {
                'application/json': {},
              },
            },
          },
        },
        {},
        [{ name: 'accept', value: 'application/xml' }],
      );
    });

    it('should only receive one `accept` header if specified in values', async () => {
      await assertHeaders(
        {
          parameters: [{ name: 'accept', in: 'header' }],
          responses: {
            200: {
              description: 'OK',
              content: {
                'application/json': {},
                'application/xml': {},
              },
            },
          },
        },
        { header: { accept: 'application/xml' } },
        [{ name: 'accept', value: 'application/xml' }],
      );
    });

    it('should add `accept` header if specified in formdata', async () => {
      await assertHeaders(
        {
          responses: {
            200: {
              description: 'OK',
              content: {
                'application/json': {},
                'application/xml': {},
              },
            },
          },
        },
        { header: { accept: 'application/xml' } },
        [{ name: 'accept', value: 'application/xml' }],
      );
    });

    it('should add `content-type` header if specified in formdata', async () => {
      await assertHeaders(
        {
          requestBody: {
            content: {
              'application/json': {
                schema: { type: 'object' },
              },
              'application/x-www-form-urlencoded': {
                schema: { type: 'object' },
              },
            },
          },
        },
        { header: { 'content-type': 'application/x-www-form-urlencoded' } },
        [{ name: 'content-type', value: 'application/x-www-form-urlencoded' }],
      );
    });

    it('should add falsy values to the headers', async () => {
      await assertHeaders(
        {
          parameters: [{ name: 'id', in: 'header' }],
        },
        { header: { id: 0 } },
        [{ name: 'id', value: '0' }],
      );
    });

    describe('content-based parameters', () => {
      it('should JSON-encode header parameters with content: application/json', async () => {
        await assertHeaders(
          {
            parameters: [
              {
                name: 'x-custom',
                in: 'header',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        foo: { type: 'string' },
                        bar: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            ],
          },
          {
            header: {
              'x-custom': { foo: 'test', bar: 123 },
            },
          },
          [{ name: 'x-custom', value: '{"foo":"test","bar":123}' }],
        );
      });

      it('should handle empty object for content-based header parameters', async () => {
        await assertHeaders(
          {
            parameters: [
              {
                name: 'x-custom',
                in: 'header',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        foo: { type: 'string' },
                      },
                    },
                  },
                },
              },
            ],
          },
          {
            header: {
              'x-custom': {},
            },
          },
          [{ name: 'x-custom', value: '{}' }],
        );
      });

      it('should JSON-encode array header parameters', async () => {
        await assertHeaders(
          {
            parameters: [
              {
                name: 'x-custom',
                in: 'header',
                content: {
                  'application/json': {
                    schema: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                  },
                },
              },
            ],
          },
          {
            header: {
              'x-custom': ['a', 'b', 'c'],
            },
          },
          [{ name: 'x-custom', value: '["a","b","c"]' }],
        );
      });

      it('should not URL-encode content-based header values', async () => {
        await assertHeaders(
          {
            parameters: [
              {
                name: 'x-custom',
                in: 'header',
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        key: { type: 'string' },
                      },
                    },
                  },
                },
              },
            ],
          },
          {
            header: {
              'x-custom': { key: 'a&b=c' },
            },
          },
          [{ name: 'x-custom', value: '{"key":"a&b=c"}' }],
        );
      });

      it('should ignore style and explode when content is present', async () => {
        await assertHeaders(
          {
            parameters: [
              {
                name: 'x-custom',
                in: 'header',
                style: 'simple',
                explode: true,
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        foo: { type: 'string' },
                        bar: { type: 'integer' },
                      },
                    },
                  },
                },
              },
            ],
          },
          {
            header: {
              'x-custom': { foo: 'test', bar: 123 },
            },
          },
          [{ name: 'x-custom', value: '{"foo":"test","bar":123}' }],
        );
      });
    });

    describe('schema-based parameters', () => {
      it('should not URL-encode schema-based header values', async () => {
        await assertHeaders(
          {
            parameters: [
              {
                name: 'x-custom',
                in: 'header',
                schema: {
                  type: 'string',
                },
              },
            ],
          },
          {
            header: {
              'x-custom': 'value with spaces & special=chars',
            },
          },
          [{ name: 'x-custom', value: 'value with spaces & special=chars' }],
        );
      });

      it('should not URL-encode date-time header values (e.g. If-Modified-Since)', async () => {
        await assertHeaders(
          {
            parameters: [
              {
                name: 'If-Modified-Since',
                in: 'header',
                schema: {
                  type: 'string',
                  format: 'date-time',
                },
              },
            ],
          },
          {
            header: {
              'If-Modified-Since': 'Wed, 21 Oct 2015 07:28:00 GMT',
            },
          },
          [{ name: 'If-Modified-Since', value: 'Wed, 21 Oct 2015 07:28:00 GMT' }],
        );
      });

      it('should not URL-encode If-None-Match header values', async () => {
        await assertHeaders(
          {
            parameters: [
              {
                name: 'If-None-Match',
                in: 'header',
                schema: {
                  type: 'string',
                },
              },
            ],
          },
          {
            header: {
              'If-None-Match': '"abc123"',
            },
          },
          [{ name: 'If-None-Match', value: '"abc123"' }],
        );
      });

      it('should pass through header values with commas unencoded', async () => {
        await assertHeaders(
          {
            parameters: [
              {
                name: 'x-list',
                in: 'header',
                schema: {
                  type: 'string',
                },
              },
            ],
          },
          {
            header: {
              'x-list': 'item1, item2, item3',
            },
          },
          [{ name: 'x-list', value: 'item1, item2, item3' }],
        );
      });
    });
  });

  describe('common parameters', () => {
    let spec: Oas;

    beforeEach(() => {
      spec = Oas.init(commonParameters);
    });

    it('should work for common parameters', async () => {
      const har = oasToHar(spec, spec.operation('/anything/{id}', 'post'), {
        path: { id: 1234 },
        header: { 'x-extra-id': 'abcd' },
        query: { limit: 10 },
        cookie: { authtoken: 'password' },
      });

      await expect(har).toBeAValidHAR();
      expect(har.log.entries[0].request).toStrictEqual({
        bodySize: 0,
        cookies: [{ name: 'authtoken', value: 'password' }],
        headers: [{ name: 'x-extra-id', value: 'abcd' }],
        headersSize: 0,
        httpVersion: 'HTTP/1.1',
        queryString: [{ name: 'limit', value: '10' }],
        method: 'POST',
        url: 'https://httpbin.org/anything/1234',
      });
    });

    it('should not mutate the original operation that was passed in', () => {
      const operation = spec.operation('/anything/{id}', 'post');

      const existingCount = operation.schema?.parameters?.length || 0;

      expect(existingCount).not.toBe(0);

      oasToHar(spec, operation, {
        path: { id: 1234 },
        header: { 'x-extra-id': 'abcd' },
        query: { limit: 10 },
        cookie: { authtoken: 'password' },
      });

      expect(operation.schema.parameters).toHaveLength(existingCount);
    });
  });
});
