import type { OAS31Document, OpenAPIDocument } from '../../src/types.js';

import swagger from '@readme/oas-examples/2.0/json/petstore.json' with { type: 'json' };
import parametersCommon from '@readme/oas-examples/3.0/json/parameters-common.json' with { type: 'json' };
import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import uspto from '@readme/oas-examples/3.0/json/uspto.json' with { type: 'json' };
import trainTravel from '@readme/oas-examples/3.1/json/train-travel.json' with { type: 'json' };
import webhooks from '@readme/oas-examples/3.1/json/webhooks.json' with { type: 'json' };
import tagGrouping from '@readme/oas-examples/3.2/json/tag-grouping.json' with { type: 'json' };
import webhooks32 from '@readme/oas-examples/3.2/json/webhooks.json' with { type: 'json' };
import toBeAValidOpenAPIDefinition from 'jest-expect-openapi';
import { assert, describe, expect, it } from 'vitest';

import { OpenAPIReducer } from '../../src/reducer/index.js';
import { isOpenAPI31 } from '../../src/types.js';
import additionalOperations from '../__datasets__/additional-operations.json' with { type: 'json' };
import circularPathSchema from '../__datasets__/circular-path.json' with { type: 'json' };
import circular from '../__datasets__/circular.json' with { type: 'json' };
import complexNesting from '../__datasets__/complex-nesting.json' with { type: 'json' };
import pathItemsComponent from '../__datasets__/pathitems-component.json' with { type: 'json' };
import petstoreRefQuirks from '../__datasets__/petstore-ref-quirks.json' with { type: 'json' };
import tagFilterCommonParameters from '../__datasets__/pruner-tag-filter-common-parameters.json' with { type: 'json' };
import reduceQuirks from '../__datasets__/reduce-quirks.json' with { type: 'json' };
import refEndpointToEndpoint from '../__datasets__/ref-endpoint-to-endpoint.json' with { type: 'json' };
import refPathItemLocalOperations from '../__datasets__/ref-path-item-local-operations.json' with { type: 'json' };
import refPathItem from '../__datasets__/ref-path-item.json' with { type: 'json' };
import refPathWebhook from '../__datasets__/ref-path-webhook.json' with { type: 'json' };
import securityRootLevel from '../__datasets__/security-root-level.json' with { type: 'json' };
import tagQuirks from '../__datasets__/tag-quirks.json' with { type: 'json' };

// oxlint-disable-next-line vitest/require-hook
expect.extend({ toBeAValidOpenAPIDefinition });

const petstoreWithPathExtension = {
  ...petstore,
  paths: { ...petstore.paths, 'x-note': 'Internal use only' },
} as unknown as OpenAPIDocument;

function respondsWith(schema: Record<string, unknown>) {
  return { responses: { 200: { description: 'OK', content: { 'application/json': { schema } } } } };
}

/** An operation whose request body is a `$ref` to a component schema. */
function acceptsAndRespondsWith(body: string, schema: Record<string, unknown> = { type: 'object' }) {
  return {
    requestBody: { content: { 'application/json': { schema: { $ref: `#/components/schemas/${body}` } } } },
    ...respondsWith(schema),
  };
}

