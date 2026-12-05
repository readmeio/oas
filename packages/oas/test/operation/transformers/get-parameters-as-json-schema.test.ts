import type {
  ExampleObject,
  MediaTypeObject,
  OperationObject,
  ParameterObject,
  ReferenceObject,
  RequestBodyObject,
  SchemaObject,
} from '../../../src/types.js';

import parametersCommonSpec from '@readme/oas-examples/3.0/json/parameters-common.json' with { type: 'json' };
import petstoreSpec from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import petstore_31Spec from '@readme/oas-examples/3.1/json/petstore.json' with { type: 'json' };
import schemaTypesSpec from '@readme/oas-examples/3.1/json/schema-types.json' with { type: 'json' };
import openapi32FeaturesSpec from '@readme/oas-examples/3.2/json/openapi32-features.json' with { type: 'json' };
import Ajv2020 from 'ajv/dist/2020.js';
import { toBeValidJSONSchemas } from 'jest-expect-jsonschema';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { PARAMETER_ORDERING } from '../../../src/extensions.js';
import Oas from '../../../src/index.js';
import { dereferenceRef } from '../../../src/utils.js';
import ablySpec from '../../__datasets__/ably.json' with { type: 'json' };
import circularSpec from '../../__datasets__/circular.json' with { type: 'json' };
import discriminatorsSpec from '../../__datasets__/discriminators.json' with { type: 'json' };
import embeddedDiscriminatorSpec from '../../__datasets__/embeded-discriminator.json' with { type: 'json' };
import intentionalNestedDiscriminatorSpec from '../../__datasets__/intentional-nested-discriminator.json' with { type: 'json' };
import invalidComponentSchemaNamesSpec from '../../__datasets__/invalid-component-schema-names.json' with { type: 'json' };
import cx3174 from '../../__datasets__/issues/CX-3174.json' with { type: 'json' };
import cx3183 from '../../__datasets__/issues/CX-3183.json' with { type: 'json' };
import cx3185 from '../../__datasets__/issues/CX-3185.json' with { type: 'json' };
import cx3194 from '../../__datasets__/issues/CX-3194.json' with { type: 'json' };
import cx3195 from '../../__datasets__/issues/CX-3195.json' with { type: 'json' };
import cx3205Alt from '../../__datasets__/issues/CX-3205-alt.json' with { type: 'json' };
import cx3213 from '../../__datasets__/issues/CX-3213.json' with { type: 'json' };
import cx3218 from '../../__datasets__/issues/CX-3218.json' with { type: 'json' };
import cx3256 from '../../__datasets__/issues/CX-3256.json' with { type: 'json' };
import cx3276 from '../../__datasets__/issues/CX-3276.json' with { type: 'json' };
import cx3280 from '../../__datasets__/issues/CX-3280.json' with { type: 'json' };
import cx3312 from '../../__datasets__/issues/CX-3312.json' with { type: 'json' };
import cx3359 from '../../__datasets__/issues/CX-3359.json' with { type: 'json' };
import cx3769 from '../../__datasets__/issues/CX-3769.json' with { type: 'json' };
import deepSelfRefInItems from '../../__datasets__/issues/deep-self-ref-in-items.json' with { type: 'json' };
import nonStandardComponentsSpec from '../../__datasets__/non-standard-components.json' with { type: 'json' };
import petstoreServerVarsSpec from '../../__datasets__/petstore-server-vars.json' with { type: 'json' };
import polymorphismQuirksSpec from '../../__datasets__/polymorphism-quirks.json' with { type: 'json' };
import polymorphismWithCircularRefSpec from '../../__datasets__/polymorphism-with-circular-ref.json' with { type: 'json' };
import readOnlyWriteOnlySpec from '../../__datasets__/readonly-writeonly.json' with { type: 'json' };
import refDeeplyNestedPathPointer from '../../__datasets__/ref-deeply-nested-path-pointer.json' with { type: 'json' };
import refEndpointToEndpoint from '../../__datasets__/ref-endpoint-to-endpoint.json' with { type: 'json' };
import { createOasForOperation } from '../../__fixtures__/create-oas.js';

function initQuerystringApi(openapi: string, pathItem: Record<string, unknown>, rest: Record<string, unknown> = {}) {
  return Oas.init({
    openapi,
    info: { title: 'querystring', version: '1.0.0' },
    paths: { '/search': pathItem },
    ...rest,
  });
}

/**
 * ajv does not know the `#`-suffixed 2020-12 dialect URI these schemas carry, and the compiled
 * draft is already fixed by the validator class.
 */
function withoutSchemaDialect(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutSchemaDialect);
  if (!value || typeof value !== 'object') return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== '$schema')
      .map(([key, entry]) => [key, withoutSchemaDialect(entry)]),
  );
}

/**
 * ajv validator for the merged `metadata` schema of `GET /search`.
 */
function metadataValidator(oas: Oas) {
  const schemas = oas.operation('/search', 'get').getParametersAsJSONSchema({ mergeIntoBodyAndMetadata: true });
  const ajv = new Ajv2020({ strict: false });
  return ajv.compile(withoutSchemaDialect(schemas?.[0].schema) as object);
}

// oxlint-disable-next-line vitest/require-hook
expect.extend({ toBeValidJSONSchemas });

describe('.getParametersAsJSONSchema()', () => {
  let ably: Oas;
  let circular: Oas;
  let discriminators: Oas;
  let embeddedDiscriminator: Oas;
  let parametersCommon: Oas;
  let petstore: Oas;
  let petstore_31: Oas;
  let petstoreServerVars: Oas;
  let polymorphismQuirks: Oas;
  let readOnlyWriteOnly: Oas;

  beforeAll(() => {
    ably = Oas.init(structuredClone(ablySpec));
    circular = Oas.init(structuredClone(circularSpec));
    discriminators = Oas.init(structuredClone(discriminatorsSpec));
    embeddedDiscriminator = Oas.init(structuredClone(embeddedDiscriminatorSpec));
    parametersCommon = Oas.init(structuredClone(parametersCommonSpec));
    petstore = Oas.init(structuredClone(petstoreSpec));
    petstore_31 = Oas.init(structuredClone(petstore_31Spec));
    petstoreServerVars = Oas.init(structuredClone(petstoreServerVarsSpec));
    polymorphismQuirks = Oas.init(structuredClone(polymorphismQuirksSpec));
    readOnlyWriteOnly = Oas.init(structuredClone(readOnlyWriteOnlySpec));
  });

  it('should return with null if there are no parameters', () => {
    expect(createOasForOperation({ parameters: [] }).operation('/', 'get').getParametersAsJSONSchema()).toBeNull();
    expect(createOasForOperation({}).operation('/', 'get').getParametersAsJSONSchema()).toBeNull();
  });

  it('should ignore reserved custom header parameters case-insensitively', async () => {
    const oas = createOasForOperation(
      {
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'header', name: 'Accept', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'accept', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'ACCEPT', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'Content-Type', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'content-type', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'CONTENT-TYPE', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'Authorization', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'authorization', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'AUTHORIZATION', required: true, schema: { type: 'string' } },
          { in: 'header', name: 'X-Request-ID', required: true, schema: { type: 'string' } },
        ],
      },
      { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
    );

    const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

    expect(schemas).toStrictEqual([
      {
        label: 'Headers',
        type: 'header',
        schema: {
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            'X-Request-ID': {
              type: 'string',
            },
          },
          required: ['X-Request-ID'],
        },
      },
    ]);
    await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
  });

  it('should render a reserved `Authorization` header param when the operation has no security scheme (CX-3611)', async () => {
    // `Accept` and `Content-Type` are still ignored because ReadMe computes them, but stripping
    // `Authorization` here would remove the only way to authenticate, so it should render.
    const oas = createOasForOperation({
      parameters: [
        { in: 'header', name: 'Accept', required: true, schema: { type: 'string' } },
        { in: 'header', name: 'Content-Type', required: true, schema: { type: 'string' } },
        { in: 'header', name: 'Authorization', required: true, schema: { type: 'string' } },
        { in: 'header', name: 'authorization', required: true, schema: { type: 'string' } },
        { in: 'header', name: 'X-Request-ID', required: true, schema: { type: 'string' } },
      ],
    });

    const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

    expect(schemas).toStrictEqual([
      {
        label: 'Headers',
        type: 'header',
        schema: {
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            Authorization: {
              type: 'string',
            },
            authorization: {
              type: 'string',
            },
            'X-Request-ID': {
              type: 'string',
            },
          },
          required: ['Authorization', 'authorization', 'X-Request-ID'],
        },
      },
    ]);
    await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
  });

  it('should not ignore reserved names outside of header parameters', async () => {
    const oas = createOasForOperation({
      parameters: [
        { in: 'path', name: 'Accept', required: true, schema: { type: 'string' } },
        { in: 'query', name: 'Content-Type', required: true, schema: { type: 'string' } },
        { in: 'cookie', name: 'Authorization', required: true, schema: { type: 'string' } },
      ],
    });

    const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

    expect(schemas).toStrictEqual([
      {
        label: 'Path Params',
        type: 'path',
        schema: {
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            Accept: {
              type: 'string',
            },
          },
          required: ['Accept'],
        },
      },
      {
        label: 'Query Params',
        type: 'query',
        schema: {
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            'Content-Type': {
              type: 'string',
            },
          },
          required: ['Content-Type'],
        },
      },
      {
        label: 'Cookie Params',
        type: 'cookie',
        schema: {
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            Authorization: {
              type: 'string',
            },
          },
          required: ['Authorization'],
        },
      },
    ]);
    await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
  });

  it('should preserve request body schemas when ignoring reserved custom header parameters', async () => {
    const oas = createOasForOperation({
      parameters: [
        {
          in: 'header',
          name: 'Content-Type',
          schema: {
            default: 'text/plain',
            type: 'string',
          },
        },
      ],
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'object',
              properties: {
                id: {
                  type: 'string',
                },
              },
            },
          },
        },
      },
    });

    const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

    expect(schemas).toStrictEqual([
      {
        label: 'Body Params',
        type: 'body',
        schema: {
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            id: {
              type: 'string',
            },
          },
        },
      },
    ]);
    await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
  });

  describe('type sorting', () => {
    let operation: OperationObject;

    beforeEach(() => {
      operation = {
        parameters: [
          { in: 'path', name: 'path parameter', schema: { type: 'string' } },
          { in: 'query', name: 'query parameter', schema: { type: 'string' } },
          { in: 'header', name: 'header parameter', schema: { type: 'string' } },
          { in: 'cookie', name: 'cookie parameter', schema: { type: 'string' } },
        ],
        requestBody: {
          description: 'Body description',
          content: {},
        },
      };
    });

    it('should return with a json schema for each parameter type (formData instead of body)', async () => {
      (operation.requestBody as RequestBodyObject).content = {
        'application/x-www-form-urlencoded': {
          schema: {
            type: 'object',
            properties: { a: { type: 'string' } },
          },
        },
      };

      const oas = createOasForOperation(operation);
      const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

      expect(schemas).toMatchSnapshot();
      expect(schemas?.map(js => js.type)).toStrictEqual(['path', 'query', 'cookie', 'formData', 'header']);
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should return with a json schema for each parameter type (body instead of formData)', async () => {
      (operation.requestBody as RequestBodyObject).content = {
        'application/json': {
          schema: {
            type: 'object',
            properties: { a: { type: 'string' } },
          },
        },
      };

      const oas = createOasForOperation(operation);
      const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

      expect(schemas).toMatchSnapshot();
      expect(schemas?.map(js => js.type)).toStrictEqual(['path', 'query', 'body', 'cookie', 'header']);
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should support a custom ordering with the `x-readme.parameter-ordering` extension', async () => {
      const custom = structuredClone(operation);
      custom['x-readme'] = {
        [PARAMETER_ORDERING]: ['path', 'header', 'cookie', 'query', 'body', 'form'],
      };

      const oas = createOasForOperation(custom);
      const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

      expect(schemas?.map(js => js.type)).toStrictEqual(['path', 'header', 'cookie', 'query']);
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });
  });

  describe('$schema version', () => {
    it('should add the v4 schema version to OpenAPI 3.0.x schemas', async () => {
      const operation = petstore.operation('/pet', 'post');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema.$schema).toBe('http://json-schema.org/draft-04/schema#');
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should add v2020-12 schema version on OpenAPI 3.1 schemas', async () => {
      const operation = petstore_31.operation('/pet', 'post');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema#');
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });
  });

  describe('parameters', () => {
    it('should convert parameters to JSON schema', async () => {
      const operation = petstore.operation('/pet/{petId}', 'delete');
      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas).toMatchSnapshot();
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    describe('polymorphism', () => {
      it('should merge allOf schemas together', async () => {
        const operation = polymorphismQuirks.operation('/allof-with-empty-object-property', 'post');

        expect(operation.getRequestBody('application/json')).toStrictEqual({
          description: undefined,
          mediaType: 'application/json',
          mediaTypeObject: {
            schema: {
              // Sanity check to ensure that the schema we're processing has an `allOf` in it.
              allOf: [
                { $ref: '#/components/schemas/api.WithdrawalRequest' },
                {
                  type: 'object',
                  properties: {
                    token: {
                      allOf: [
                        {
                          $ref: '#/components/schemas/core.Token',
                        },
                        {
                          properties: {
                            data: {
                              $ref: '#/components/schemas/core.TokenData',
                            },
                          },
                          type: 'object',
                        },
                      ],
                    },
                  },
                },
              ],
            },
          },
        });

        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[0]?.schema?.properties).toStrictEqual({
          amount: expect.any(Object),
          token: expect.any(Object),
          user: expect.any(Object),
        });

        expect(schemas).toMatchSnapshot();
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should preserve a string `oneOf` branch when the parent also has sibling `items`', () => {
        const oas = Oas.init(structuredClone(cx3185));
        const operation = oas.operation('/api/v1/employees', 'get');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[0].schema).toStrictEqual({
          $schema: 'https://json-schema.org/draft/2020-12/schema#',
          type: 'object',
          properties: {
            filter: {
              type: 'object',
              properties: {
                ids: {
                  oneOf: [
                    { type: 'string' },
                    {
                      type: 'array',
                      items: {
                        type: 'integer',
                      },
                    },
                  ],
                },
              },
              required: [],
            },
          },
        });
      });

      it('should preserve `$ref` pointers when used within a merged `allOf` schema', async () => {
        const oas = Oas.init(structuredClone(cx3183));
        const operation = oas.operation('/orders', 'post');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[0].schema).toStrictEqual({
          $schema: 'https://json-schema.org/draft/2020-12/schema#',
          oneOf: [
            {
              title: 'problem-branch',
              type: 'object',
              properties: {
                delivery: {
                  type: 'object',
                  description: "The customer's shipping address.",
                  properties: {
                    first_name: { type: 'string' },
                    last_name: { type: 'string' },
                    address1: { type: 'string' },
                    city: { type: 'string' },
                    zip_code: { type: 'string' },
                    house_number: {
                      $ref: '#/paths/~1third/post/requestBody/content/application~1json/schema/properties/house_number',
                    },
                  },
                },
              },
            },
            {
              title: 'delivery-source',
              type: 'object',
              properties: {
                delivery: {
                  type: 'object',
                  properties: {
                    first_name: { type: 'string' },
                    last_name: { type: 'string' },
                    address1: { type: 'string' },
                    city: { type: 'string' },
                    zip_code: { type: 'string' },
                    house_number: {
                      $ref: '#/paths/~1third/post/requestBody/content/application~1json/schema/properties/house_number',
                    },
                  },
                },
              },
            },
          ],
          paths: {
            '/third': {
              post: {
                requestBody: {
                  content: {
                    'application/json': {
                      schema: {
                        properties: {
                          house_number: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('`content` support', () => {
      it('should support `content` on parameters', async () => {
        const oas = createOasForOperation({
          parameters: [
            {
              name: 'userId',
              description: 'Filter the data by userId',
              in: 'query',
              content: { 'application/json': { schema: { type: 'string' } } },
            },
          ],
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas?.[0].schema.properties?.userId).toStrictEqual({
          type: 'string',
          description: 'Filter the data by userId',
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should prioritize `application/json` if present', async () => {
        const oas = createOasForOperation({
          parameters: [
            {
              name: 'userId',
              in: 'query',
              content: {
                'application/json': { schema: { type: 'integer' } },
                'application/xml': { schema: { type: 'string' } },
              },
            },
          ],
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas?.[0].schema.properties?.userId).toStrictEqual({
          type: 'integer',
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it("should prioritize JSON-like content types if they're present", async () => {
        const oas = createOasForOperation({
          parameters: [
            {
              name: 'userId',
              in: 'query',
              content: {
                // Though is the first entry here is XML, we should actually use the second instead
                // because it's JSON-like.
                'application/xml': { schema: { type: 'string' } },
                'application/vnd.github.v3.star+json': {
                  schema: { type: 'integer' },
                },
              },
            },
          ],
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas?.[0].schema.properties?.userId).toStrictEqual({
          type: 'integer',
        });
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should use the first content type if `application/json` is not present', async () => {
        const oas = createOasForOperation({
          parameters: [
            {
              name: 'userId',
              in: 'query',
              content: {
                'application/xml': { schema: { type: 'integer' } },
                'text/plain': { schema: { type: 'string' } },
              },
            },
          ],
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas?.[0].schema.properties?.userId).toStrictEqual({
          type: 'integer',
        });
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('common parameters', () => {
      it('should override path-level parameters on the operation level', async () => {
        const operation = parametersCommon.operation('/anything/{id}/override', 'get');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[0].schema.properties?.id).toHaveProperty('description', 'A comma-separated list of IDs');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should add common parameter to path params', async () => {
        const operation = parametersCommon.operation('/anything/{id}', 'get');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[0].schema.properties?.id).toHaveProperty('description', 'ID parameter');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });
  });

  describe('request bodies', () => {
    describe('should convert request bodies to JSON schema', () => {
      it('application/json', async () => {
        const operation = petstore.operation('/pet', 'post');

        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas).toMatchSnapshot();
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('application/x-www-form-urlencoded', async () => {
        const operation = petstoreServerVars.operation('/pet/{petId}', 'post');

        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas).toMatchSnapshot();
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    it('should not return anything for an empty schema', () => {
      const oas = createOasForOperation({
        requestBody: {
          description: 'Body description',
          content: {
            'application/json': {
              schema: {},
            },
          },
        },
      });

      const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

      expect(schemas).toHaveLength(0);
    });

    it('should not return anything for a requestBody that has no schema', () => {
      const oas = createOasForOperation({
        requestBody: {
          description: 'Body description',
          content: {
            'text/plain': {
              example: '',
            },
          },
        },
      });

      const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

      expect(schemas).toHaveLength(0);
    });

    describe('polymorphic quirks', () => {
      it('should preserve schema `title` properties', () => {
        const oas = Oas.init(structuredClone(cx3194));
        const operation = oas.operation('/first-endpoint/{test}', 'post');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[1].schema).toStrictEqual({
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            test: {
              type: 'object',
              oneOf: [
                {
                  title: 'Test 1',
                  type: 'object',
                  properties: {
                    test: {
                      type: 'string',
                    },
                    testik: {
                      type: 'string',
                    },
                    testiks: {
                      type: 'string',
                    },
                  },
                  'x-readme-ref-name': 'Testsasffqefeq',
                },
              ],
            },
          },
          components: {
            schemas: {
              Testsasffqefeq: {
                type: 'object',
                properties: {
                  test: {
                    type: 'string',
                  },
                },
                'x-readme-ref-name': 'Testsasffqefeq',
              },
            },
          },
        });
      });

      it('should preserve siblings if they are `$ref` pointers', async () => {
        const oas = Oas.init(structuredClone(cx3195));
        const operation = oas.operation('/v1/merchants/', 'post');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[0].schema).toStrictEqual({
          $schema: 'http://json-schema.org/draft-04/schema#',
          $ref: '#/components/schemas/Example',
          components: {
            schemas: {
              Example: {
                type: 'object',
                properties: {
                  cardAcceptanceSettings: {
                    type: 'object',
                    properties: {
                      second: {
                        type: 'string',
                        examples: ['002'],
                      },
                      first: {
                        type: 'string',
                        examples: ['001'],
                      },
                      third: {
                        type: 'string',
                        examples: ['003'],
                      },
                    },
                    'x-readme-ref-name': 'First',
                  },
                  id: {},
                },
                'x-readme-ref-name': 'Example',
              },
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });
  });

  describe('$ref quirks', () => {
    it("should retain $ref pointers in the schema even if they're circular", async () => {
      const operation = circular.operation('/', 'put');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas).toMatchSnapshot();
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should retain component schemas if the request body is a polymorphic circular $ref', async () => {
      const oas = Oas.init(structuredClone(polymorphismWithCircularRefSpec));
      const operation = oas.operation('/admin/search', 'post');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema?.properties).toStrictEqual({
        pageSize: expect.any(Object),
        pageOffset: expect.any(Object),
        searchQuery: expect.any(Object),
        filters: expect.any(Object),
        filterBinder: expect.any(Object),
        sortFields: expect.any(Object),
        returnedFieldNames: expect.any(Object),
        searchResultFields: {
          type: ['array', 'null'],
          description: expect.any(String),
          items: {
            // `SearchFieldModel` is a circular reference.
            $ref: '#/components/schemas/SearchFieldModel',
          },
        },
      });

      expect(schemas?.[0].schema.components?.schemas).toStrictEqual({
        SearchFieldModel: expect.any(Object),
        SearchFilter: expect.any(Object),
        SearchSort: expect.any(Object),
      });

      expect(schemas).toMatchSnapshot();

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should be able to handle non-standard component names like `x-definitions`', async () => {
      const oas = Oas.init(structuredClone(nonStandardComponentsSpec));
      const operation = oas.operation('/api/v5/schema/', 'post');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema).toStrictEqual({
        $schema: 'http://json-schema.org/draft-04/schema#',
        type: 'object',
        required: ['ext', 'fields', 'name', 'scope_id', 'status', 'type'],
        properties: expect.any(Object),
        components: {
          'x-definitions': expect.any(Object),
        },
      });

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should inline top-level property refs for allOf merges when refs are deeply nested', async () => {
      const oas = createOasForOperation(
        {
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  allOf: [
                    { $ref: '#/components/schemas/Base' },
                    {
                      type: 'object',
                      properties: {
                        name: { type: 'string' },
                      },
                    },
                  ],
                },
              },
            },
          },
        },
        {
          schemas: {
            Leaf: {
              type: 'object',
              properties: {
                value: { type: 'number' },
              },
            },
            Middle: {
              type: 'object',
              properties: {
                leaf: { $ref: '#/components/schemas/Leaf' },
                stem: {
                  type: 'string',
                  enum: ['red', 'green', 'blue'],
                },
              },
            },
            Base: {
              type: 'object',
              properties: {
                middle: { $ref: '#/components/schemas/Middle' },
              },
            },
          },
        },
      );

      const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

      expect(schemas?.[0].schema).toStrictEqual({
        $schema: 'http://json-schema.org/draft-04/schema#',
        type: 'object',
        properties: {
          middle: {
            type: 'object',
            properties: {
              leaf: { $ref: '#/components/schemas/Leaf' },
              stem: {
                enum: ['red', 'green', 'blue'],
                type: 'string',
              },
            },
            'x-readme-ref-name': 'Middle',
          },
          name: { type: 'string' },
        },
        components: {
          schemas: {
            Leaf: {
              type: 'object',
              properties: {
                value: { type: 'number' },
              },
              'x-readme-ref-name': 'Leaf',
            },
          },
        },
        'x-readme-ref-name': 'Base',
      });

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should be able to handle a schema with specification-invalid component names without erroring', async () => {
      const oas = Oas.init(structuredClone(invalidComponentSchemaNamesSpec));
      const operation = oas.operation('/pet', 'post');

      const schemas = operation.getParametersAsJSONSchema();

      // `POST /pet` has a root-level `$ref` pointer to `#/components/requestBodies/pet%20payload`
      // but we were able to safely follow that to its resolved `schemas/Pet` state for the schema
      // here.
      expect(schemas?.[0].schema).toStrictEqual({
        $ref: '#/components/schemas/Pet',
        $schema: 'http://json-schema.org/draft-04/schema#',
        components: {
          schemas: expect.objectContaining({
            Pet: {
              properties: expect.objectContaining({
                name: {
                  examples: ['doggie'],
                  type: 'string',
                },
              }),
              required: ['name', 'photoUrls'],
              type: 'object',
              'x-readme-ref-name': 'Pet',
            },
          }),
        },
      });

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should retain component schemas when the same is used in a parameter and request body', async () => {
      const oas = createOasForOperation(
        {
          parameters: [
            {
              name: 'status',
              in: 'path',
              required: true,
              schema: {
                $ref: '#/components/schemas/StatusEnum',
              },
            },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: {
                      $ref: '#/components/schemas/StatusEnum',
                    },
                  },
                },
              },
            },
          },
        },
        {
          schemas: {
            StatusEnum: {
              type: 'string',
              enum: ['pending', 'approved', 'rejected'],
            },
          },
        },
      );

      const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

      expect(schemas).toHaveLength(2);
      expect(schemas?.[0].schema).toStrictEqual({
        $schema: 'http://json-schema.org/draft-04/schema#',
        type: 'object',
        properties: { status: { $ref: '#/components/schemas/StatusEnum' } },
        required: ['status'],
        components: {
          schemas: {
            StatusEnum: {
              type: 'string',
              enum: ['pending', 'approved', 'rejected'],
              'x-readme-ref-name': 'StatusEnum',
            },
          },
        },
      });

      expect(schemas?.[1].schema).toStrictEqual({
        properties: { status: { $ref: '#/components/schemas/StatusEnum' } },
        type: 'object',
        $schema: 'http://json-schema.org/draft-04/schema#',
        components: {
          schemas: {
            StatusEnum: {
              type: 'string',
              enum: ['pending', 'approved', 'rejected'],
              'x-readme-ref-name': 'StatusEnum',
            },
          },
        },
      });

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should retain a deeply nested self-referential and encoded path schema', async () => {
      const oas = Oas.init(refDeeplyNestedPathPointer);
      const operation = oas.operation('/v1/reseller/program/create', 'post');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema).toStrictEqual({
        $schema: 'https://json-schema.org/draft/2020-12/schema#',
        type: 'object',
        properties: {
          'Query Params': {
            type: 'object',
            oneOf: expect.any(Array),
          },
        },
        required: ['Query Params'],
        components: {
          schemas: {
            StartDescription: expect.any(Object),
            EndDescription: expect.any(Object),
            ProgramName: expect.any(Object),
          },
        },
        paths: {
          '/v1/reseller/program/create': {
            post: {
              parameters: {
                0: {
                  schema: {
                    oneOf: [
                      {
                        properties: {
                          business_id: {
                            type: 'string',
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
          },
        },
      });

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should support `$ref` pointers pointing to the response of another operation', async () => {
      const oas = Oas.init(refEndpointToEndpoint);
      let operation = oas.operation('/endpoint1', 'get');

      const expectedResponseSchema = {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
        },
      };

      const responseSchemas = operation.getResponseAsJSONSchema('200');

      expect(responseSchemas?.[0].schema).toStrictEqual({
        $schema: 'https://json-schema.org/draft/2020-12/schema#',
        ...expectedResponseSchema,
      });

      await expect(responseSchemas?.map(s => s.schema)).toBeValidJSONSchemas();

      operation = oas.operation('/endpoint2', 'post');
      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema).toStrictEqual({
        $schema: 'https://json-schema.org/draft/2020-12/schema#',
        $ref: '#/paths/~1endpoint1/get/responses/200/content/application~1json/schema',
        paths: {
          '/endpoint1': {
            get: {
              responses: {
                '200': {
                  content: {
                    'application/json': {
                      schema: expectedResponseSchema,
                    },
                  },
                },
              },
            },
          },
        },
      });

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should support `$ref` pointers that have escaped curly braces', async () => {
      const oas = Oas.init({
        openapi: '3.0.3',
        info: {
          title: 'Example API',
          version: '1.0.0',
        },
        paths: {
          '/first-endpoint/{test}': {
            post: {
              parameters: [
                {
                  name: 'test',
                  in: 'path',
                  required: true,
                  schema: {
                    type: 'string',
                  },
                },
              ],
              responses: {
                '200': {
                  description: 'OK',
                },
              },
            },
          },
          '/second-endpoint/{hm}': {
            post: {
              parameters: [
                {
                  name: 'hm',
                  in: 'path',
                  required: true,
                  schema: {
                    $ref: '#/paths/~1first-endpoint~1%7Btest%7D/post/parameters/0/schema',
                  },
                },
              ],
              responses: {
                '200': {
                  description: 'OK',
                },
              },
            },
          },
        },
      });

      const operation = oas.operation('/second-endpoint/{hm}', 'post');
      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema).toStrictEqual({
        $schema: 'http://json-schema.org/draft-04/schema#',
        type: 'object',
        properties: {
          hm: {
            $ref: '#/paths/~1first-endpoint~1%7Btest%7D/post/parameters/0/schema',
          },
        },
        required: ['hm'],
        paths: {
          '/first-endpoint/{test}': {
            post: {
              parameters: {
                0: {
                  schema: {
                    type: 'string',
                  },
                },
              },
            },
          },
        },
      });

      // Ensure that the `$ref` we have can actually be resolved.
      expect(
        dereferenceRef(structuredClone(schemas?.[0].schema.properties?.hm), structuredClone(oas.api)),
      ).toStrictEqual({
        type: 'string',
      });

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should preserve `$ref` pointers in a `anyOf` subschema', async () => {
      const oas = Oas.init(structuredClone(cx3205Alt));
      const operation = oas.operation('/endpoint', 'post');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema?.oneOf).toHaveLength(2);
      expect((schemas?.[0].schema?.oneOf?.[1] as SchemaObject).properties).toHaveProperty('criteria', {
        $ref: '#/components/schemas/agent-bulk-operations_bulk-filter-criteria',
      });

      expect(schemas?.[0].schema?.components).toStrictEqual({
        schemas: {
          'agent-bulk-operations_bulk-filter-criteria': {
            type: 'object',
            properties: expect.any(Object),
            'x-readme-ref-name': 'agent-bulk-operations_bulk-filter-criteria',
          },
        },
      });

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });
  });

  describe('polymorphism / discriminators', () => {
    it('should retain discriminator `mapping` refs when present', async () => {
      const operation = discriminators.operation('/anything/discriminator-with-mapping', 'patch');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas).toMatchSnapshot();
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should support a discriminator at the root of a requestBody', async () => {
      const operation = ably.operation('/accounts/{account_id}/apps', 'post');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema).toStrictEqual({
        $schema: 'http://json-schema.org/draft-04/schema#',
        type: 'object',
        properties: {
          account_id: {
            type: 'string',
            description: 'The account ID of the account in which to create the application.',
          },
        },
        required: ['account_id'],
      });

      expect(schemas?.[1].schema).toStrictEqual({
        $schema: 'http://json-schema.org/draft-04/schema#',
        $ref: '#/components/schemas/app_post',
        components: {
          schemas: {
            app_post: {
              additionalProperties: false,
              properties: expect.any(Object),
              required: ['name'],
              type: 'object',
              'x-readme-ref-name': 'app_post',
            },
          },
        },
      });

      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });
  });

  describe('type', () => {
    describe('request bodies', () => {
      describe('repair invalid schema that has no `type`', () => {
        it('should add a missing `type: object` on a schema that is clearly an object', async () => {
          const oas = createOasForOperation(
            {
              requestBody: {
                content: {
                  'application/json': {
                    schema: {
                      properties: {
                        uri: {
                          type: 'string',
                          format: 'uri',
                        },
                        messages: {
                          type: 'array',
                          items: {
                            $ref: '#/components/schemas/messages',
                          },
                        },
                        user: {
                          $ref: '#/components/schemas/user',
                        },
                      },
                    },
                  },
                },
              },
            },
            {
              schemas: {
                messages: {
                  properties: {
                    message: {
                      type: 'string',
                    },
                  },
                },
                user: {
                  required: ['user_id'],
                  properties: {
                    user_id: {
                      type: 'integer',
                    },
                  },
                },
              },
            },
          );

          const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

          expect(schemas?.[0].schema.components?.schemas?.messages.type).toBe('object');
          expect(schemas?.[0].schema.components?.schemas?.user.type).toBe('object');
          await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
        });
      });
    });
  });

  describe('descriptions', () => {
    it.todo('should pass through description on requestBody');

    it('should pass through description on parameters', async () => {
      const oas = createOasForOperation({
        parameters: [
          {
            in: 'header',
            name: 'X-Accept',
            description: 'Expected response format.',
            schema: {
              type: 'string',
            },
          },
        ],
      });

      const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

      expect(schemas).toStrictEqual([
        {
          label: 'Headers',
          type: 'header',
          schema: {
            $schema: 'http://json-schema.org/draft-04/schema#',
            type: 'object',
            properties: {
              'X-Accept': {
                description: 'Expected response format.',
                type: 'string',
              },
            },
          },
        },
      ]);
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });

    it('should pass through description on parameter when referenced as a `$ref` and a `requestBody` is present', async () => {
      const oas = createOasForOperation(
        {
          parameters: [
            {
              $ref: '#/components/parameters/pathId',
            },
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                },
              },
            },
          },
        },
        {
          parameters: {
            pathId: {
              name: 'pathId',
              in: 'path',
              description: 'Description for the pathId',
              required: true,
              schema: {
                type: 'integer',
                format: 'uint32',
              },
            },
          },
        },
      );

      const operation = oas.operation('/', 'get');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema).toStrictEqual({
        $schema: 'http://json-schema.org/draft-04/schema#',
        type: 'object',
        properties: {
          pathId: {
            type: 'integer',
            format: 'uint32',
            description: 'Description for the pathId',
          },
        },
        required: ['pathId'],
      });
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });
  });

  describe('required', () => {
    it.todo('should pass through `required` on parameters');

    it('should make things required correctly for request bodies', async () => {
      const operation = polymorphismQuirks.operation('/allof-with-oneOf', 'post');

      const schemas = operation.getParametersAsJSONSchema();

      expect(schemas?.[0].schema).toHaveProperty('$ref', '#/components/schemas/QuoteCreationRequest');
      expect(schemas?.[0].schema.components?.schemas?.QuoteCreationRequest.oneOf?.[0]).toHaveProperty('required', [
        'sourceCurrencyCode',
        'destinationCurrencyCode',
        'quoteType',
      ]);
      await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
    });
  });

  describe('`example` / `examples` support', () => {
    describe('parameters', () => {
      it.each([['example'], ['examples']])(
        'should pick up `%s` if declared outside of the schema',
        async exampleProp => {
          function createExample(value, inSchema = false) {
            if (exampleProp === 'example') {
              return value;
            }

            if (inSchema) {
              return [value];
            }

            return {
              distinctName: {
                value,
              },
            };
          }

          const oas = createOasForOperation({
            parameters: [
              {
                in: 'query',
                name: 'query parameter',
                schema: {
                  type: 'string',
                },
                [exampleProp]: createExample('example foo'),
              },
              {
                in: 'query',
                name: 'query parameter alt',
                schema: {
                  type: 'string',
                  [exampleProp]: createExample('example bar', true),
                },
              },
            ],
          });

          const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

          expect(schemas).toStrictEqual([
            {
              type: 'query',
              label: 'Query Params',
              schema: {
                $schema: 'http://json-schema.org/draft-04/schema#',
                type: 'object',
                properties: {
                  'query parameter': {
                    type: 'string',
                    examples: ['example foo'],
                  },
                  'query parameter alt': {
                    type: 'string',
                    examples: ['example bar'],
                  },
                },
              },
            },
          ]);

          await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
        },
      );

      it('should use `dataValue` and `serializedValue` when an example has no `value`', async () => {
        const oas = createOasForOperation({
          parameters: [
            {
              name: 'limit',
              in: 'query',
              schema: { type: 'integer' },
              examples: {
                small: { dataValue: 5 },
                encoded: { serializedValue: '10' },
                preferred: { value: 1, dataValue: 2 },
              },
            },
          ],
          responses: { '200': { description: 'OK' } },
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas?.[0].schema).toMatchObject({
          properties: {
            limit: { type: 'integer', examples: [5, '10', 1] },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should resolve a parameter `content` `$ref`', async () => {
        const oas = Oas.init({
          openapi: '3.2.0',
          info: { title: 'media types', version: '1.0.0' },
          paths: {
            '/': {
              get: {
                parameters: [
                  {
                    name: 'filter',
                    in: 'query',
                    content: {
                      'application/json': { $ref: '#/components/mediaTypes/Filter' },
                    },
                  },
                ],
                responses: { '200': { description: 'OK' } },
              },
            },
          },
          components: {
            mediaTypes: {
              Filter: { schema: { type: 'object', properties: { q: { type: 'string' } } } },
            },
          },
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas?.[0].schema).toMatchObject({
          properties: {
            filter: { type: 'object', properties: { q: { type: 'string' } } },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should support top-level `$ref` pointers', async () => {
        const oas = createOasForOperation({
          operationId: 'listTransactions',
          parameters: [
            {
              name: 'created_from',
              in: 'query',
              schema: {
                type: 'string',
              },
              examples: {
                'date-and-time': {
                  value: '2021-01-01T12:00:00',
                },
              },
            },
            {
              name: 'created_until',
              in: 'query',
              schema: {
                type: 'string',
              },
              examples: {
                $ref: '#/paths/~1/get/parameters/0/examples',
              } as Record<string, ExampleObject | ReferenceObject>,
            },
          ],
          responses: {
            '200': {
              description: 'OK',
            },
          },
        });

        const operation = oas.operation('/', 'get');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[0].schema).toStrictEqual({
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            created_from: { type: 'string', examples: ['2021-01-01T12:00:00'] },
            created_until: { type: 'string' },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('request bodies', () => {
      it('should use `dataValue` when a request body example has no `value`', async () => {
        const oas = createOasForOperation({
          requestBody: {
            content: {
              'application/json': {
                examples: {
                  example1: {
                    dataValue: { name: 'John Doe', age: { name: 'test' } },
                  },
                },
                schema: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    age: {
                      type: 'object',
                      properties: {
                        name: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'OK' } },
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas?.[0].schema).toMatchObject({
          properties: {
            name: { examples: ['John Doe'] },
            age: { properties: { name: { examples: ['test'] } } },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should not give a nested property the example of a shallower property with the same name', async () => {
        const oas = createOasForOperation({
          requestBody: {
            content: {
              'application/json': {
                examples: {
                  example1: {
                    value: { name: 'John Doe', age: { name: 'test' } },
                  },
                },
                schema: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    age: {
                      type: 'object',
                      properties: {
                        name: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'OK',
            },
          },
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas?.[0].schema).toStrictEqual({
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            name: { type: 'string', examples: ['John Doe'] },
            age: {
              type: 'object',
              properties: {
                name: { type: 'string', examples: ['test'] },
              },
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });
  });

  describe('deprecated', () => {
    describe('parameters', () => {
      it('should pass through deprecated on parameters', async () => {
        const oas = createOasForOperation({
          parameters: [
            {
              in: 'header',
              name: 'X-Accept',
              deprecated: true,
              schema: {
                type: 'string',
              },
            },
          ],
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas).toStrictEqual([
          {
            label: 'Headers',
            type: 'header',
            schema: {
              $schema: 'http://json-schema.org/draft-04/schema#',
              type: 'object',
              properties: {
                'X-Accept': {
                  type: 'string',
                  deprecated: true,
                },
              },
            },
          },
        ]);
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should pass through deprecated on parameter when referenced as a `$ref` and a `requestBody` is present', async () => {
        const oas = createOasForOperation(
          {
            parameters: [
              {
                $ref: '#/components/parameters/pathId',
              },
            ],
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                  },
                },
              },
            },
          },
          {
            parameters: {
              pathId: {
                name: 'pathId',
                in: 'path',
                deprecated: true,
                schema: {
                  type: 'integer',
                  format: 'uint32',
                },
              },
            },
          },
        );

        const operation = oas.operation('/', 'get');

        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[0]?.schema).toStrictEqual({
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            pathId: {
              type: 'integer',
              format: 'uint32',
              deprecated: true,
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('request bodies', () => {
      it('should pass through deprecated on a request body schema property', async () => {
        const oas = createOasForOperation({
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  properties: {
                    uri: {
                      type: 'string',
                      format: 'uri',
                    },
                    messages: {
                      type: 'array',
                      items: {
                        type: 'string',
                      },
                      deprecated: true,
                    },
                  },
                },
              },
            },
          },
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas).toStrictEqual([
          {
            type: 'body',
            label: 'Body Params',
            schema: {
              $schema: 'http://json-schema.org/draft-04/schema#',
              type: 'object',
              properties: {
                uri: { type: 'string', format: 'uri' },
                messages: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                  deprecated: true,
                },
              },
            },
          },
        ]);

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should preserve non-circular, but reused `$ref` pointers', async () => {
        const oas = createOasForOperation(
          {
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      name: {
                        allOf: [
                          {
                            $ref: '#/components/schemas/Pet',
                          },
                        ],
                      },
                      name2: {
                        $ref: '#/components/schemas/Pet',
                      },
                    },
                  },
                },
              },
            },
          },
          {
            schemas: {
              Pet: {
                type: 'object',
                required: ['id', 'name'],
                properties: {
                  id: {
                    type: 'integer',
                    format: 'int64',
                  },
                  name: {
                    type: 'string',
                  },
                  tag: {
                    type: 'string',
                  },
                },
              },
            },
          },
        );

        const operation = oas.operation('/', 'get');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas?.[0].schema).toStrictEqual({
          $schema: 'http://json-schema.org/draft-04/schema#',
          type: 'object',
          properties: {
            name: {
              type: 'object',
              required: ['id', 'name'],
              properties: {
                id: { type: 'integer', format: 'int64' },
                name: { type: 'string' },
                tag: { type: 'string' },
              },
              'x-readme-ref-name': 'Pet',
            },
            name2: {
              type: 'object',
              required: ['id', 'name'],
              properties: {
                id: { type: 'integer', format: 'int64' },
                name: { type: 'string' },
                tag: { type: 'string' },
              },
              'x-readme-ref-name': 'Pet',
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should not apply nested object defaults across sibling request body refs with matching property names', async () => {
        const oas = createOasForOperation(
          {
            requestBody: {
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/TestRequest',
                  },
                },
              },
            },
            responses: {
              '200': {
                description: 'OK',
              },
            },
          },
          {
            schemas: {
              TestRequest: {
                type: 'object',
                properties: {
                  field_a: {
                    allOf: [
                      {
                        $ref: '#/components/schemas/SubSchemaA',
                      },
                      {
                        type: 'object',
                        default: {
                          activate_after: 1209,
                        },
                      },
                    ],
                  },
                  field_b: {
                    $ref: '#/components/schemas/SubSchemaB',
                  },
                  field_c: {
                    $ref: '#/components/schemas/SubSchemaC',
                  },
                },
              },
              SubSchemaA: {
                type: 'object',
                properties: {
                  activate_after: {
                    type: 'integer',
                    description: 'activate_after inside SubSchemaA',
                  },
                },
              },
              SubSchemaB: {
                type: 'object',
                properties: {
                  activate_after: {
                    type: 'integer',
                    description: 'activate_after inside SubSchemaB',
                  },
                },
              },
              SubSchemaC: {
                type: 'object',
                properties: {
                  timeout: {
                    type: 'integer',
                    description: 'field_c.timeout',
                  },
                },
              },
            },
          },
        );

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();
        const bodySchema = schemas?.find(s => s.type === 'body')?.schema;
        const requestSchema = bodySchema?.components?.schemas?.TestRequest as SchemaObject;
        const subSchemaB = bodySchema?.components?.schemas?.SubSchemaB as SchemaObject;
        const subSchemaC = bodySchema?.components?.schemas?.SubSchemaC as SchemaObject;
        const fieldA = requestSchema.properties?.field_a as SchemaObject;

        expect((fieldA.properties?.activate_after as SchemaObject).default).toBe(1209);
        expect(subSchemaB.properties?.activate_after).not.toHaveProperty('default');
        expect(subSchemaC.properties?.timeout).not.toHaveProperty('default');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('polymorphism', () => {
      it('should pass through deprecated on a (merged) allOf schema', async () => {
        const oas = createOasForOperation({
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  allOf: [
                    {
                      type: 'object',
                      properties: {
                        uri: {
                          type: 'string',
                          format: 'uri',
                        },
                      },
                    },
                    {
                      type: 'object',
                      properties: {
                        messages: {
                          type: 'array',
                          items: {
                            type: 'string',
                          },
                          deprecated: true,
                        },
                      },
                    },
                  ],
                },
              },
            },
          },
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas).toMatchSnapshot();
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should be able to merge enums within an allOf schema', async () => {
        const oas = createOasForOperation({
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    events: {
                      type: 'array',
                      minItems: 1,
                      uniqueItems: true,
                      items: {
                        allOf: [
                          {
                            type: 'string',
                            enum: ['one', 'two', 'three'],
                          },
                          {
                            type: 'string',
                            enum: ['four', 'five', 'six'],
                          },
                        ],
                      },
                    },
                  },
                },
              },
            },
          },
        });

        const schemas = oas.operation('/', 'get').getParametersAsJSONSchema();

        expect(schemas).toMatchSnapshot();
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should intersect enums when a child allOf narrows a parent enum', () => {
        const oas = Oas.init({
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/': {
              post: {
                requestBody: {
                  content: {
                    'application/json': {
                      schema: { $ref: '#/components/schemas/PetSelector' },
                    },
                  },
                },
                responses: { 200: { description: 'OK' } },
              },
            },
          },
          components: {
            schemas: {
              Pet: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['cat', 'dog', 'bird', 'fish'] },
                },
                required: ['type'],
              },
              PetSelector: {
                anyOf: [{ $ref: '#/components/schemas/Foo' }, { $ref: '#/components/schemas/Bar' }],
                discriminator: { propertyName: 'type' },
              },
              Foo: {
                allOf: [
                  { $ref: '#/components/schemas/Pet' },
                  { type: 'object', properties: { type: { type: 'string', enum: ['cat'] }, name: { type: 'string' } } },
                ],
              },
              Bar: {
                allOf: [
                  { $ref: '#/components/schemas/Pet' },
                  {
                    type: 'object',
                    properties: { type: { type: 'string', enum: ['dog'] }, breed: { type: 'string' } },
                  },
                ],
              },
            },
          },
        });

        const schemas = oas.operation('/', 'post').getParametersAsJSONSchema();
        const bodySchema = schemas?.find(s => s.type === 'body');
        const foo = bodySchema?.schema?.components?.schemas?.Foo;
        const bar = bodySchema?.schema?.components?.schemas?.Bar;

        expect((foo?.properties?.type as SchemaObject)?.enum).toStrictEqual(['cat']);
        expect((bar?.properties?.type as SchemaObject)?.enum).toStrictEqual(['dog']);
      });

      it('should inherit the full parent enum when a child allOf does not redefine it', () => {
        const oas = Oas.init({
          openapi: '3.0.3',
          info: { title: 'Test', version: '1.0.0' },
          paths: {
            '/': {
              post: {
                requestBody: {
                  content: {
                    'application/json': {
                      schema: { $ref: '#/components/schemas/Bar' },
                    },
                  },
                },
                responses: { 200: { description: 'OK' } },
              },
            },
          },
          components: {
            schemas: {
              Foo: {
                type: 'object',
                properties: {
                  status: { type: 'string', enum: ['active', 'inactive', 'pending'] },
                },
              },
              Bar: {
                allOf: [
                  { $ref: '#/components/schemas/Foo' },
                  { type: 'object', properties: { extra: { type: 'string' } } },
                ],
              },
            },
          },
        });

        const schemas = oas.operation('/', 'post').getParametersAsJSONSchema();
        const bodySchema = schemas?.find(s => s.type === 'body');
        const bar = bodySchema?.schema?.components?.schemas?.Bar;

        expect((bar?.properties?.status as SchemaObject)?.enum).toStrictEqual(['active', 'inactive', 'pending']);
        expect(bar?.properties?.extra).toBeDefined();
      });

      it('should not transform an `allOf` into an object', async () => {
        const oas = Oas.init(cx3174);
        const operation = oas.operation('/second-endpoint/{hm}', 'post');
        const schemas = operation.getParametersAsJSONSchema();

        const bodySchema = schemas?.find(s => s.type === 'body');
        const firstEndpoint = (bodySchema?.schema as any)?.paths?.['/first-endpoint/{test}']?.post?.requestBody
          ?.content?.['application/json']?.schema;

        // This `allOf` should be an array, not an object.
        expect(firstEndpoint?.properties?.test?.allOf).toStrictEqual([
          {
            properties: {
              testik: {
                type: 'string',
              },
            },
          },
        ]);

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should resolve a deep self-referencing `$ref` through `allOf`', async () => {
        const oas = Oas.init(structuredClone(cx3218));
        const operation = oas.operation('/endpoint', 'post');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas).not.toBeNull();

        const bodySchema = schemas?.find(s => s.type === 'body');

        expect(bodySchema?.schema).toStrictEqual({
          $ref: '#/components/schemas/Payload',
          $schema: 'http://json-schema.org/draft-04/schema#',
          components: {
            schemas: {
              Payload: {
                type: 'object',
                'x-readme-ref-name': 'Payload',
                properties: {
                  id: { type: 'string' },
                  version: { type: 'string' },
                  rate: {
                    description: 'Conversion rate',
                    type: 'number',
                    format: 'double',
                    minimum: 0,
                    maximum: 10000000000,
                  },
                  nested: {
                    type: 'object',
                    properties: {
                      tid: { type: 'integer' },
                      currency: { type: 'string' },
                      amount: { type: 'integer' },
                      rate: {
                        description: 'Conversion rate',
                        type: 'number',
                        format: 'double',
                        minimum: 0,
                        maximum: 10000000000,
                      },
                      status: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should resolve a deep self-referencing `$ref` inside `items` through `allOf`', async () => {
        const oas = Oas.init(structuredClone(deepSelfRefInItems));
        const operation = oas.operation('/endpoint', 'post');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas).not.toBeNull();

        const bodySchema = schemas?.find(s => s.type === 'body');
        const expectedAllOf: unknown[] = [];
        expectedAllOf[1] = {
          properties: {
            rate: { type: 'number', format: 'double' },
          },
        };

        expect(bodySchema?.schema).toStrictEqual({
          $ref: '#/components/schemas/Payload',
          $schema: 'http://json-schema.org/draft-04/schema#',
          components: {
            schemas: {
              Payload: {
                type: 'object',
                'x-readme-ref-name': 'Payload',
                properties: {
                  id: { type: 'string' },
                  rate: { type: 'number', format: 'double' },
                  history: {
                    type: 'array',
                    items: { $ref: '#/components/schemas/Payload/allOf/1/properties/rate' },
                  },
                },
                allOf: expectedAllOf,
              },
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should not duplicate oneOf items when a variant contains a deep self-ref through allOf', async () => {
        const oas = Oas.init(structuredClone(cx3280));
        const operation = oas.operation('/endpoint', 'post');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas).not.toBeNull();

        const bodySchema = schemas?.find(s => s.type === 'body');
        const payload = bodySchema?.schema?.components?.schemas?.Payload as Record<string, unknown>;
        const event = (payload?.properties as Record<string, unknown>)?.event as Record<string, unknown>;

        expect(event?.oneOf).toHaveLength(5);
        expect(payload).not.toHaveProperty('allOf');

        const typeD = (event?.oneOf as Record<string, unknown>[])?.[3];
        const typeE = (event?.oneOf as Record<string, unknown>[])?.[4];
        const typeDMetadata = (typeD?.properties as Record<string, unknown>)?.metadata as Record<string, unknown>;
        const typeEMetadata = (typeE?.properties as Record<string, unknown>)?.metadata as Record<string, unknown>;

        expect(typeEMetadata).not.toHaveProperty('$ref');
        expect(typeEMetadata).toStrictEqual(typeDMetadata);

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      describe('`$ref` siblings inside `allOf` properties', () => {
        const oas = Oas.init(structuredClone(cx3276));
        const operation = oas.operation('/endpoint', 'post');
        const schemas = operation.getParametersAsJSONSchema();

        const bodySchema = schemas?.find(s => s.type === 'body');
        const error = bodySchema?.schema?.components?.schemas?.Error as Record<string, unknown>;
        const props = error?.properties as Record<string, Record<string, unknown>>;

        it('resolves a bare `$ref` to the referenced schema', () => {
          expect(props.bareRef?.description).toBe('A pet entity');
          expect(props.bareRef).toHaveProperty('properties.id');
        });

        it('preserves a `description` sibling', () => {
          expect(props.withDescription?.description).toBe('A custom description');
          expect(props.withDescription).toHaveProperty('properties.id');
        });

        it('preserves a `summary` sibling', () => {
          expect(props.withSummary?.summary).toBe('Pet summary');
        });

        it('preserves a `title` sibling', () => {
          expect(props.withTitle?.title).toBe('Pet Title');
        });

        it('preserves `x-` extension siblings', () => {
          expect(props.withExtensions?.['x-foo']).toBe('bar');
          expect(props.withExtensions?.['x-custom-flag']).toBe(true);
        });

        it('preserves all metadata siblings together', () => {
          expect(props.withAllMetadata).toMatchObject({
            description: 'All metadata',
            summary: 'All summary',
            title: 'All title',
            'x-tag': 'yes',
          });
        });

        it('lets a sibling `description` override the resolved schema description', () => {
          expect(props.overrideDescription?.description).toBe('Sibling wins');
        });

        it('drops a sibling `properties`', () => {
          expect(props.stripProperties).toHaveProperty('properties.id');
          expect(props.stripProperties?.properties).not.toHaveProperty('deepRef');
        });

        it('drops a sibling `items`', () => {
          expect(props.stripItems).not.toHaveProperty('items');
          expect(props.stripItems).toHaveProperty('properties.id');
        });

        it('drops sibling validation keywords (`type`, `enum`, `required`, `pattern`)', () => {
          expect(props.stripValidation?.type).toBe('object');
          expect(props.stripValidation?.required).toStrictEqual(['id', 'name']);
          expect(props.stripValidation).not.toHaveProperty('enum');
          expect(props.stripValidation).not.toHaveProperty('pattern');
        });

        it('keeps metadata while dropping validation siblings on the same property', () => {
          const mixed = props.mixedKeepsMetadataDropsValidation;

          expect(mixed).toMatchObject({ description: 'Mixed kept', 'x-keep': 'yes', type: 'object' });
          expect(mixed).not.toHaveProperty('enum');
          expect(mixed).toHaveProperty('properties.id');
          expect(mixed?.properties).not.toHaveProperty('fakeField');
        });

        it('produces a valid JSON Schema for the entire document', async () => {
          await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
        });
      });

      it('should deep-merge `allOf` when nested properties at the same path both use `$ref`', async () => {
        const oas = Oas.init(structuredClone(cx3213));
        const operation = oas.operation('/endpoint', 'patch');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas).not.toBeNull();

        const bodySchema = schemas?.find(s => s.type === 'body');
        const updateRequest = bodySchema?.schema?.components?.schemas?.UpdateRequest as Record<string, unknown>;
        const settings = (updateRequest?.properties as Record<string, unknown>)?.settings as Record<string, unknown>;
        const notificationsSchema = (settings?.properties as Record<string, unknown>)?.notifications as
          | Record<string, unknown>
          | undefined;

        expect(notificationsSchema).toBeDefined();
        expect(notificationsSchema?.properties).toHaveProperty('channel');
        expect(notificationsSchema?.properties).toHaveProperty('muted');

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should deep-merge `allOf` when nested properties resolve via a chain of `$ref` schemas', async () => {
        const oas = Oas.init(structuredClone(cx3312));
        const operation = oas.operation('/endpoint', 'patch');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas).not.toBeNull();

        const bodySchema = schemas?.find(s => s.type === 'body');
        const updateRequest = bodySchema?.schema?.components?.schemas?.UpdateRequest as Record<string, unknown>;
        const settings = (updateRequest?.properties as Record<string, unknown>)?.settings as Record<string, unknown>;
        const notificationsSchema = (settings?.properties as Record<string, unknown>)?.notifications as
          | Record<string, unknown>
          | undefined;

        expect(notificationsSchema).toBeDefined();
        expect(notificationsSchema?.properties).toHaveProperty('channel');
        expect(notificationsSchema?.properties).toHaveProperty('muted');

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should deep-merge `allOf` when one branch has a 5-level `$ref` chain and the other is fully inline', async () => {
        const oas = Oas.init(structuredClone(cx3312));
        const operation = oas.operation('/deep-chain', 'patch');
        const schemas = operation.getParametersAsJSONSchema();

        expect(schemas).not.toBeNull();

        const bodySchema = schemas?.find(s => s.type === 'body');
        const deepChainRequest = bodySchema?.schema?.components?.schemas?.DeepChainRequest as Record<string, unknown>;
        const props: any = deepChainRequest?.properties as Record<string, Record<string, unknown>>;
        const leaf = props?.l1?.properties?.l2?.properties?.l3?.properties?.l4?.properties?.l5 as
          | Record<string, unknown>
          | undefined;

        expect(leaf).toBeDefined();
        expect(leaf?.properties).toHaveProperty('fromA');
        expect(leaf?.properties).toHaveProperty('fromB');

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it(
        'should resolve a 100-level `$ref` chain in `allOf` merge within a tight time budget',
        { timeout: 1000 },
        async () => {
          const DEPTH = 100;
          const componentSchemas: Record<string, unknown> = {};
          for (let i = 0; i < DEPTH; i += 1) {
            const next = i === DEPTH - 1 ? null : `B_${i + 1}`;
            componentSchemas[`B_${i}`] = {
              type: 'object',
              properties: next ? { lvl: { $ref: `#/components/schemas/${next}` } } : { fromB: { type: 'string' } },
            };
          }

          let inlineLeaf: Record<string, unknown> = {
            type: 'object',
            properties: { fromA: { type: 'string' } },
          };
          for (let i = 0; i < DEPTH - 1; i += 1) {
            inlineLeaf = { type: 'object', properties: { lvl: inlineLeaf } };
          }

          componentSchemas.Root = {
            allOf: [inlineLeaf, { $ref: '#/components/schemas/B_0' }],
          };

          const spec = {
            openapi: '3.0.0',
            info: { title: 'Deep chain bench', version: '1.0.0' },
            paths: {
              '/endpoint': {
                patch: {
                  requestBody: {
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Root' } } },
                  },
                  responses: { '200': { description: 'OK' } },
                },
              },
            },
            components: { schemas: componentSchemas },
          };

          const oas = Oas.init(spec);
          const operation = oas.operation('/endpoint', 'patch');
          const schemas = operation.getParametersAsJSONSchema();

          expect(schemas).not.toBeNull();

          let cursor = (schemas?.find(s => s.type === 'body')?.schema?.components?.schemas?.Root ?? {}) as Record<
            string,
            unknown
          >;
          for (let i = 0; i < DEPTH - 1; i += 1) {
            cursor = (cursor.properties as Record<string, Record<string, unknown>> | undefined)?.lvl ?? {};
          }

          expect(cursor.properties).toHaveProperty('fromA');
          expect(cursor.properties).toHaveProperty('fromB');

          await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
        },
      );
    });
  });

  describe('options', () => {
    describe('globalDefaults', () => {
      it('should use user defined `globalDefaults` for requestBody', async () => {
        const operation = petstore.operation('/pet', 'post');

        const jwtDefaults = {
          category: {
            id: 4,
            name: 'Testing',
          },
        };

        // The original `Category` schema doesn't have any defaults.
        expect(operation.api.components?.schemas?.Category).toHaveProperty('properties', {
          id: { type: 'integer', format: 'int64' },
          name: { type: 'string' },
        });

        const schemas = operation.getParametersAsJSONSchema({ globalDefaults: jwtDefaults });

        expect(schemas?.[0].schema.components?.schemas?.Category).toStrictEqual({
          type: 'object',
          properties: {
            id: {
              type: 'integer',
              format: 'int64',
              default: 4,
            },
            name: {
              type: 'string',
              default: 'Testing',
            },
          },
          'x-readme-ref-name': 'Category',
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should use user defined `globalDefaults` for parameters', async () => {
        const operation = petstore.operation('/pet/{petId}', 'get');
        const jwtDefaults = {
          petId: 1,
        };

        const schemas = operation.getParametersAsJSONSchema({ globalDefaults: jwtDefaults });

        expect(schemas?.[0].schema.properties?.petId).toHaveProperty('default', jwtDefaults.petId);
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('mergeIntoBodyAndMetadata', () => {
      it('should merge params categorized as metadata into a single block', async () => {
        const operation = petstore.operation('/pet/{petId}', 'delete');
        const schemas = operation.getParametersAsJSONSchema({
          mergeIntoBodyAndMetadata: true,
        });

        expect(schemas).toMatchSnapshot();
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should not create an empty `allOf` for metadata if there is no metadata', async () => {
        const operation = petstore.operation('/user', 'post');
        const schemas = operation.getParametersAsJSONSchema({
          mergeIntoBodyAndMetadata: true,
        });

        expect(schemas?.map(js => js.type)).toStrictEqual(['body']);
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('hideReadOnlyProperties', () => {
      it('should not remove readOnly properties from the source parameter schema', () => {
        const oas = Oas.init({
          openapi: '3.0.0',
          info: { title: 'readOnly parameter', version: '1.0.0' },
          paths: {
            '/widgets': {
              get: {
                parameters: [
                  {
                    name: 'filter',
                    in: 'query',
                    schema: {
                      type: 'object',
                      properties: {
                        id: { type: 'string', readOnly: true },
                        name: { type: 'string' },
                      },
                    },
                  },
                ],
              },
            },
          },
        });
        const operation = oas.operation('/widgets', 'get');

        operation.getParametersAsJSONSchema({ hideReadOnlyProperties: true });

        const parameter = operation.getParameters().find(param => param.name === 'filter');

        expect(parameter?.schema).toMatchObject({
          properties: {
            id: { type: 'string', readOnly: true },
            name: { type: 'string' },
          },
        });
      });

      it('should hide readOnly properties from the generated schema', () => {
        const operation = readOnlyWriteOnly.operation('/readOnly', 'post');

        const schemas = operation.getParametersAsJSONSchema({ hideReadOnlyProperties: true });

        expect(schemas?.[0].schema).toStrictEqual({
          $schema: 'https://json-schema.org/draft/2020-12/schema#',
          $ref: '#/components/schemas/readOnly',
          components: {
            schemas: {
              readOnly: {
                // This is an empty object now because all of its `readOnly` properties are hidden.
              },
            },
          },
        });
      });

      it('should still surface regular properties if there are readOnly properties present', async () => {
        const operation = readOnlyWriteOnly.operation('/readOnly', 'put');

        const schemas = operation.getParametersAsJSONSchema({ hideReadOnlyProperties: true });

        expect(schemas).toStrictEqual([
          {
            type: 'body',
            label: 'Body Params',
            schema: {
              $schema: 'https://json-schema.org/draft/2020-12/schema#',
              $ref: '#/components/schemas/readOnly-partially',
              components: {
                schemas: {
                  'readOnly-partially': {
                    type: 'object',
                    properties: { id: { type: 'string' } },
                    'x-readme-ref-name': 'readOnly-partially',
                  },
                },
              },
            },
          },
        ]);
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should not delete schemas that are without any `type` or otherwise already empty', async () => {
        const oas = Oas.init(structuredClone(schemaTypesSpec));
        const operation = oas.operation('/anything/quirks', 'post');

        const schemas = operation.getParametersAsJSONSchema({
          hideReadOnlyProperties: true,
        });

        expect(schemas?.[0].schema.properties).toHaveProperty('missing type (on completely empty schema)');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should hide a property whose bare `$ref` resolves to a schema marked `readOnly: true`', async () => {
        const oas = Oas.init(structuredClone(cx3359));
        const operation = oas.operation('/readonly-via-ref', 'post');

        const schemas = operation.getParametersAsJSONSchema({ hideReadOnlyProperties: true });
        const bodySchema = (schemas?.[0].schema as any).components.schemas.ReadOnlyViaRefBody;

        expect(bodySchema.properties).not.toHaveProperty('direction');
        expect(bodySchema.properties).toHaveProperty('amount');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should keep hiding inline `readOnly` properties (control case for the bare-$ref fix)', async () => {
        const oas = Oas.init(structuredClone(cx3359));
        const operation = oas.operation('/readonly-inline', 'post');

        const schemas = operation.getParametersAsJSONSchema({ hideReadOnlyProperties: true });
        const bodySchema = schemas?.[0].schema as any;

        expect(bodySchema.properties).not.toHaveProperty('direction');
        expect(bodySchema.properties).toHaveProperty('amount');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should hide a property whose `$ref` chain ultimately resolves to a `readOnly` schema', async () => {
        const oas = Oas.init(structuredClone(cx3359));
        const operation = oas.operation('/readonly-via-chained-ref', 'post');

        const schemas = operation.getParametersAsJSONSchema({ hideReadOnlyProperties: true });
        const bodySchema = (schemas?.[0].schema as any).components.schemas.ReadOnlyChainedBody;

        expect(bodySchema.properties).not.toHaveProperty('deep');
        expect(bodySchema.properties).toHaveProperty('amount');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should hide a `readOnly` property declared alongside `allOf` siblings on the same schema', async () => {
        const oas = Oas.init(structuredClone(cx3256));
        const operation = oas.operation('/readonly-mixed-with-allof', 'post');

        const schemas = operation.getParametersAsJSONSchema({ hideReadOnlyProperties: true });
        const bodySchema = (schemas?.[0].schema as any).components.schemas.ReadOnlyMixedWithAllOfBody;

        expect(bodySchema.properties).not.toHaveProperty('serverGeneratedId');
        expect(bodySchema.properties).toHaveProperty('name');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should keep hiding inherited `readOnly` properties from a flat base via `allOf`', async () => {
        const oas = Oas.init(structuredClone(cx3256));
        const operation = oas.operation('/readonly-inherited-via-allof', 'post');

        const schemas = operation.getParametersAsJSONSchema({ hideReadOnlyProperties: true });
        const bodySchema = (schemas?.[0].schema as any).components.schemas.ReadOnlyInheritedBody;

        expect(bodySchema.properties).not.toHaveProperty('serverGeneratedId');
        expect(bodySchema.properties).toHaveProperty('name');
        expect(bodySchema.properties).toHaveProperty('extraField');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('CX-3769: `description` alongside an `allOf` `$ref`', () => {
      it("should keep the schema's own sibling `description` over a single `$ref` branch's", async () => {
        const oas = Oas.init(structuredClone(cx3769));
        const schemas = oas.operation('/single-ref', 'post').getParametersAsJSONSchema();
        const pet = (schemas?.find(s => s.type === 'body')?.schema as any).components.schemas.Pet;

        expect(pet.description).toBe('A pet');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should keep the sibling `description` over descriptions from multiple `allOf` branches', async () => {
        const oas = Oas.init(structuredClone(cx3769));
        const schemas = oas.operation('/multi-branch', 'post').getParametersAsJSONSchema();
        const combo = (schemas?.find(s => s.type === 'body')?.schema as any).components.schemas.Combo;

        expect(combo.description).toBe('A combo');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('hideWriteOnlyProperties', () => {
      it('should hide writeOnly properties from the generated schema', () => {
        const operation = readOnlyWriteOnly.operation('/writeOnly', 'post');

        const schemas = operation.getParametersAsJSONSchema({ hideWriteOnlyProperties: true });

        expect(schemas?.[0].schema).toStrictEqual({
          $schema: 'https://json-schema.org/draft/2020-12/schema#',
          $ref: '#/components/schemas/writeOnly',
          components: {
            schemas: {
              writeOnly: {
                // This is an empty object now because all of its `readOnly` properties are hidden.
              },
            },
          },
        });
      });

      it('should still surface regular properties if there are writeOnly properties present', async () => {
        const operation = readOnlyWriteOnly.operation('/writeOnly', 'put');

        const schemas = operation.getParametersAsJSONSchema({ hideWriteOnlyProperties: true });

        expect(schemas).toStrictEqual([
          {
            type: 'body',
            label: 'Body Params',
            schema: {
              $schema: 'https://json-schema.org/draft/2020-12/schema#',
              $ref: '#/components/schemas/writeOnly-partially',
              components: {
                schemas: {
                  'writeOnly-partially': {
                    type: 'object',
                    properties: { id: { type: 'string' } },
                    'x-readme-ref-name': 'writeOnly-partially',
                  },
                },
              },
            },
          },
        ]);
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should hide a property whose bare `$ref` resolves to a schema marked `writeOnly: true`', async () => {
        const oas = Oas.init(structuredClone(cx3359));
        const operation = oas.operation('/writeonly-via-ref', 'post');

        const schemas = operation.getParametersAsJSONSchema({ hideWriteOnlyProperties: true });
        const bodySchema = (schemas?.[0].schema as any).components.schemas.WriteOnlyViaRefBody;

        expect(bodySchema.properties).not.toHaveProperty('password');
        expect(bodySchema.properties).toHaveProperty('username');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should hide a `writeOnly` property declared alongside `allOf` siblings on the same schema', async () => {
        const oas = Oas.init(structuredClone(cx3256));
        const operation = oas.operation('/writeonly-mixed-with-allof', 'post');

        const schemas = operation.getParametersAsJSONSchema({ hideWriteOnlyProperties: true });
        const bodySchema = (schemas?.[0].schema as any).components.schemas.WriteOnlyMixedWithAllOfBody;

        expect(bodySchema.properties).not.toHaveProperty('password');
        expect(bodySchema.properties).toHaveProperty('name');
        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });

    describe('embedded discriminator with allOf', () => {
      it('should not create nested oneOf structures when processing embedded discriminators', async () => {
        const operation = embeddedDiscriminator.operation('/embedded-discriminator', 'patch');

        const schemas = operation.getParametersAsJSONSchema();
        const bodySchema = schemas?.find(s => s.type === 'body');

        expect(bodySchema).toBeDefined();

        const schema = bodySchema?.schema as SchemaObject;

        expect(schema.oneOf).toBeDefined();
        expect(Array.isArray(schema.oneOf)).toBe(true);
        expect(schema.oneOf).toHaveLength(2);

        expect(schema).toStrictEqual({
          $schema: 'https://json-schema.org/draft/2020-12/schema#',
          oneOf: [{ $ref: '#/components/schemas/Cat' }, { $ref: '#/components/schemas/Dog' }],
          components: {
            schemas: {
              Cat: {
                type: 'object',
                required: ['pet_type'],
                discriminator: {
                  propertyName: 'pet_type',
                },
                properties: {
                  pet_type: {
                    type: 'string',
                    description: 'The type of pet',
                  },
                  hunts: {
                    type: 'boolean',
                    description: 'Whether the cat hunts',
                  },
                  age: {
                    type: 'integer',
                    description: 'Age of the cat in years',
                    minimum: 0,
                  },
                  meow: {
                    type: 'string',
                    description: "The cat's meow sound",
                    default: 'Meow',
                  },
                },
                'x-readme-ref-name': 'Cat',
              },
              Dog: {
                type: 'object',
                required: ['pet_type'],
                discriminator: {
                  propertyName: 'pet_type',
                },
                properties: {
                  pet_type: {
                    type: 'string',
                    description: 'The type of pet',
                  },
                  bark: {
                    type: 'boolean',
                    description: 'Whether the dog barks',
                  },
                  breed: {
                    type: 'string',
                    enum: ['Dingo', 'Husky', 'Retriever', 'Shepherd'],
                    description: 'Breed of the dog',
                  },
                  woof: {
                    type: 'string',
                    description: "The dog's bark sound",
                    default: 'Woof',
                  },
                },
                'x-readme-ref-name': 'Dog',
              },
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should not create nested oneOf structures when processing embedded discriminators in webhooks', async () => {
        const operation = embeddedDiscriminator.operation('newPet', 'post', { isWebhook: true });

        const schemas = operation.getParametersAsJSONSchema();
        const bodySchema = schemas?.find(s => s.type === 'body');

        expect(bodySchema).toBeDefined();

        const schema = bodySchema?.schema as SchemaObject;

        expect(schema.oneOf).toBeDefined();
        expect(Array.isArray(schema.oneOf)).toBe(true);
        expect(schema.oneOf).toHaveLength(2);

        expect(schema).toStrictEqual({
          $schema: 'https://json-schema.org/draft/2020-12/schema#',
          oneOf: [{ $ref: '#/components/schemas/Cat' }, { $ref: '#/components/schemas/Dog' }],
          components: {
            schemas: {
              Cat: {
                type: 'object',
                required: ['pet_type'],
                discriminator: {
                  propertyName: 'pet_type',
                },
                properties: {
                  pet_type: {
                    type: 'string',
                    description: 'The type of pet',
                  },
                  hunts: {
                    type: 'boolean',
                    description: 'Whether the cat hunts',
                  },
                  age: {
                    type: 'integer',
                    description: 'Age of the cat in years',
                    minimum: 0,
                  },
                  meow: {
                    type: 'string',
                    description: "The cat's meow sound",
                    default: 'Meow',
                  },
                },
                'x-readme-ref-name': 'Cat',
              },
              Dog: {
                type: 'object',
                required: ['pet_type'],
                discriminator: {
                  propertyName: 'pet_type',
                },
                properties: {
                  pet_type: {
                    type: 'string',
                    description: 'The type of pet',
                  },
                  bark: {
                    type: 'boolean',
                    description: 'Whether the dog barks',
                  },
                  breed: {
                    type: 'string',
                    enum: ['Dingo', 'Husky', 'Retriever', 'Shepherd'],
                    description: 'Breed of the dog',
                  },
                  woof: {
                    type: 'string',
                    description: "The dog's bark sound",
                    default: 'Woof',
                  },
                },
                'x-readme-ref-name': 'Dog',
              },
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });

      it('should strip inherited oneOf and discriminator from children to prevent nested discriminator UIs', async () => {
        // When children extend a base with a discriminator via allOf, they inherit the base's
        // oneOf and discriminator. These should be stripped to prevent nested discriminator UIs.
        const oas = Oas.init(structuredClone(intentionalNestedDiscriminatorSpec));
        const operation = oas.operation('/intentional-nested-polymorphism', 'patch');

        const schemas = operation.getParametersAsJSONSchema();

        // Parent `oneOf` has a `discriminator`, children should NOT have nested `oneOf` or
        // `discriminator`.
        expect(schemas?.[0].schema).toStrictEqual({
          $schema: 'http://json-schema.org/draft-04/schema#',
          discriminator: {
            propertyName: 'kind',
          },
          oneOf: [{ $ref: '#/components/schemas/ChildA' }, { $ref: '#/components/schemas/ChildB' }],
          components: {
            schemas: {
              ChildA: {
                'x-readme-ref-name': 'ChildA',
                type: 'object',
                required: ['kind'],
                properties: {
                  kind: {
                    type: 'string',
                    description: 'Discriminator',
                  },
                  foo: {
                    type: 'string',
                  },
                },
              },
              ChildB: {
                'x-readme-ref-name': 'ChildB',
                type: 'object',
                required: ['kind'],
                properties: {
                  kind: {
                    type: 'string',
                    description: 'Discriminator',
                  },
                  bar: {
                    type: 'integer',
                  },
                },
              },
            },
          },
        });

        await expect(schemas?.map(s => s.schema)).toBeValidJSONSchemas();
      });
    });
  });

  describe('OpenAPI 3.2 `querystring`', () => {
    const formQuerystring: ParameterObject = {
      name: 'search',
      in: 'querystring',
      description: 'The entire query string, described as a single object.',
      content: {
        'application/x-www-form-urlencoded': {
          schema: {
            type: 'object',
            required: ['term'],
            properties: {
              term: { type: 'string' },
              limit: { type: 'integer' },
            },
          },
        },
      },
    };

    it('uses the `searchDocuments` content schema as the query object', async () => {
      const oas = Oas.init(structuredClone(openapi32FeaturesSpec));
      const schemas = oas.operation('/anything/documents/search', 'get').getParametersAsJSONSchema();
      const query = schemas?.find(schema => schema.type === 'query');

      expect(schemas?.map(schema => schema.type)).toStrictEqual(['query']);
      expect(query).toMatchObject({
        type: 'query',
        label: 'Query Params',
        schema: {
          $schema: 'https://json-schema.org/draft/2020-12/schema#',
          type: 'object',
          description: 'The entire query string, described as a single object.',
          properties: {
            term: { type: 'string' },
            limit: { type: 'integer' },
          },
        },
      });
      expect(Object.keys(query?.schema.properties ?? {})).toStrictEqual(['term', 'limit']);
      await expect(schemas?.map(schema => schema.schema)).toBeValidJSONSchemas();
    });

    it('keeps `required` on the query object', async () => {
      const oas = initQuerystringApi('3.2.0', { get: { parameters: [formQuerystring] } });
      const schemas = oas.operation('/search', 'get').getParametersAsJSONSchema();

      expect(schemas?.[0].schema.required).toStrictEqual(['term']);
      expect(Object.keys(schemas?.[0].schema.properties ?? {})).toStrictEqual(['term', 'limit']);
      await expect(schemas?.map(schema => schema.schema)).toBeValidJSONSchemas();
    });

    it('merges the query object into metadata with path, header, and cookie', async () => {
      const oas = initQuerystringApi('3.2.0', {
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        get: {
          parameters: [
            formQuerystring,
            { name: 'session', in: 'cookie', schema: { type: 'string' } },
            { name: 'X-Trace', in: 'header', schema: { type: 'string' } },
          ],
        },
      });

      const separate = oas.operation('/search', 'get').getParametersAsJSONSchema();

      expect(separate?.map(schema => schema.type)).toStrictEqual(['path', 'query', 'cookie', 'header']);

      const schemas = oas.operation('/search', 'get').getParametersAsJSONSchema({
        mergeIntoBodyAndMetadata: true,
      });

      expect(schemas?.map(schema => schema.type)).toStrictEqual(['metadata']);

      const entries = schemas?.[0].schema.allOf as { properties?: Record<string, unknown> }[];

      expect(entries).toHaveLength(4);
      expect(entries[0].properties).toHaveProperty('id');
      expect(Object.keys(entries[1].properties ?? {})).toStrictEqual(['term', 'limit']);
      expect(entries[2].properties).toHaveProperty('session');
      expect(entries[3].properties).toHaveProperty('X-Trace');
      await expect(schemas?.map(schema => schema.schema)).toBeValidJSONSchemas();
    });

    describe('closed `querystring` schemas in metadata', () => {
      const closedSearch = {
        type: 'object',
        required: ['term'],
        properties: { term: { type: 'string' }, limit: { type: 'integer' } },
        additionalProperties: false,
      };

      function searchApi(schema: Record<string, unknown>, others: ParameterObject[] = []) {
        return initQuerystringApi(
          '3.2.0',
          {
            get: {
              parameters: [
                { name: 'search', in: 'querystring', content: { 'application/x-www-form-urlencoded': { schema } } },
                ...others,
              ],
            },
          },
          { components: { schemas: { Search: closedSearch } } },
        );
      }

      const pathAndHeader: ParameterObject[] = [
        { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        { name: 'X-Rate.Limit', in: 'header', schema: { type: 'string' } },
      ];

      it.each([
        ['an inline schema', closedSearch],
        ['a `$ref` to a component', { $ref: '#/components/schemas/Search' }],
      ])('should accept path and header keys next to %s and still reject unknown keys', (_label, schema) => {
        const validate = metadataValidator(searchApi(schema, pathAndHeader));

        expect(validate({ id: '1', 'X-Rate.Limit': 'a', term: 'x', limit: 2 })).toBe(true);
        expect(validate({ term: 'x' })).toBe(false);
        expect(validate({ id: '1', term: 'x', bogus: true })).toBe(false);
        // `.` in the header name is matched literally.
        expect(validate({ id: '1', term: 'x', 'X-RateZLimit': 'a' })).toBe(false);
      });

      it('should keep closed `oneOf` branches distinct', () => {
        const oas = searchApi(
          {
            oneOf: [
              {
                type: 'object',
                required: ['term'],
                properties: { term: { type: 'string' } },
                additionalProperties: false,
              },
              { $ref: '#/components/schemas/Search' },
            ],
          },
          pathAndHeader,
        );
        const validate = metadataValidator(oas);

        // Only the second branch allows `limit`, so exactly one branch matches.
        expect(validate({ id: '1', term: 'x', limit: 2 })).toBe(true);
        expect(validate({ id: '1', term: 'x', limit: 2, bogus: true })).toBe(false);
      });

      it('should let other metadata keys through `propertyNames`, `unevaluatedProperties`, and `maxProperties`', () => {
        const oas = searchApi(
          {
            type: 'object',
            properties: { term: { type: 'string' }, limit: { type: 'integer' } },
            unevaluatedProperties: false,
            propertyNames: { enum: ['term', 'limit'] },
            maxProperties: 2,
          },
          pathAndHeader,
        );
        const validate = metadataValidator(oas);

        expect(validate({ id: '1', 'X-Rate.Limit': 'a', term: 'x', limit: 2 })).toBe(true);
        expect(validate({ id: '1', term: 'x', bogus: true })).toBe(false);
      });

      it('should resolve a `$ref` query object when it is the only metadata group', () => {
        const validate = metadataValidator(searchApi({ $ref: '#/components/schemas/Search' }));

        expect(validate({ term: 'x', limit: 2 })).toBe(true);
        expect(validate({ limit: 2 })).toBe(false);
        expect(validate({ term: 'x', bogus: true })).toBe(false);
      });

      it("should keep the query object's `patternProperties` off path and header keys", () => {
        const oas = searchApi({ type: 'object', patternProperties: { '^.*$': { type: 'string' } } }, [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
          { name: 'X-Rate.Limit', in: 'header', schema: { type: 'string' } },
        ]);
        const validate = metadataValidator(oas);

        expect(validate({ id: 5, term: 'x' })).toBe(true);
        expect(validate({ id: 5, term: 1 })).toBe(false);
      });

      it('should drop `dependentRequired` entries keyed by a path or header key', () => {
        const validate = metadataValidator(
          searchApi(
            { type: 'object', properties: { term: { type: 'string' } }, dependentRequired: { id: ['term'] } },
            pathAndHeader,
          ),
        );

        expect(validate({ id: '1' })).toBe(true);
      });

      it('should apply both a `$ref` and its sibling keywords', () => {
        const validate = metadataValidator(
          searchApi({ $ref: '#/components/schemas/Search', properties: { extra: { type: 'string' } } }, pathAndHeader),
        );

        // The component's `term` and `limit` still apply alongside the sibling `properties`.
        expect(validate({ id: '1', term: 'x', limit: 2 })).toBe(true);
        expect(validate({ id: '1', term: 'x', limit: 'two' })).toBe(false);
      });

      it('should leave the query schema as written when it is the only metadata group', async () => {
        const oas = searchApi({
          oneOf: [
            {
              type: 'object',
              required: ['term'],
              properties: { term: { type: 'string' } },
              additionalProperties: false,
            },
            {
              type: 'object',
              required: ['term'],
              properties: { term: { type: 'string' }, limit: { type: 'integer' } },
              additionalProperties: false,
            },
          ],
        });
        const separate = oas.operation('/search', 'get').getParametersAsJSONSchema();
        const merged = oas.operation('/search', 'get').getParametersAsJSONSchema({ mergeIntoBodyAndMetadata: true });

        expect((merged?.[0].schema.allOf as SchemaObject[])[0]).toStrictEqual(separate?.[0].schema);

        const validate = metadataValidator(oas);

        expect(validate({ term: 'x', limit: 2 })).toBe(true);
        expect(validate({ term: 'x', id: '1' })).toBe(false);
        await expect(merged?.map(group => group.schema)).toBeValidJSONSchemas();
      });
    });

    it('includes the components a merged `metadata` schema references', () => {
      const oas = initQuerystringApi(
        '3.1.0',
        {
          get: {
            parameters: [
              { name: 'limit', in: 'query', schema: { $ref: '#/components/schemas/Limit' } },
              { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
            ],
          },
        },
        { components: { schemas: { Limit: { type: 'integer' } } } },
      );

      const validate = metadataValidator(oas);

      expect(validate({ id: '1', limit: 2 })).toBe(true);
      expect(validate({ id: '1', limit: 'two' })).toBe(false);
    });

    it('lets an operation `querystring` replace the path item parameter of the same name', () => {
      const oas = initQuerystringApi('3.2.0', {
        parameters: [
          {
            name: 'q',
            in: 'querystring',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { fromPath: { type: 'string' } } },
              },
            },
          },
        ],
        get: { parameters: [{ ...formQuerystring, name: 'q' }] },
      });

      const schemas = oas.operation('/search', 'get').getParametersAsJSONSchema();

      expect(Object.keys(schemas?.[0].schema.properties ?? {})).toStrictEqual(['term', 'limit']);
    });

    it('ignores `querystring` on OpenAPI 3.0 and 3.1', () => {
      for (const version of ['3.0.3', '3.1.0']) {
        const oas = initQuerystringApi(version, {
          get: {
            parameters: [formQuerystring, { name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          },
        });

        const schemas = oas.operation('/search', 'get').getParametersAsJSONSchema();

        expect(schemas?.map(schema => schema.type)).toStrictEqual(['path']);
        expect(schemas?.[0].schema.properties).toStrictEqual({ id: { type: 'string' } });
      }
    });

    it('treats a `querystring` that is not form-urlencoded as one query parameter named after it', async () => {
      const oas = initQuerystringApi('3.2.0', {
        get: {
          parameters: [
            {
              ...formQuerystring,
              required: true,
              content: {
                'application/json': formQuerystring.content?.['application/x-www-form-urlencoded'] as MediaTypeObject,
              },
            },
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          ],
        },
      });

      const schemas = oas.operation('/search', 'get').getParametersAsJSONSchema();
      const query = schemas?.find(group => group.type === 'query');

      expect(schemas?.map(group => group.type)).toStrictEqual(['path', 'query']);
      expect(query?.schema.required).toStrictEqual(['search']);
      expect(query?.schema.properties?.search).toStrictEqual({
        type: 'object',
        required: ['term'],
        properties: { term: { type: 'string' }, limit: { type: 'integer' } },
        description: 'The entire query string, described as a single object.',
      });

      const merged = oas.operation('/search', 'get').getParametersAsJSONSchema({ mergeIntoBodyAndMetadata: true });
      const validate = metadataValidator(oas);

      expect(
        (merged?.[0].schema.allOf as SchemaObject[]).map(entry => Object.keys(entry.properties ?? {})),
      ).toStrictEqual([['id'], ['search']]);
      expect(validate({ id: '1', search: { term: 'x' } })).toBe(true);
      expect(validate({ id: '1' })).toBe(false);
      await expect(schemas?.map(group => group.schema)).toBeValidJSONSchemas();
    });

    it('returns no query group for a `querystring` without a content schema', () => {
      const oas = initQuerystringApi('3.2.0', {
        get: {
          parameters: [
            { ...formQuerystring, content: { 'application/x-www-form-urlencoded': {} } },
            { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          ],
        },
      });

      const schemas = oas.operation('/search', 'get').getParametersAsJSONSchema();

      expect(schemas?.map(schema => schema.type)).toStrictEqual(['path']);
    });
  });
});