describe('OpenAPIReducer', () => {
  it('should not do anything if no reducers are supplied', () => {
    const reduced = OpenAPIReducer.init(petstore as OpenAPIDocument).reduce();

    expect(reduced).toStrictEqual(petstore);
  });

  it('should narrow whole path and webhook selections to individual operations', async () => {
    const reducedPath = OpenAPIReducer.init(petstore as OpenAPIDocument)
      .byPath('/store/order/{orderId}')
      .byOperation('/store/order/{orderId}', 'get')
      .reduce();

    const reducedWebhook = OpenAPIReducer.init(webhooks as OpenAPIDocument)
      .byWebhook('newPet')
      .byWebhook('newPet', 'post')
      .reduce();

    await expect(reducedPath).toBeAValidOpenAPIDefinition();
    await expect(reducedWebhook).toBeAValidOpenAPIDefinition();

    if (!isOpenAPI31(reducedWebhook)) {
      assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
    }

    expect(Object.keys(reducedPath.paths?.['/store/order/{orderId}'] || {})).toStrictEqual(['get']);
    expect(Object.keys(reducedWebhook.webhooks?.newPet || {})).toStrictEqual(['post']);
  });

  it('should reduce webhooks within an OpenAPI 3.2 definition', async () => {
    const reduced = OpenAPIReducer.init(webhooks32 as OpenAPIDocument)
      .byWebhook('newPet', 'post')
      .reduce();

    await expect(reduced).toBeAValidOpenAPIDefinition();
    expect(Object.keys((reduced as typeof webhooks32).webhooks?.newPet || {})).toStrictEqual(['post']);
  });

  it('should fail if given a Swagger 2.0 definition', () => {
    expect(() => {
      // @ts-expect-error -- Testing supplying a Swagger definition.
      OpenAPIReducer.init(swagger).reduce();
    }).toThrow('Sorry, only OpenAPI definitions are supported.');
  });

  describe('.byTag()', () => {
    it('should reduce by the supplied tags', async () => {
      const reduced = OpenAPIReducer.init(petstore as OpenAPIDocument)
        .byTag('Store')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.tags).toStrictEqual([{ name: 'store', description: 'Access to Petstore orders' }]);
      expect(reduced.paths).toStrictEqual({
        '/store/inventory': {
          get: expect.any(Object),
        },
        '/store/order': {
          post: expect.any(Object),
        },
        '/store/order/{orderId}': {
          get: expect.any(Object),
          delete: expect.any(Object),
        },
      });

      expect(reduced.components).toStrictEqual({
        schemas: {
          Order: expect.any(Object),
        },
        securitySchemes: {
          api_key: expect.any(Object),
        },
      });
    });

    it('should intersect tag and operation filters', async () => {
      const reduced = OpenAPIReducer.init(petstore as OpenAPIDocument)
        .byTag('Store')
        .byOperation('/store/order', 'post')
        .byOperation('/pet', 'post')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths).toStrictEqual({
        '/store/order': {
          post: expect.any(Object),
        },
      });
    });

    it('should remove common metadata when tag filtering removes every operation in a container', async () => {
      const reduced = OpenAPIReducer.init(tagFilterCommonParameters as OpenAPIDocument)
        .byTag('internal')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths).toStrictEqual({
        '/kept': {
          get: expect.any(Object),
        },
      });
      expect(reduced).not.toHaveProperty('webhooks');
      expect(reduced).not.toHaveProperty('components');
    });

    it('should reduce by tags even with properties called `$ref` (that are not `$ref` pointers)', async () => {
      const reduced = OpenAPIReducer.init(petstoreRefQuirks as OpenAPIDocument)
        .byTag('store')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.tags).toStrictEqual([{ name: 'store', description: 'Access to Petstore orders' }]);
      expect(reduced.paths).toStrictEqual({
        '/store/inventory': {
          get: expect.any(Object),
        },
        '/store/order': {
          post: expect.any(Object),
        },
        '/store/order/{orderId}': {
          get: expect.any(Object),
          delete: expect.any(Object),
        },
      });

      expect(reduced.components).toStrictEqual({
        schemas: {
          Order: {
            type: 'object',
            properties: expect.objectContaining({
              $ref: {
                type: 'string',
                description: 'A property called $ref to see what happens',
              },
            }),
            xml: {
              name: 'Order',
            },
          },
        },
        securitySchemes: {
          api_key: expect.any(Object),
        },
      });
    });

    it('should support reducing by tags that are only stored at the operation level', async () => {
      const reduced = OpenAPIReducer.init(tagQuirks as OpenAPIDocument)
        .byTag('commerce')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.tags).toStrictEqual([{ name: 'store', description: 'Access to Petstore orders' }]);
      expect(reduced.paths).toStrictEqual({
        '/store/inventory': {
          get: expect.any(Object),
        },
      });
    });

    describe('error handling', () => {
      it('should throw when only extensions remain under paths', () => {
        expect(() => {
          OpenAPIReducer.init(petstoreWithPathExtension).byTag('unknownTag').reduce();
        }).toThrow('All paths in the API definition were removed. Did you supply the right path name to reduce by?');
      });
    });
  });

  describe('.byOperation()', () => {
    it('should reduce by the supplied operation', async () => {
      const reduced = OpenAPIReducer.init(petstoreWithPathExtension)
        .byOperation('/store/order/{orderId}', 'Get')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.tags).toStrictEqual([{ name: 'store', description: 'Access to Petstore orders' }]);
      expect(reduced.paths).toStrictEqual({
        'x-note': 'Internal use only',
        '/store/order/{orderId}': {
          get: expect.any(Object),
        },
      });

      expect(reduced.components).toStrictEqual({
        schemas: {
          Order: expect.any(Object),
        },
      });
    });

    it('should preserve extensions directly under components when removing unused schemas', () => {
      const reduced = OpenAPIReducer.init({
        ...petstore,
        components: {
          ...petstore.components,
          'x-note': 'Internal use only',
          'x-owner': { team: 'Orders' },
          'x-regions': ['us', 'eu'],
        },
      } as OpenAPIDocument)
        .byOperation('/store/order/{orderId}', 'get')
        .reduce();

      expect(reduced.components).toStrictEqual({
        schemas: { Order: expect.any(Object) },
        'x-note': 'Internal use only',
        'x-owner': { team: 'Orders' },
        'x-regions': ['us', 'eu'],
      });
    });

    it('should retain path-level parameters that a selected operation `$ref`s', async () => {
      const reduced = OpenAPIReducer.init(refPathItem as OpenAPIDocument)
        .byOperation('/stores', 'get')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths?.['/stores']).toHaveProperty('get');
      expect(reduced.paths?.['/pets']).toStrictEqual({
        parameters: [
          {
            name: 'tenant',
            in: 'header',
            schema: {
              type: 'string',
            },
          },
        ],
      });
      expect(reduced.paths?.['/pets']).not.toHaveProperty('get');
      expect(reduced.paths?.['/pets']).not.toHaveProperty('post');
    });

    it('should retain sibling container component `$ref`s when a path-level field is referenced', async () => {
      const tenant = { name: 'tenant', in: 'header', schema: { type: 'string' } };
      const region = { name: 'region', in: 'header', schema: { type: 'string' } };
      const unused = { name: 'unused', in: 'header', schema: { type: 'string' } };
      const spec = {
        openapi: '3.0.3',
        info: { title: 'Sibling container refs', version: '1.0.0' },
        paths: {
          '/pets': {
            parameters: [{ $ref: '#/components/parameters/tenant' }, { $ref: '#/components/parameters/region' }],
            get: { responses: { 200: { description: 'OK' } } },
          },
          '/stores': {
            get: {
              parameters: [{ $ref: '#/paths/~1pets/parameters/0' }],
              responses: { 200: { description: 'OK' } },
            },
          },
        },
        components: {
          parameters: { tenant, region, unused },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(spec).byOperation('/stores', 'get').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths?.['/pets']).toStrictEqual({
        parameters: [{ $ref: '#/components/parameters/tenant' }, { $ref: '#/components/parameters/region' }],
      });
      expect(reduced.components?.parameters).toStrictEqual({ tenant, region });
    });

    it('should retain operations referenced by a selected operation', async () => {
      const reduced = OpenAPIReducer.init(refEndpointToEndpoint as OpenAPIDocument)
        .byOperation('/endpoint2', 'post')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths).toStrictEqual({
        '/endpoint1': {
          get: expect.any(Object),
        },
        '/endpoint2': {
          post: expect.any(Object),
        },
      });
    });

    it('should retain transitively referenced path operations', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Transitive refs', version: '1.0.0' },
        paths: {
          '/a': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/paths/~1b/get/responses/200/content/application~1json/schema' },
                    },
                  },
                },
              },
            },
          },
          '/b': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/paths/~1c/get/responses/200/content/application~1json/schema' },
                    },
                  },
                },
              },
            },
            post: {
              responses: { 200: { description: 'unused' } },
            },
          },
          '/c': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { type: 'object', properties: { id: { type: 'string' } } },
                    },
                  },
                },
              },
            },
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byOperation('/a', 'get').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths).toStrictEqual({
        '/a': { get: expect.any(Object) },
        '/b': { get: expect.any(Object) },
        '/c': { get: expect.any(Object) },
      });
    });

    it('should retain an OpenAPI 3.2 `query` operation and drop unused siblings', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: '`query` operations', version: '1.0.0' },
        paths: {
          '/pets/search': {
            query: {
              operationId: 'searchPets',
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/components/schemas/SearchResult' },
                    },
                  },
                },
              },
            },
            post: {
              operationId: 'createPet',
              responses: {
                201: {
                  description: 'Created',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/components/schemas/Pet' },
                    },
                  },
                },
              },
            },
          },
        },
        components: {
          schemas: {
            SearchResult: { type: 'object', properties: { id: { type: 'string' } } },
            Pet: { type: 'object', properties: { name: { type: 'string' } } },
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byOperation('/pets/search', 'query').reduce();

      expect(reduced.paths).toStrictEqual({
        '/pets/search': {
          query: expect.any(Object),
        },
      });
      expect(reduced.components?.schemas).toStrictEqual({
        SearchResult: expect.any(Object),
      });
    });

    it('should retain a `query` operation targeted by a `#/paths` `$ref`', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'Query operation ref', version: '1.0.0' },
        paths: {
          '/a': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/paths/~1b/query/responses/200/content/application~1json/schema' },
                    },
                  },
                },
              },
            },
          },
          '/b': {
            query: {
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { type: 'object', properties: { id: { type: 'string' } } },
                    },
                  },
                },
              },
            },
            post: {
              responses: { 200: { description: 'unused' } },
            },
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byOperation('/a', 'get').reduce();

      expect(reduced.paths).toStrictEqual({
        '/a': { get: expect.any(Object) },
        '/b': { query: expect.any(Object) },
      });
    });

    it('should retain a ref-only Path Item targeted by a selected operation `$ref`', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Ref-only path item via operation pointer', version: '1.0.0' },
        paths: {
          '/a': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/paths/~1b/get/responses/200/content/application~1json/schema' },
                    },
                  },
                },
              },
            },
          },
          '/b': { $ref: '#/components/pathItems/bItem' },
        },
        components: {
          pathItems: {
            bItem: {
              get: {
                responses: {
                  200: {
                    description: 'OK',
                    content: {
                      'application/json': {
                        schema: { $ref: '#/components/schemas/Pet' },
                      },
                    },
                  },
                },
              },
              post: {
                responses: { 200: { description: 'unused' } },
              },
            },
          },
          schemas: {
            Pet: { type: 'object', properties: { id: { type: 'string' } } },
            Unused: { type: 'string' },
          },
        },
      } as OAS31Document;

      const reduced = OpenAPIReducer.init(definition).byOperation('/a', 'get').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.paths).toStrictEqual({
        '/a': { get: expect.any(Object) },
        '/b': { $ref: '#/components/pathItems/bItem' },
      });
      expect(reduced.components?.pathItems?.bItem).toStrictEqual(definition.components?.pathItems?.bItem);
      expect(reduced.components?.schemas).toStrictEqual({
        Pet: definition.components?.schemas?.Pet,
      });
    });

    it('should retain a ref-only Path Item whose component name requires JSON Pointer escaping', () => {
      const slashItem = {
        get: {
          responses: {
            200: {
              description: 'OK',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/Pet' },
                },
              },
            },
          },
        },
      };
      const tildeItem = {
        get: { responses: { 200: { description: 'unused' } } },
      };
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Encoded path item name', version: '1.0.0' },
        paths: {
          '/a': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/paths/~1b/get/responses/200/content/application~1json/schema' },
                    },
                  },
                },
              },
            },
          },
          '/b': { $ref: '#/components/pathItems/foo~1bar' },
        },
        components: {
          pathItems: {
            'foo/bar': slashItem,
            'tilde~name': tildeItem,
          },
          schemas: {
            Pet: { type: 'object', properties: { id: { type: 'string' } } },
            Unused: { type: 'string' },
          },
        },
      } as OAS31Document;

      const reduced = OpenAPIReducer.init(definition).byOperation('/a', 'get').reduce();

      // Component keys with `/` or `~` are outside the OpenAPI `^[a-zA-Z0-9._-]+$` pattern,
      // so this document cannot be schema-validated. Cleanup must still keep the `foo/bar`
      // key that `#/components/pathItems/foo~1bar` targets, and drop the unused `tilde~name`.
      expect(reduced.paths).toStrictEqual({
        '/a': { get: expect.any(Object) },
        '/b': { $ref: '#/components/pathItems/foo~1bar' },
      });
      expect(reduced.components?.pathItems?.['foo/bar']).toStrictEqual(slashItem);
      expect(reduced.components?.pathItems).not.toHaveProperty('tilde~name');
      expect(reduced.components?.schemas).toStrictEqual({
        Pet: definition.components?.schemas?.Pet,
      });

      const tildeDefinition = structuredClone(definition);
      tildeDefinition.paths['/b'] = { $ref: '#/components/pathItems/tilde~0name' };
      tildeDefinition.components.pathItems['tilde~name'] = slashItem;

      const reducedTilde = OpenAPIReducer.init(tildeDefinition).byOperation('/a', 'get').reduce();

      expect(reducedTilde.paths?.['/b']).toStrictEqual({ $ref: '#/components/pathItems/tilde~0name' });
      expect(reducedTilde.components?.pathItems?.['tilde~name']).toStrictEqual(slashItem);
      expect(reducedTilde.components?.pathItems).not.toHaveProperty('foo/bar');
    });

    it('should retain an operation, and what it references, that is referenced through a percent-encoded pointer', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Percent-encoded pointer into a path', version: '1.0.0' },
        paths: {
          '/pets/{id}': {
            parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: { 'application/json': { schema: { $ref: '#/components/schemas/Pet%2EV1' } } },
                },
              },
            },
            delete: { responses: { 204: { description: 'No Content' } } },
          },
          '/owners': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { $ref: '#/paths/~1pets~1%7Bid%7D/get/responses/200/content/application~1json/schema' },
                    },
                  },
                },
              },
            },
          },
        },
        components: {
          schemas: {
            'Pet.V1': { type: 'object' },
            Unused: { type: 'string' },
          },
        },
      };

      const reduced = OpenAPIReducer.init(definition as OpenAPIDocument)
        .byOperation('/owners', 'get')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths).toStrictEqual({
        '/pets/{id}': {
          parameters: definition.paths['/pets/{id}'].parameters,
          get: definition.paths['/pets/{id}'].get,
        },
        '/owners': definition.paths['/owners'],
      });

      expect(reduced.components).toStrictEqual({ schemas: { 'Pet.V1': { type: 'object' } } });
    });

    it('should retain components referenced by local operations on a `$ref` Path Item that are not selected', async () => {
      const definition = refPathItemLocalOperations as OAS31Document;

      // `/pets` is a `$ref` to `/shared`, which declares `post`. The `get` that `/pets` declares
      // next to its `$ref` is not selected, but a referenced Path Item is retained intact.
      const reduced = OpenAPIReducer.init(definition).byOperation('/pets', 'post').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.paths).toStrictEqual({
        '/shared': definition.paths?.['/shared'],
        '/pets': definition.paths?.['/pets'],
      });

      expect(reduced.components?.responses).toHaveProperty('Created');
      expect(reduced.components?.responses).toHaveProperty('Saved');
      expect(reduced.components?.responses).not.toHaveProperty('Extra');
    });

    it('should retain a referenced Path Item intact when reducing by one of its operations', async () => {
      const definition = pathItemsComponent as OAS31Document;
      const reduced = OpenAPIReducer.init(definition).byOperation('/pet/:id', 'get').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.paths?.['/pet/:id']).toStrictEqual(definition.paths?.['/pet/:id']);
      expect(reduced.components?.pathItems?.singlePet).toStrictEqual(definition.components?.pathItems?.singlePet);
      expect(reduced.components?.securitySchemes).toStrictEqual(definition.components?.securitySchemes);
    });

    it('should retain the security schemes and tags that are used behind a Path Item `$ref`', async () => {
      const petAuth = { type: 'http', scheme: 'bearer' };
      const operation = { tags: ['pets'], security: [{ petAuth: [] }], responses: { 200: { description: 'OK' } } };
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Path Item `$ref`', version: '1.0.0' },
        tags: [{ name: 'pets' }, { name: 'events' }, { name: 'admin' }],
        paths: {
          '/pets': { $ref: '#/components/pathItems/pets' },
          '/admin': { get: { tags: ['admin'], security: [{ adminAuth: [] }], responses: operation.responses } },
        },
        webhooks: {
          petCreated: { $ref: '#/components/pathItems/petCreated' },
        },
        components: {
          pathItems: {
            pets: { $ref: '#/components/pathItems/shared' },
            shared: { get: operation },
            petCreated: { post: { ...operation, tags: ['events'], security: [{ eventAuth: [] }] } },
          },
          securitySchemes: { petAuth, eventAuth: petAuth, adminAuth: petAuth },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/pets').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      // Reducing by a path alone retains every webhook.
      expect(reduced.components?.securitySchemes).toStrictEqual({ petAuth, eventAuth: petAuth });
      expect(reduced.tags).toStrictEqual([{ name: 'pets' }, { name: 'events' }]);

      const webhookReduced = OpenAPIReducer.init(definition).byWebhook('petCreated').reduce();

      await expect(webhookReduced).toBeAValidOpenAPIDefinition();

      expect(webhookReduced.components?.securitySchemes).toStrictEqual({ eventAuth: petAuth });
      expect(webhookReduced.tags).toStrictEqual([{ name: 'events' }]);
    });

    it('should drop an unselected referenced Path Item and its unused component', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Unused path item', version: '1.0.0' },
        paths: {
          '/pet/:id': { $ref: '#/components/pathItems/singlePet' },
          '/health': {
            get: { responses: { 200: { description: 'OK' } } },
          },
        },
        components: {
          pathItems: {
            singlePet: {
              get: { responses: { 200: { description: 'OK' } } },
            },
          },
        },
      } as OAS31Document;

      const reduced = OpenAPIReducer.init(definition).byPath('/health').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths).toStrictEqual({
        '/health': { get: expect.any(Object) },
      });
      expect(reduced).not.toHaveProperty('components');
    });

    it('should retain a ref-only webhook targeted by a selected operation `$ref`', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Ref-only webhook via operation pointer', version: '1.0.0' },
        paths: {
          '/notify': {
            post: {
              requestBody: {
                content: {
                  'application/json': {
                    schema: { $ref: '#/webhooks/newPet/post/requestBody/content/application~1json/schema' },
                  },
                },
              },
              responses: { 200: { description: 'OK' } },
            },
          },
        },
        webhooks: {
          newPet: { $ref: '#/components/pathItems/newPet' },
          otherHook: {
            delete: { responses: { 200: { description: 'OK' } } },
          },
        },
        components: {
          pathItems: {
            newPet: {
              post: {
                requestBody: {
                  content: {
                    'application/json': {
                      schema: { $ref: '#/components/schemas/Pet' },
                    },
                  },
                },
                responses: { 200: { description: 'OK' } },
              },
            },
          },
          schemas: {
            Pet: { type: 'object', properties: { id: { type: 'string' } } },
            Unused: { type: 'string' },
          },
        },
      } as OAS31Document;

      // Path-only reduction keeps every webhook, so also select a different webhook.
      // `POST /notify` still `$ref`s `POST newPet` through the Path Item `$ref`.
      const reduced = OpenAPIReducer.init(definition)
        .byOperation('/notify', 'post')
        .byWebhook('otherHook', 'delete')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.paths).toStrictEqual({
        '/notify': { post: expect.any(Object) },
      });
      expect(reduced.webhooks).toStrictEqual({
        newPet: { $ref: '#/components/pathItems/newPet' },
        otherHook: { delete: expect.any(Object) },
      });
      expect(reduced.components?.pathItems?.newPet).toStrictEqual(definition.components?.pathItems?.newPet);
      expect(reduced.components?.schemas).toStrictEqual({
        Pet: definition.components?.schemas?.Pet,
      });
    });

    it('should retain webhook operations referenced by a selected path operation', async () => {
      // Path-only reduction keeps every webhook, so also select a different
      // method on `orderCreated`. `POST /orders` still `$ref`s `POST orderCreated`,
      // which must remain even though that method was not selected.
      const reduced = OpenAPIReducer.init(refPathWebhook as OpenAPIDocument)
        .byOperation('/orders', 'post')
        .byWebhook('orderCreated', 'delete')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.paths).toStrictEqual({
        '/orders': {
          post: expect.any(Object),
        },
      });
      expect(reduced.webhooks).toStrictEqual({
        orderCreated: {
          post: expect.any(Object),
          delete: expect.any(Object),
        },
      });
    });

    it('should handle path case insensitivity', async () => {
      const reduced = OpenAPIReducer.init(petstore as OpenAPIDocument)
        .byOperation(
          '/store/ORDER/{orderId}', // The path URI is actually `/store/order/{orderId}`.
          'Get',
        )
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.tags).toStrictEqual([{ name: 'store', description: 'Access to Petstore orders' }]);
      expect(reduced.paths).toStrictEqual({
        '/store/order/{orderId}': {
          get: expect.any(Object),
        },
      });

      expect(reduced.components).toStrictEqual({
        schemas: {
          Order: expect.any(Object),
        },
      });
    });

    it('should support reducing common parameters', async () => {
      const reduced = OpenAPIReducer.init(parametersCommon as OpenAPIDocument)
        .byOperation('/anything/{id}', 'get')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths).toStrictEqual({
        '/anything/{id}': {
          summary: '[common] Summary',
          description: '[common] Description',
          parameters: expect.any(Array),
          get: expect.any(Object),
        },
      });
    });

    it('should retain components referenced by $ref in path-level common parameters', async () => {
      const spec: OpenAPIDocument = {
        openapi: '3.0.3',
        info: { title: 'Test', version: '1.0.0' },
        paths: {
          '/anything/{id}': {
            parameters: [{ $ref: '#/components/parameters/idParam' }],
            get: { operationId: 'getById', responses: { 200: { description: 'OK' } } },
            post: { operationId: 'createById', responses: { 200: { description: 'OK' } } },
          },
        },
        components: {
          parameters: {
            idParam: { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          },
        },
      };

      const reduced = OpenAPIReducer.init(spec).byOperation('/anything/{id}', 'get').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths?.['/anything/{id}']).toHaveProperty('parameters');
      expect(reduced.components?.parameters).toStrictEqual({ idParam: spec.components?.parameters?.idParam });
    });

    describe('and we have circular references', () => {
      it('should preserve required data in a circular definition', async () => {
        const reduced = OpenAPIReducer.init(circularPathSchema as OpenAPIDocument)
          .byOperation('/anything', 'get')
          .reduce();

        await expect(reduced).toBeAValidOpenAPIDefinition();

        // `GET /anything` has a `$ref` to the `requestBody` schema of `POST /anything`, the reducer
        // must have retained this.
        expect(reduced.paths?.['/anything']).toHaveProperty('get');
        expect(reduced.paths?.['/anything']).toHaveProperty('post');
        expect(reduced.paths?.['/anything']).not.toHaveProperty('put');

        expect(reduced.components?.schemas).toStrictEqual({
          offset: expect.any(Object),
          offsetTransition: expect.any(Object),
          rules: expect.any(Object),
        });
      });

      it('should preserved circular refs that are in use', async () => {
        const reduced = OpenAPIReducer.init(circular as OpenAPIDocument)
          .byOperation('/', 'get')
          .reduce();

        await expect(reduced).toBeAValidOpenAPIDefinition();

        expect(reduced.paths?.['/']).toHaveProperty('get');
        expect(reduced.components?.schemas).toStrictEqual({
          offset: expect.any(Object),
          offsetTransition: expect.any(Object),
          rules: expect.any(Object),
        });
      });
    });

    describe('error handling', () => {
      it('should throw an error if we end up with a definition that has no paths', () => {
        expect(() => {
          OpenAPIReducer.init(petstore as OpenAPIDocument)
            .byOperation('/unknownPath', 'get')
            .reduce();
        }).toThrow('All paths in the API definition were removed. Did you supply the right path name to reduce by?');
      });
    });
  });

  describe('.byPath()', () => {
    it('should retain a Path Item that a selected path `$ref`s', async () => {
      const reduced = OpenAPIReducer.init(refPathItem as OpenAPIDocument)
        .byPath('/animals')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.paths?.['/animals']).toStrictEqual({ $ref: '#/paths/~1pets' });
      expect(reduced.paths?.['/pets']).toStrictEqual((refPathItem as OpenAPIDocument).paths?.['/pets']);
    });

    it('should retain components referenced by local operations on a `$ref` Path Item', async () => {
      const definition = refPathItemLocalOperations as OAS31Document;
      const reduced = OpenAPIReducer.init(definition).byPath('/pets').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.paths?.['/pets']).toStrictEqual(definition.paths?.['/pets']);
      expect(reduced.paths?.['/shared']).toStrictEqual(definition.paths?.['/shared']);
      expect(reduced.paths).not.toHaveProperty('/extra');

      expect(reduced.components?.responses).toHaveProperty('Created');
      expect(reduced.components?.responses).toHaveProperty('Saved');
      expect(reduced.components?.responses).not.toHaveProperty('Extra');
      expect(reduced.components?.responses).not.toHaveProperty('Unused');
    });

    it('should support reducing an entire path', async () => {
      const reduced = OpenAPIReducer.init(petstore as OpenAPIDocument)
        .byPath('/STORE/order/{orderId}')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths).toStrictEqual({
        '/store/order/{orderId}': {
          get: expect.any(Object),
          delete: expect.any(Object),
        },
      });
    });

    it('should retain path-level metadata (summary, description, servers) when reducing by path or operation', async () => {
      const definition = {
        openapi: '3.0.0',
        info: { title: 'Test', version: '1.0' },
        paths: {
          '/resource': {
            summary: 'Path-level summary',
            description: 'Path-level description',
            servers: [{ url: 'https://api.example.com/path' }],
            parameters: [{ name: 'pathParam', in: 'query', schema: { type: 'string' } }],
            get: { operationId: 'getResource', responses: { 200: { description: 'OK' } } },
            post: { operationId: 'createResource', responses: { 201: { description: 'Created' } } },
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byOperation('/resource', 'get').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths?.['/resource']).toMatchObject({
        summary: 'Path-level summary',
        description: 'Path-level description',
        servers: [{ url: 'https://api.example.com/path' }],
        parameters: [{ name: 'pathParam', in: 'query', schema: { type: 'string' } }],
        get: expect.any(Object),
      });
      expect(reduced.paths?.['/resource']).not.toHaveProperty('post');
    });

    it('should support retaining deeply nested used `$ref` pointers', async () => {
      const reduced = OpenAPIReducer.init(complexNesting as OpenAPIDocument)
        .byPath('/multischema/of-everything')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.components).toStrictEqual({
        schemas: {
          MultischemaOfEverything: expect.any(Object),
          ArrayOfObjectsOfObjectsAndArrays: expect.any(Object),
          ObjectOfEverything: expect.any(Object),
          ArrayOfPrimitives: expect.any(Object),
          ArrayOfFlatObjects: expect.any(Object),
          ObjectOfObjectsAndArrays: expect.any(Object),
          FlatObject: expect.any(Object),
        },
      });
    });

    it('should retain `securitySchemes` for root-level security definitions', async () => {
      const reduced = OpenAPIReducer.init(securityRootLevel as OpenAPIDocument)
        .byPath('/anything/apiKey')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.components).toStrictEqual({
        securitySchemes: {
          apiKey_cookie: expect.any(Object),
          apiKey_query: expect.any(Object),
        },
      });
    });

    it('should retain security schemes whose names require JSON Pointer escaping', () => {
      const slashScheme = { type: 'apiKey', in: 'header', name: 'X-Key' };
      const tildeScheme = { type: 'apiKey', in: 'query', name: 'token' };
      const unusedScheme = { type: 'http', scheme: 'bearer' };
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Encoded security scheme names', version: '1.0.0' },
        security: [{ 'tilde~name': [] }],
        paths: {
          '/pets': {
            get: {
              security: [{ 'foo/bar': [] }],
              responses: { 200: { description: 'OK' } },
            },
          },
        },
        components: {
          securitySchemes: {
            'foo/bar': slashScheme,
            'tilde~name': tildeScheme,
            unused: unusedScheme,
          },
        },
      } as OAS31Document;

      const reduced = OpenAPIReducer.init(definition).byOperation('/pets', 'get').reduce();

      // Scheme names with `/` or `~` are outside the OpenAPI `^[a-zA-Z0-9._-]+$` pattern,
      // so this document cannot be schema-validated. Cleanup must still keep the schemes
      // recorded from root and operation `security` after their names are pointer-encoded.
      expect(reduced.components?.securitySchemes).toStrictEqual({
        'foo/bar': slashScheme,
        'tilde~name': tildeScheme,
      });
    });

    it("should not leave any components if there aren't any in use", async () => {
      const reduced = OpenAPIReducer.init(uspto as OpenAPIDocument)
        .byPath('/{dataset}/{version}/records')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.components).toBeUndefined();
    });

    describe('error handling', () => {
      it('should throw an error if we end up with a definition that has no paths', () => {
        expect(() => {
          OpenAPIReducer.init(petstore as OpenAPIDocument)
            .byPath('/unknownPath')
            .reduce();
        }).toThrow('All paths in the API definition were removed. Did you supply the right path name to reduce by?');
      });
    });
  });

  describe('callbacks', () => {
    const ok = { responses: { 200: { description: 'OK' } } };
    const bearer = { type: 'http', scheme: 'bearer' };
    const url = '{$request.query.url}';

    function definitionOf(paths: Record<string, object>) {
      return {
        openapi: '3.1.0',
        info: { title: 'Callbacks', version: '1.0.0' },
        tags: [{ name: 'events' }, { name: 'deliveries' }, { name: 'admin' }, { name: 'unused' }],
        paths: {
          ...paths,
          '/admin': {
            get: {
              ...ok,
              callbacks: {
                audited: { [url]: { post: { tags: ['admin'], security: [{ adminAuth: [] }], ...ok } } },
              },
            },
          },
        },
        components: {
          callbacks: {
            created: {
              [url]: {
                post: {
                  tags: ['events'],
                  security: [{ petAuth: [] }],
                  ...ok,
                  callbacks: {
                    delivered: { [url]: { post: { tags: ['deliveries'], security: [{ deliveryAuth: [] }], ...ok } } },
                  },
                },
              },
            },
          },
          securitySchemes: { petAuth: bearer, deliveryAuth: bearer, adminAuth: bearer, unused: bearer },
        },
      } as OpenAPIDocument;
    }

    it('should retain the security schemes and tags that the callback operations of a selected operation use', async () => {
      const definition = definitionOf({
        '/pets': { post: { ...ok, callbacks: { created: { $ref: '#/components/callbacks/created' } } } },
      });

      const reduced = OpenAPIReducer.init(definition).byPath('/pets').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths).toStrictEqual({ '/pets': definition.paths?.['/pets'] });
      expect(reduced.components?.callbacks).toStrictEqual(definition.components?.callbacks);
      expect(Object.keys(reduced.components?.securitySchemes || {})).toStrictEqual(['petAuth', 'deliveryAuth']);
      expect(reduced.tags).toStrictEqual([{ name: 'events' }, { name: 'deliveries' }]);
    });

    it('should retain them for an operation that is only retained because it is referenced', async () => {
      const definition = definitionOf({
        '/cats': {
          get: { responses: { 200: { $ref: '#/paths/~1pets/post/responses/200' } } },
        },
        '/pets': {
          post: { ...ok, callbacks: { created: { $ref: '#/components/callbacks/created' } } },
          get: {
            ...ok,
            callbacks: { listed: { [url]: { post: { tags: ['unused'], security: [{ unused: [] }], ...ok } } } },
          },
        },
      });

      const reduced = OpenAPIReducer.init(definition).byPath('/cats').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths).toStrictEqual({
        '/cats': definition.paths?.['/cats'],
        '/pets': { post: definition.paths?.['/pets']?.post },
      });
      expect(Object.keys(reduced.components?.securitySchemes || {})).toStrictEqual(['petAuth', 'deliveryAuth']);
      expect(reduced.tags).toStrictEqual([{ name: 'events' }, { name: 'deliveries' }]);
    });

    it('should not retain them for the callbacks of operations that are removed', async () => {
      const definition = definitionOf({
        '/pets': { post: { ...ok, callbacks: { created: { $ref: '#/components/callbacks/created' } } } },
      });

      const reduced = OpenAPIReducer.init(definition).byPath('/admin').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.components).toStrictEqual({ securitySchemes: { adminAuth: bearer } });
      expect(reduced.tags).toStrictEqual([{ name: 'admin' }]);
    });
  });

  describe('.byOperationId()', () => {
    it('should reduce by exact authored operation IDs and intersect with other filters', async () => {
      const reduced = OpenAPIReducer.init(petstore as OpenAPIDocument)
        .byTag('store')
        .byPath('/store/order')
        .byOperationId('placeOrder')
        .byOperationId('getPetById')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths).toStrictEqual({
        '/store/order': {
          post: expect.objectContaining({ operationId: 'placeOrder' }),
        },
      });

      // placeOrder here - testing case sensitivity
      expect(() =>
        OpenAPIReducer.init(petstore as OpenAPIDocument)
          .byOperationId('placeorder')
          .reduce(),
      ).toThrow('All paths in the API definition were removed. Did you supply the right path name to reduce by?');
    });

    it('should support generated operation IDs for operations without an authored ID', async () => {
      const reduced = OpenAPIReducer.init(webhooks as OpenAPIDocument)
        .byOperationId('post_newpet')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();
      expect(reduced.paths).toBeUndefined();
      expect((reduced.webhooks as OAS31Document)?.newPet).toStrictEqual({
        post: expect.any(Object),
      });
    });
  });

  describe('.byWebhook()', () => {
    it('should support reducing by an entire webhook path', async () => {
      const reduced = OpenAPIReducer.init(trainTravel as unknown as OpenAPIDocument)
        .byWebhook('newBooking')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      // We didn't reduce by any paths or operations, and no paths are cross-referenced, so `paths`
      // shouldn't exist anymore.
      expect(reduced.paths).toBeUndefined();

      expect(reduced.webhooks).toBeDefined();
      expect(Object.keys(reduced.webhooks || {})).toStrictEqual(['newBooking']);
      expect(reduced.webhooks?.newBooking).toHaveProperty('post');
      expect(reduced.webhooks?.newBooking).toHaveProperty(
        'post',
        expect.objectContaining({
          operationId: 'new-booking',
          summary: 'New Booking',
        }),
      );

      expect(reduced.components?.schemas).toBeDefined();
      expect(Object.keys(reduced.components?.schemas || {})).toStrictEqual([
        'Links-Self',
        'Links-Pagination',
        'Booking',
      ]);
    });

    it('should support reducing by both a webhook, path, and operation similtaneously', async () => {
      // Just to ensure that our Train Travel definition has a `Station` schema that we aren't
      // going to be retaining.
      expect(trainTravel.components?.schemas?.Station).toBeDefined();

      const reduced = OpenAPIReducer.init(trainTravel as unknown as OpenAPIDocument)
        .byOperation('/bookings', 'get')
        .byWebhook('newBooking')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(Object.keys(reduced.paths || {})).toStrictEqual(['/bookings']);
      expect(reduced.paths?.['/bookings']).not.toHaveProperty('post');
      expect(reduced.paths?.['/bookings']).toHaveProperty(
        'get',
        expect.objectContaining({
          operationId: 'get-bookings',
        }),
      );

      expect(reduced.webhooks).toHaveProperty('newBooking');
      expect(reduced.webhooks?.newBooking).toHaveProperty(
        'post',
        expect.objectContaining({
          operationId: 'new-booking',
        }),
      );

      expect(reduced.components).toStrictEqual({
        securitySchemes: {
          OAuth2: expect.any(Object),
        },
        schemas: {
          'Links-Self': expect.any(Object),
          'Links-Pagination': expect.any(Object),
          Booking: expect.any(Object),
          'Wrapper-Collection': expect.any(Object),
          Problem: expect.any(Object),
        },
        headers: {
          RateLimit: expect.any(Object),
          'Retry-After': expect.any(Object),
        },
        responses: {
          BadRequest: expect.any(Object),
          Forbidden: expect.any(Object),
          InternalServerError: expect.any(Object),
          TooManyRequests: expect.any(Object),
          Unauthorized: expect.any(Object),
        },
      });
    });

    it('should retain components referenced by $ref in webhook-level common parameters', async () => {
      const spec = {
        openapi: '3.1.0',
        info: { title: 'Test', version: '1.0.0' },
        webhooks: {
          newOrder: {
            parameters: [{ $ref: '#/components/parameters/traceId' }],
            post: { operationId: 'newOrder', responses: { 200: { description: 'OK' } } },
            get: { operationId: 'getOrder', responses: { 200: { description: 'OK' } } },
          },
        },
        components: {
          parameters: {
            traceId: { name: 'X-Trace-Id', in: 'header', schema: { type: 'string' } },
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(spec).byWebhook('newOrder', 'post').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect((reduced.webhooks as OAS31Document)?.newOrder).toHaveProperty('parameters');
      expect(reduced.components?.parameters).toStrictEqual({ traceId: spec.components?.parameters?.traceId });
    });

    it('should retain sibling container component `$ref`s when a webhook field is referenced', async () => {
      const tenant = { name: 'tenant', in: 'header', schema: { type: 'string' } };
      const region = { name: 'region', in: 'header', schema: { type: 'string' } };
      const unused = { name: 'unused', in: 'header', schema: { type: 'string' } };
      const spec = {
        openapi: '3.1.0',
        info: { title: 'Sibling webhook container refs', version: '1.0.0' },
        webhooks: {
          petCreated: {
            parameters: [{ $ref: '#/components/parameters/tenant' }, { $ref: '#/components/parameters/region' }],
            post: { responses: { 200: { description: 'OK' } } },
          },
          inventoryChanged: {
            post: {
              parameters: [{ $ref: '#/webhooks/petCreated/parameters/0' }],
              responses: { 200: { description: 'OK' } },
            },
          },
        },
        components: {
          parameters: { tenant, region, unused },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(spec).byWebhook('inventoryChanged', 'post').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.webhooks?.petCreated).toStrictEqual({
        parameters: [{ $ref: '#/components/parameters/tenant' }, { $ref: '#/components/parameters/region' }],
      });
      expect(reduced.components?.parameters).toStrictEqual({ tenant, region });
    });

    it('should retain a webhook Path Item that a selected webhook `$ref`s', async () => {
      const reduced = OpenAPIReducer.init(refPathItem as OpenAPIDocument)
        .byWebhook('animalCreated')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.webhooks?.animalCreated).toStrictEqual({ $ref: '#/webhooks/petCreated' });
      expect(reduced.webhooks?.petCreated).toStrictEqual((refPathItem as OAS31Document).webhooks?.petCreated);
    });

    it('should retain components referenced by local operations on a `$ref` webhook', async () => {
      const definition = refPathItemLocalOperations as OAS31Document;
      const reduced = OpenAPIReducer.init(definition).byWebhook('petEvent').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.webhooks?.petEvent).toStrictEqual(definition.webhooks?.petEvent);
      expect(reduced.webhooks?.sharedEvent).toStrictEqual(definition.webhooks?.sharedEvent);

      expect(reduced.components?.responses).toHaveProperty('Acknowledged');
      expect(reduced.components?.responses).toHaveProperty('Stored');
      expect(reduced.components?.responses).not.toHaveProperty('Unused');
    });

    it('should retain webhook operations referenced through JSON-pointer-encoded names', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Encoded webhook', version: '1.0.0' },
        paths: {
          '/notify': {
            post: {
              requestBody: {
                content: {
                  'application/json': {
                    schema: {
                      $ref: '#/webhooks/order~1created/post/requestBody/content/application~1json/schema',
                    },
                  },
                },
              },
              responses: { 200: { description: 'OK' } },
            },
          },
        },
        webhooks: {
          'order/created': {
            post: {
              requestBody: {
                content: {
                  'application/json': {
                    schema: { type: 'object', properties: { id: { type: 'string' } } },
                  },
                },
              },
              responses: { 200: { description: 'OK' } },
            },
            delete: {
              responses: { 200: { description: 'OK' } },
            },
          },
        },
      } as OpenAPIDocument;

      // Path-only reduction keeps every webhook, so also select a different
      // method. `POST /notify` still `$ref`s `POST order/created`, which must
      // remain after `decodePointer` turns `order~1created` back into the real name.
      const reduced = OpenAPIReducer.init(definition)
        .byOperation('/notify', 'post')
        .byWebhook('order/created', 'delete')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.paths).toStrictEqual({
        '/notify': { post: expect.any(Object) },
      });
      expect(reduced.webhooks).toStrictEqual({
        'order/created': {
          post: expect.any(Object),
          delete: expect.any(Object),
        },
      });
    });

    it('should retain path operations referenced by a selected webhook', async () => {
      const reduced = OpenAPIReducer.init(refPathWebhook as OpenAPIDocument)
        .byWebhook('inventoryChanged')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.paths).toStrictEqual({
        '/orders': {
          get: expect.any(Object),
        },
      });
      expect(reduced.webhooks).toStrictEqual({
        inventoryChanged: {
          post: expect.any(Object),
        },
      });
    });

    it('should support reducing by webhook name (case insensitive)', async () => {
      const reduced = OpenAPIReducer.init(trainTravel as unknown as OpenAPIDocument)
        .byWebhook('NEWBOOKING')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      if (!isOpenAPI31(reduced)) {
        assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
      }

      expect(reduced.webhooks).toHaveProperty('newBooking');
    });

    describe('error handling', () => {
      it('should throw when all webhooks are removed and there are no paths', () => {
        expect(() => {
          OpenAPIReducer.init(webhooks as OpenAPIDocument)
            .byWebhook('nonexistent')
            .reduce();
        }).toThrow(
          'All paths and webhooks in the API definition were removed. Did you supply the right path, operation, or webhook to reduce by?',
        );
      });
    });
  });

  describe('operations that are only retained because they are referenced', () => {
    const petResponse = '/post/responses/200/content/application~1json/schema';

    it('should retain everything that a referenced operation uses', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Referenced operation', version: '1.0.0' },
        tags: [{ name: 'cats' }, { name: 'pets' }, { name: 'unused' }],
        paths: {
          '/cats': { get: { tags: ['cats'], ...respondsWith({ $ref: `#/paths/~1pets${petResponse}` }) } },
          '/pets': {
            parameters: [{ $ref: '#/components/parameters/tenant' }],
            get: { tags: ['unused'], ...respondsWith({ $ref: '#/components/schemas/Unused' }) },
            post: {
              tags: ['pets'],
              security: [{ petAuth: [] }],
              parameters: [{ $ref: '#/components/parameters/dryRun' }],
              ...acceptsAndRespondsWith('NewPet'),
            },
          },
        },
        components: {
          parameters: {
            dryRun: { name: 'dryRun', in: 'query', schema: { type: 'boolean' } },
            tenant: { name: 'tenant', in: 'header', schema: { $ref: '#/components/schemas/Tenant' } },
            unused: { name: 'unused', in: 'query', schema: { type: 'string' } },
          },
          schemas: {
            NewPet: { type: 'object', properties: { owner: { $ref: '#/components/schemas/Owner' } } },
            Owner: { type: 'object' },
            Tenant: { type: 'string' },
            Unused: { type: 'object' },
          },
          securitySchemes: {
            petAuth: { type: 'http', scheme: 'bearer' },
            unused: { type: 'http', scheme: 'basic' },
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/cats').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths).toStrictEqual({
        '/cats': definition.paths?.['/cats'],
        '/pets': {
          parameters: [{ $ref: '#/components/parameters/tenant' }],
          post: definition.paths?.['/pets']?.post,
        },
      });
      expect(Object.keys(reduced.components?.parameters || {})).toStrictEqual(['dryRun', 'tenant']);
      expect(Object.keys(reduced.components?.schemas || {})).toStrictEqual(['NewPet', 'Owner', 'Tenant']);
      expect(Object.keys(reduced.components?.securitySchemes || {})).toStrictEqual(['petAuth']);
      expect(reduced.tags).toStrictEqual([{ name: 'cats' }, { name: 'pets' }]);
    });

    it('should retain what is used by operations that are referenced by a referenced operation', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Chain of referenced operations', version: '1.0.0' },
        paths: {
          '/a': { get: respondsWith({ $ref: `#/paths/~1b${petResponse}` }) },
          '/b': { post: acceptsAndRespondsWith('B', { $ref: `#/paths/~1c${petResponse}` }) },
          '/c': { post: acceptsAndRespondsWith('C', { $ref: `#/webhooks/d${petResponse}` }) },
          '/unused': { post: acceptsAndRespondsWith('Unused') },
        },
        webhooks: {
          d: { post: acceptsAndRespondsWith('D'), delete: acceptsAndRespondsWith('Unused') },
        },
        components: {
          schemas: {
            B: { type: 'object' },
            C: { type: 'object' },
            D: { type: 'object' },
            Unused: { type: 'object' },
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/a').byWebhook('d', 'get').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(Object.keys(reduced.paths || {})).toStrictEqual(['/a', '/b', '/c']);
      expect(reduced.webhooks).toStrictEqual({ d: { post: definition.webhooks?.d?.post } });
      expect(Object.keys(reduced.components?.schemas || {})).toStrictEqual(['B', 'C', 'D']);
    });

    it('should retain what a path operation uses when a selected webhook references it', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Webhook that references a path', version: '1.0.0' },
        paths: {
          '/pets': { post: acceptsAndRespondsWith('NewPet'), get: acceptsAndRespondsWith('Unused') },
        },
        webhooks: {
          petCreated: { post: respondsWith({ $ref: `#/paths/~1pets${petResponse}` }) },
        },
        components: { schemas: { NewPet: { type: 'object' }, Unused: { type: 'object' } } },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byWebhook('petCreated').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths).toStrictEqual({ '/pets': { post: definition.paths?.['/pets']?.post } });
      expect(reduced.components).toStrictEqual({ schemas: { NewPet: { type: 'object' } } });
    });

    it('should retain the security scheme that a referenced operation requires through a `$ref`', async () => {
      const bearerAuth = { type: 'http', scheme: 'bearer' };
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Security scheme that is a `$ref`', version: '1.0.0' },
        paths: {
          '/cats': { get: respondsWith({ $ref: `#/paths/~1pets${petResponse}` }) },
          '/pets': { post: { security: [{ petAuth: [] }], ...respondsWith({ type: 'object' }) } },
        },
        components: {
          securitySchemes: {
            petAuth: { $ref: '#/components/securitySchemes/bearerAuth' },
            bearerAuth,
            unused: bearerAuth,
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/cats').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(Object.keys(reduced.components?.securitySchemes || {})).toStrictEqual(['petAuth', 'bearerAuth']);
    });

    it('should retain what every operation uses when their whole Path Item is referenced', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Referenced Path Item', version: '1.0.0' },
        paths: {
          '/cats': { $ref: '#/paths/~1pets' },
          '/pets': { post: acceptsAndRespondsWith('NewPet'), put: acceptsAndRespondsWith('UpdatedPet') },
          '/unused': { post: acceptsAndRespondsWith('Unused') },
        },
        components: {
          schemas: { NewPet: { type: 'object' }, UpdatedPet: { type: 'object' }, Unused: { type: 'object' } },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/cats').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths).toStrictEqual({
        '/cats': definition.paths?.['/cats'],
        '/pets': definition.paths?.['/pets'],
      });
      expect(Object.keys(reduced.components?.schemas || {})).toStrictEqual(['NewPet', 'UpdatedPet']);
    });

    it('should retain what is used by the operations declared next to a `$ref` on a referenced Path Item', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Referenced `$ref` Path Item', version: '1.0.0' },
        tags: [{ name: 'pets' }, { name: 'unused' }],
        paths: {
          '/cats': { get: respondsWith({ $ref: `#/paths/~1pets${petResponse}` }) },
          '/pets': {
            $ref: '#/components/pathItems/pets',
            parameters: [{ $ref: '#/components/parameters/tenant' }],
            put: { tags: ['pets'], security: [{ petAuth: [] }], ...acceptsAndRespondsWith('UpdatedPet') },
          },
        },
        components: {
          parameters: { tenant: { name: 'tenant', in: 'header', schema: { type: 'string' } } },
          pathItems: { pets: { post: acceptsAndRespondsWith('NewPet') } },
          schemas: { NewPet: { type: 'object' }, UpdatedPet: { type: 'object' }, Unused: { type: 'object' } },
          securitySchemes: { petAuth: { type: 'http', scheme: 'bearer' } },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/cats').reduce();

      expect(reduced.paths).toStrictEqual(definition.paths);
      expect(reduced.components).toStrictEqual({
        parameters: definition.components?.parameters,
        pathItems: definition.components?.pathItems,
        schemas: { NewPet: { type: 'object' }, UpdatedPet: { type: 'object' } },
        securitySchemes: definition.components?.securitySchemes,
      });
      expect(reduced.tags).toStrictEqual([{ name: 'pets' }]);
    });

    it('should retain what a referenced OpenAPI 3.2 `additionalOperations` entry uses', async () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'Referenced `additionalOperations` entry', version: '1.0.0' },
        paths: {
          '/cats': {
            get: respondsWith({
              $ref: '#/paths/~1pets/additionalOperations/COPY/responses/200/content/application~1json/schema',
            }),
          },
          '/pets': {
            additionalOperations: { COPY: acceptsAndRespondsWith('CopiedPet'), LOCK: acceptsAndRespondsWith('Unused') },
          },
        },
        components: { schemas: { CopiedPet: { type: 'object' }, Unused: { type: 'object' } } },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/cats').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths?.['/pets']).toStrictEqual({
        additionalOperations: { COPY: acceptsAndRespondsWith('CopiedPet') },
      });
      expect(reduced.components).toStrictEqual({ schemas: { CopiedPet: { type: 'object' } } });
    });

    it('should retain the schemas that a discriminator names within a referenced operation', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Discriminator in a referenced operation', version: '1.0.0' },
        paths: {
          '/cats': { get: respondsWith({ $ref: `#/paths/~1pets${petResponse}` }) },
          '/pets': {
            post: {
              requestBody: {
                content: {
                  'application/json': {
                    schema: {
                      oneOf: [{ $ref: '#/components/schemas/Cat' }],
                      discriminator: { propertyName: 'kind', mapping: { dog: 'Dog' } },
                    },
                  },
                },
              },
              ...respondsWith({ type: 'object' }),
            },
          },
        },
        components: {
          schemas: { Cat: { type: 'object' }, Dog: { type: 'object' }, Unused: { type: 'object' } },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/cats').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(Object.keys(reduced.components?.schemas || {})).toStrictEqual(['Cat', 'Dog']);
    });

    it('should handle operations that reference each other', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Operations that reference each other', version: '1.0.0' },
        paths: {
          '/a': { get: { responses: { 200: { $ref: '#/paths/~1b/post/responses/200' } } } },
          '/b': {
            post: {
              requestBody: { $ref: '#/paths/~1c/post/requestBody' },
              responses: { 200: { $ref: '#/components/responses/B' } },
            },
          },
          '/c': {
            post: {
              requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/C' } } } },
              responses: { 200: { $ref: '#/paths/~1b/post/responses/200' } },
            },
          },
        },
        components: {
          responses: { B: { description: 'OK' }, Unused: { description: 'OK' } },
          schemas: { C: { type: 'object' }, Unused: { type: 'object' } },
        },
      } as OpenAPIDocument;
      const reduced = OpenAPIReducer.init(definition).byPath('/a').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(Object.keys(reduced.paths || {})).toStrictEqual(['/a', '/b', '/c']);
      expect(reduced.components).toStrictEqual({
        responses: { B: { description: 'OK' } },
        schemas: { C: { type: 'object' } },
      });
    });
  });

  describe('OpenAPI 3.2 `additionalOperations`', () => {
    it('should reduce to an operation within `additionalOperations` and retain what it references', async () => {
      const reduced = OpenAPIReducer.init(additionalOperations as OpenAPIDocument)
        .byOperation('/files/{id}', 'copy')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths).toStrictEqual({
        '/files/{id}': {
          parameters: [{ $ref: '#/components/parameters/FileId' }],
          additionalOperations: {
            COPY: additionalOperations.paths['/files/{id}'].additionalOperations.COPY,
          },
        },
      });
      expect(Object.keys(reduced.components?.parameters || {})).toStrictEqual(['FileId', 'Destination']);
      expect(Object.keys(reduced.components?.responses || {})).toStrictEqual(['Copied']);
      expect(Object.keys(reduced.components?.schemas || {})).toStrictEqual(['File', 'CopyEvent']);
      expect(reduced.components).not.toHaveProperty('securitySchemes');
      expect(reduced.tags).toStrictEqual([{ name: 'Files' }, { name: 'WebDAV' }, { name: 'Webhooks' }]);
    });

    it('should remove `additionalOperations` that are not selected and clean up what they referenced', async () => {
      const reduced = OpenAPIReducer.init(additionalOperations as OpenAPIDocument)
        .byOperation('/files/{id}', 'get')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.paths?.['/files/{id}']).not.toHaveProperty('additionalOperations');
      expect(reduced.components).not.toHaveProperty('securitySchemes');
      expect(Object.keys(reduced.components?.responses || {})).toStrictEqual(['File']);

      // `CopyEvent` is still referenced by the `fileCopied` webhook, which remains because we did
      // not reduce by webhooks.
      expect(Object.keys(reduced.components?.schemas || {})).toStrictEqual(['File', 'CopyEvent']);
    });

    it('should reduce by an `operationId` within `additionalOperations`', async () => {
      const reduced = OpenAPIReducer.init(additionalOperations as OpenAPIDocument)
        .byOperationId('lockFile')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(Object.keys(reduced.paths?.['/files/{id}']?.additionalOperations || {})).toStrictEqual(['LOCK']);
      expect(reduced.paths?.['/files/{id}']).not.toHaveProperty('get');
      expect(Object.keys(reduced.components?.securitySchemes || {})).toStrictEqual(['LockToken']);
      expect(Object.keys(reduced.components?.responses || {})).toStrictEqual(['Locked']);
    });

    it('should reduce by a tag that only exists on `additionalOperations`', async () => {
      const reduced = OpenAPIReducer.init(additionalOperations as OpenAPIDocument)
        .byTag('Documents')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(Object.keys(reduced.paths || {})).toStrictEqual(['/documents']);
      expect(Object.keys(reduced.components?.responses || {})).toStrictEqual(['Copied']);
    });

    it('should reduce to a webhook operation within `additionalOperations`', async () => {
      const reduced = OpenAPIReducer.init(additionalOperations as OpenAPIDocument)
        .byWebhook('fileCopied', 'NOTIFY')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced).not.toHaveProperty('paths');
      expect(Object.keys(reduced.webhooks?.fileCopied?.additionalOperations || {})).toStrictEqual(['NOTIFY']);
      expect(Object.keys(reduced.components?.schemas || {})).toStrictEqual(['File', 'CopyEvent']);
      expect(reduced.components).not.toHaveProperty('responses');
    });
  });

  describe('OpenAPI 3.2 references that are not a local `$ref`', () => {
    const ok = { responses: { 200: { description: 'OK' } } };

    it('should retain the parents of the tags that the reduced operations use', async () => {
      const reduced = OpenAPIReducer.init(tagGrouping as OpenAPIDocument)
        .byTag('books')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.tags?.map(tag => tag.name)).toStrictEqual([
        'storefront',
        'catalog',
        'books',
        'preview',
        'public',
        'partner',
      ]);
    });

    it('should retain a security scheme that a reduced operation requires by URI', async () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'Security requirement by URI', version: '1.0.0' },
        paths: {
          '/pets': { get: { security: [{ '#/components/securitySchemes/petAuth': [] }], ...ok } },
          '/admin': { get: { security: [{ adminAuth: [] }], ...ok } },
        },
        components: {
          securitySchemes: {
            petAuth: { type: 'http', scheme: 'bearer' },
            adminAuth: { type: 'http', scheme: 'basic' },
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/pets').reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(Object.keys(reduced.components?.securitySchemes || {})).toStrictEqual(['petAuth']);
    });

    it('should retain the schemas that a discriminator names and a component referenced through `$self`', () => {
      const definition = {
        openapi: '3.2.0',
        $self: 'https://example.com/apis/openapi.json',
        info: { title: 'Discriminator and `$self`', version: '1.0.0' },
        paths: {
          '/pets': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': {
                      schema: { $ref: 'https://example.com/apis/openapi.json#/components/schemas/Pet' },
                    },
                  },
                },
              },
            },
          },
          '/admin': { get: ok },
        },
        components: {
          schemas: {
            Pet: {
              oneOf: [{ $ref: '#/components/schemas/Cat' }],
              discriminator: { propertyName: 'kind', mapping: { dog: 'Dog' }, defaultMapping: 'OtherPet' },
            },
            Cat: { type: 'object' },
            Dog: { type: 'object' },
            OtherPet: { type: 'object' },
            Unused: { type: 'object' },
          },
        },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/pets').reduce();

      expect(Object.keys(reduced.components?.schemas || {})).toStrictEqual(['Pet', 'Cat', 'Dog', 'OtherPet']);
    });
  });

  describe('quirks', () => {
    it('should preserved deeply nested `example` refs', async () => {
      const reduced = OpenAPIReducer.init(reduceQuirks as OpenAPIDocument)
        .byOperation('/events', 'get')
        .reduce();

      await expect(reduced).toBeAValidOpenAPIDefinition();

      expect(reduced.components?.examples).toHaveProperty('event-search');
      expect(reduced.components?.examples).toHaveProperty('event-min');
      expect(reduced.components?.examples).toHaveProperty('event-all');
    });

    it.each([
      ['another document', 'https://example.com/schemas/pet.json'],
      ['a relative file', 'schemas/pet.json#/Pet'],
      ['a `$anchor`', '#pet'],
    ])('should leave a `$ref` to %s as it is', (_, $ref) => {
      const pets = {
        get: { responses: { 200: { description: 'OK', content: { 'application/json': { schema: { $ref } } } } } },
      };
      const definition = {
        openapi: '3.1.0',
        info: { title: 'External `$ref`', version: '1.0.0' },
        paths: {
          '/pets': pets,
          '/admin': { get: { responses: { 200: { $ref: '#/components/responses/Admin' } } } },
        },
        components: { responses: { Admin: { description: 'OK' } } },
      } as OpenAPIDocument;

      const reduced = OpenAPIReducer.init(definition).byPath('/pets').reduce();

      expect(reduced.paths).toStrictEqual({ '/pets': pets });
      expect(reduced).not.toHaveProperty('components');
    });
  });
});
