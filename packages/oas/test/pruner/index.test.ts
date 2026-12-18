import type { OAS31Document, OpenAPIDocument } from '../../src/types.js';

import webhooks from '@readme/oas-examples/3.1/json/webhooks.json' with { type: 'json' };
import toBeAValidOpenAPIDefinition from 'jest-expect-openapi';
import { assert, describe, expect, it } from 'vitest';

import { OpenAPIPruner } from '../../src/pruner/index.js';
import { isOpenAPI31, isRef } from '../../src/types.js';
import additionalOperations from '../__datasets__/additional-operations.json' with { type: 'json' };
import pathItemsComponent from '../__datasets__/pathitems-component.json' with { type: 'json' };
import tagFilterCommonParameters from '../__datasets__/pruner-tag-filter-common-parameters.json' with { type: 'json' };
import pruner from '../__datasets__/pruner.json' with { type: 'json' };
import refEndpointToEndpoint from '../__datasets__/ref-endpoint-to-endpoint.json' with { type: 'json' };
import refPathItemLocalOperations from '../__datasets__/ref-path-item-local-operations.json' with { type: 'json' };
import refPathItem from '../__datasets__/ref-path-item.json' with { type: 'json' };
import refPathWebhook from '../__datasets__/ref-path-webhook.json' with { type: 'json' };
import securityRootLevel from '../__datasets__/security-root-level.json' with { type: 'json' };

// oxlint-disable-next-line vitest/require-hook
expect.extend({ toBeAValidOpenAPIDefinition });

const ok = { responses: { 200: { description: 'OK' } } };

function respondsWith(schema: Record<string, unknown>) {
  return { responses: { 200: { description: 'OK', content: { 'application/json': { schema } } } } };
}

describe('OpenAPIPruner', () => {
  it('removes paths and operations together with dependencies that are no longer reachable', async () => {
    const definition = pruner as OpenAPIDocument;
    const original = structuredClone(definition);

    const pruned = OpenAPIPruner.init(definition)
      .removeOperation('/PETS', 'POST')
      .removePath('/ADMIN')
      .removeOperation('/admin', 'get')
      .prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();
    expect(pruned.paths).toStrictEqual({
      '/pets': {
        parameters: [{ $ref: '#/components/parameters/tenantId' }],
        get: expect.any(Object),
      },
      '/authored-empty': {},
      '/operationless': {
        parameters: [{ $ref: '#/components/parameters/operationlessPath' }],
      },
    });
    expect(pruned.webhooks).toStrictEqual({
      'authored-empty': {},
      operationless: {
        parameters: [{ $ref: '#/components/parameters/operationlessWebhook' }],
      },
    });
    expect(pruned.components).toStrictEqual({
      parameters: {
        tenantId: expect.any(Object),
        operationlessPath: expect.any(Object),
        operationlessWebhook: expect.any(Object),
      },
      schemas: {
        Shared: expect.any(Object),
        PublicOnly: expect.any(Object),
      },
      securitySchemes: {
        publicAuth: expect.any(Object),
      },
    });
    expect(pruned.tags).toStrictEqual([{ name: 'public' }]);
    expect(definition).toStrictEqual(original);
  });

  it('removes path and webhook operations by tag together with unreachable dependencies', async () => {
    const pruned = OpenAPIPruner.init(pruner as OpenAPIDocument)
      .removeTag('INTERNAL')
      .prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();
    expect(pruned.paths).toStrictEqual({
      '/pets': {
        parameters: [{ $ref: '#/components/parameters/tenantId' }],
        get: expect.any(Object),
      },
      '/authored-empty': {},
      '/operationless': {
        parameters: [{ $ref: '#/components/parameters/operationlessPath' }],
      },
    });
    expect(pruned.components?.schemas).toStrictEqual({
      Shared: expect.any(Object),
      PublicOnly: expect.any(Object),
    });
    expect(pruned.components?.securitySchemes).toStrictEqual({
      publicAuth: expect.any(Object),
    });
    expect(pruned.tags).toStrictEqual([{ name: 'public' }]);

    const webhookPruned = OpenAPIPruner.init(webhooks as OAS31Document)
      .removeTag('WEBHOOKS')
      .prune();

    expect(webhookPruned).not.toHaveProperty('webhooks');
    expect(webhookPruned).not.toHaveProperty('components');

    const combinedPruned = OpenAPIPruner.init(pruner as OpenAPIDocument)
      .removeTag('internal')
      .removeOperation('/pets', 'get')
      .prune();

    expect(combinedPruned.paths).not.toHaveProperty('/pets');
    expect(combinedPruned.paths).not.toHaveProperty('/admin');

    const metadataPruned = OpenAPIPruner.init(tagFilterCommonParameters as OpenAPIDocument)
      .removeTag('public')
      .prune();

    await expect(metadataPruned).toBeAValidOpenAPIDefinition();
    expect(metadataPruned.paths).toStrictEqual({
      '/kept': {
        get: expect.any(Object),
      },
    });
    expect(metadataPruned).not.toHaveProperty('webhooks');
    expect(metadataPruned).not.toHaveProperty('components');
  });

  it('retains authored-empty Path Items and common parameter refs from operationless Path Items', async () => {
    const pruned = OpenAPIPruner.init(pruner as OpenAPIDocument).prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();
    expect(pruned.paths?.['/operationless']?.parameters).toStrictEqual([
      { $ref: '#/components/parameters/operationlessPath' },
    ]);
    expect(pruned.components?.parameters).toHaveProperty('operationlessPath');

    if (!isOpenAPI31(pruned)) {
      assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
    }

    expect(pruned.webhooks?.['authored-empty']).toStrictEqual({});
    expect(pruned.webhooks?.operationless).toStrictEqual({
      parameters: [{ $ref: '#/components/parameters/operationlessWebhook' }],
    });
    expect(pruned.components?.parameters).toHaveProperty('operationlessWebhook');
  });

  it('returns an empty paths object when every operation is removed', async () => {
    const definition = securityRootLevel as OpenAPIDocument;
    const pruned = OpenAPIPruner.init(definition)
      .removeOperation('/anything/apiKey', 'get')
      .removeOperation('/anything/apiKey', 'post')
      .prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();
    expect(pruned.paths).toStrictEqual({});
    expect(pruned.components).toStrictEqual({
      securitySchemes: {
        apiKey_query: expect.any(Object),
      },
    });
  });

  it('removes webhook operations and their unreachable dependencies', async () => {
    const definition = webhooks as OAS31Document;
    const pruned = OpenAPIPruner.init(definition).removeWebhook('NEWPET', 'POST').prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();
    expect(pruned.webhooks).toStrictEqual({
      newPet: {
        delete: expect.any(Object),
      },
    });
    expect(pruned).not.toHaveProperty('components');

    const webhookPruned = OpenAPIPruner.init(definition).removeWebhook('newPet').prune();

    expect(webhookPruned).not.toHaveProperty('webhooks');
    expect(webhookPruned).not.toHaveProperty('components');
  });

  it('removes operations by authored or generated operation ID together with other filters', async () => {
    const definition = structuredClone(pruner) as OpenAPIDocument;
    const pets = definition.paths?.['/pets'];
    if (!pets || isRef(pets) || !pets.get) {
      assert.fail('Pet operations are missing from the test fixture.');
    }

    pets.get.operationId = 'listPets';

    // listPets - testing exact match
    const unmatched = OpenAPIPruner.init(definition).removeOperationId('listpets').prune();

    await expect(unmatched).toBeAValidOpenAPIDefinition();
    expect(unmatched.paths).toStrictEqual(definition.paths);

    const pruned = OpenAPIPruner.init(definition)
      .removeOperationId('listPets')
      .removeOperationId('post_pets')
      .removePath('/admin')
      .prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();
    expect(pruned.paths).not.toHaveProperty('/pets');
    expect(pruned.paths).not.toHaveProperty('/admin');
  });

  it('retains a shared Path Item component when another path still references it', async () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'Shared path item', version: '1.0.0' },
      paths: {
        '/pets': { $ref: '#/components/pathItems/petCollection' },
        '/store/pets': { $ref: '#/components/pathItems/petCollection' },
      },
      components: {
        pathItems: {
          petCollection: {
            get: { responses: { 200: { description: 'OK' } } },
          },
        },
      },
    } as OAS31Document;

    const pruned = OpenAPIPruner.init(definition).removePath('/pets').prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();

    if (!isOpenAPI31(pruned)) {
      assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
    }

    expect(pruned.paths).not.toHaveProperty('/pets');
    expect(pruned.paths?.['/store/pets']).toStrictEqual(definition.paths?.['/store/pets']);
    expect(pruned.components?.pathItems?.petCollection).toStrictEqual(definition.components?.pathItems?.petCollection);
  });

  it('retains a referenced Path Item unless its entire path is removed', async () => {
    const definition = pathItemsComponent as OAS31Document;
    const pruned = OpenAPIPruner.init(definition).removeOperation('/pet/:id', 'get').prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();

    if (!isOpenAPI31(pruned)) {
      assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
    }

    expect(pruned.paths?.['/pet/:id']).toStrictEqual(definition.paths?.['/pet/:id']);
    expect(pruned.components?.pathItems?.singlePet).toStrictEqual(definition.components?.pathItems?.singlePet);

    const pathPruned = OpenAPIPruner.init(definition).removePath('/pet/:id').prune();

    expect(pathPruned.paths).not.toHaveProperty('/pet/:id');
    expect(pathPruned).not.toHaveProperty('components');
  });

  it('retains components referenced by local operations on `$ref` Path Items and webhooks', async () => {
    const definition = refPathItemLocalOperations as OAS31Document;
    const pruned = OpenAPIPruner.init(definition).removePath('/extra').prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();

    if (!isOpenAPI31(pruned)) {
      assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
    }

    expect(pruned.paths).not.toHaveProperty('/extra');
    expect(pruned.paths?.['/pets']).toStrictEqual(definition.paths?.['/pets']);
    expect(pruned.webhooks?.petEvent).toStrictEqual(definition.webhooks?.petEvent);

    expect(pruned.components?.responses).toStrictEqual({
      Created: { description: 'Created' },
      Saved: { description: 'Saved' },
      Acknowledged: { description: 'Acknowledged' },
      Stored: { description: 'Stored' },
    });
  });

  it('does not narrow a whole-path or whole-webhook removal to a single operation', () => {
    const pathPruned = OpenAPIPruner.init(pruner as OpenAPIDocument)
      .removePath('/pets')
      .removeOperation('/pets', 'get')
      .prune();

    expect(pathPruned.paths).not.toHaveProperty('/pets');

    const webhookPruned = OpenAPIPruner.init(webhooks as OAS31Document)
      .removeWebhook('newPet')
      .removeWebhook('newPet', 'post')
      .prune();

    expect(webhookPruned).not.toHaveProperty('webhooks');
  });

  it('refuses to remove an operation referenced by a surviving operation', () => {
    const definition = refEndpointToEndpoint as OpenAPIDocument;

    expect(() => OpenAPIPruner.init(definition).removeOperation('/endpoint1', 'get').prune()).toThrow(
      'Cannot remove operation `GET /endpoint1` because it is referenced.',
    );

    const taggedDefinition = structuredClone(definition);
    const referencedPath = taggedDefinition.paths?.['/endpoint1'];
    if (!referencedPath || isRef(referencedPath) || !referencedPath.get) {
      assert.fail('Referenced operation is missing from the test fixture.');
    }

    referencedPath.get.tags = ['internal'];

    expect(() => OpenAPIPruner.init(taggedDefinition).removeTag('internal').prune()).toThrow(
      'Cannot remove operation `GET /endpoint1` because it is referenced.',
    );
  });

  it('reports the referenced operation rather than a path that it references in turn', () => {
    const schema = '/responses/200/content/application~1json/schema';
    const definition = {
      openapi: '3.1.0',
      info: { title: 'Chain of referenced operations', version: '1.0.0' },
      paths: {
        '/a': {
          get: { responses: { 200: { description: 'OK', content: { 'application/json': { schema: {} } } } } },
        },
        '/b': {
          post: {
            requestBody: { content: { 'application/json': { schema: { $ref: `#/paths/~1a/get${schema}` } } } },
            responses: { 200: { description: 'OK', content: { 'application/json': { schema: {} } } } },
          },
        },
        '/c': {
          get: {
            responses: {
              200: {
                description: 'OK',
                content: { 'application/json': { schema: { $ref: `#/paths/~1b/post${schema}` } } },
              },
            },
          },
        },
      },
    } as OpenAPIDocument;

    expect(() => {
      OpenAPIPruner.init(definition).removePath('/a').removeOperation('/b', 'post').prune();
    }).toThrow('Cannot remove operation `POST /b` because it is referenced.');
  });

  it('refuses to remove a Path Item that another path `$ref`s', () => {
    const definition = refPathItem as OAS31Document;

    expect(() => OpenAPIPruner.init(definition).removePath('/pets').prune()).toThrow(
      'Cannot remove path `/pets` because one of its operations is referenced.',
    );

    expect(() => OpenAPIPruner.init(definition).removeOperation('/pets', 'get').prune()).toThrow(
      'Cannot remove operation `GET /pets` because it is referenced.',
    );

    expect(() => OpenAPIPruner.init(definition).removeWebhook('petCreated').prune()).toThrow(
      'Cannot remove webhook `petCreated` because one of its operations is referenced.',
    );
  });

  it('refuses to remove paths and webhooks that surviving operations still reference', () => {
    const definition = refPathWebhook as OAS31Document;

    expect(() => OpenAPIPruner.init(definition).removePath('/orders').prune()).toThrow(
      'Cannot remove path `/orders` because one of its operations is referenced.',
    );

    expect(() => OpenAPIPruner.init(definition).removeOperation('/orders', 'get').prune()).toThrow(
      'Cannot remove operation `GET /orders` because it is referenced.',
    );

    expect(() => OpenAPIPruner.init(definition).removeWebhook('orderCreated', 'post').prune()).toThrow(
      'Cannot remove operation `POST orderCreated` because it is referenced.',
    );

    expect(() => OpenAPIPruner.init(definition).removeWebhook('orderCreated').prune()).toThrow(
      'Cannot remove webhook `orderCreated` because one of its operations is referenced.',
    );
  });

  it('retains a referenced webhook Path Item unless its entire webhook is removed', async () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'Webhook path item', version: '1.0.0' },
      webhooks: {
        newPet: { $ref: '#/components/pathItems/newPet' },
      },
      components: {
        pathItems: {
          newPet: {
            post: { responses: { 200: { description: 'OK' } } },
            delete: { responses: { 200: { description: 'OK' } } },
          },
        },
      },
    } as OAS31Document;

    const pruned = OpenAPIPruner.init(definition).removeWebhook('newPet', 'post').prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();

    if (!isOpenAPI31(pruned)) {
      assert.fail('Resulting schema is not an OpenAPI 3.1 definition.');
    }

    expect(pruned.webhooks?.newPet).toStrictEqual(definition.webhooks?.newPet);
    expect(pruned.components?.pathItems?.newPet).toStrictEqual(definition.components?.pathItems?.newPet);

    const webhookPruned = OpenAPIPruner.init(definition).removeWebhook('newPet').prune();

    expect(webhookPruned).not.toHaveProperty('webhooks');
    expect(webhookPruned).not.toHaveProperty('components');
  });

  it('removes an OpenAPI 3.2 `query` operation without dropping sibling methods', () => {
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
          get: {
            operationId: 'listPets',
            responses: {
              200: {
                description: 'OK',
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/PetList' },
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
          PetList: { type: 'array', items: { type: 'string' } },
        },
      },
    } as OpenAPIDocument;

    const pruned = OpenAPIPruner.init(definition).removeOperation('/pets/search', 'query').prune();

    expect(pruned.paths).toStrictEqual({
      '/pets/search': {
        get: expect.any(Object),
      },
    });
    expect(pruned.components?.schemas).toStrictEqual({
      PetList: expect.any(Object),
    });
  });

  describe('OpenAPI 3.2 `additionalOperations`', () => {
    it('removes operations within `additionalOperations` and cleans up what they referenced', async () => {
      const pruned = OpenAPIPruner.init(additionalOperations as OpenAPIDocument)
        .removeOperation('/files/{id}', 'copy')
        .removeOperation('/files/{id}', 'LOCK')
        .removePath('/documents')
        .removeWebhook('fileCopied')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();

      expect(pruned.paths).toStrictEqual({
        '/files/{id}': {
          parameters: [{ $ref: '#/components/parameters/FileId' }],
          get: expect.any(Object),
        },
      });
      expect(pruned).not.toHaveProperty('webhooks');
      expect(pruned.components).toStrictEqual({
        parameters: { FileId: expect.any(Object) },
        responses: { File: expect.any(Object) },
        schemas: { File: expect.any(Object) },
      });
      expect(pruned.tags).toStrictEqual([{ name: 'Files' }]);
    });

    it('retains the components that surviving `additionalOperations` reference', async () => {
      const pruned = OpenAPIPruner.init(additionalOperations as OpenAPIDocument)
        .removeOperation('/files/{id}', 'get')
        .removeOperationId('lockFile')
        .removePath('/documents')
        .removeWebhook('fileCopied')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();

      expect(pruned.paths).toStrictEqual({
        '/files/{id}': {
          parameters: [{ $ref: '#/components/parameters/FileId' }],
          additionalOperations: {
            COPY: additionalOperations.paths['/files/{id}'].additionalOperations.COPY,
          },
        },
      });
      expect(pruned.components).toStrictEqual({
        parameters: { FileId: expect.any(Object), Destination: expect.any(Object) },
        responses: { Copied: expect.any(Object) },
        schemas: { File: expect.any(Object), CopyEvent: expect.any(Object) },
      });
    });

    it('retains the components that a surviving webhook `additionalOperations` entry references', async () => {
      const pruned = OpenAPIPruner.init(additionalOperations as OpenAPIDocument)
        .removePath('/files/{id}')
        .removePath('/documents')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();

      expect(pruned).not.toHaveProperty('paths');
      expect(Object.keys(pruned.webhooks?.fileCopied?.additionalOperations || {})).toStrictEqual(['NOTIFY']);
      expect(pruned.components).toStrictEqual({
        schemas: { File: expect.any(Object), CopyEvent: expect.any(Object) },
      });
    });

    it('refuses to remove an `additionalOperations` entry that is referenced', () => {
      const definition = structuredClone(additionalOperations) as OpenAPIDocument;
      definition.paths!['/documents']!.additionalOperations!.COPY.responses['201'] = {
        $ref: '#/paths/~1files~1{id}/additionalOperations/COPY/responses/201',
      };

      expect(() => {
        OpenAPIPruner.init(definition).removeOperation('/files/{id}', 'COPY').prune();
      }).toThrow('Cannot remove operation `COPY /files/{id}` because it is referenced.');
    });

    it('removes the `additionalOperations` map together with its last entry', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'Last `additionalOperations` entry', version: '1.0.0' },
        paths: {
          '/files': { get: ok, additionalOperations: { COPY: ok } },
          '/copies': { additionalOperations: { COPY: ok } },
        },
      } as OpenAPIDocument;

      const pruned = OpenAPIPruner.init(definition)
        .removeOperation('/files', 'copy')
        .removeOperation('/copies', 'copy')
        .prune();

      expect(pruned.paths).toStrictEqual({ '/files': { get: ok } });
    });

    it('removes a fixed method without touching an `additionalOperations` entry that repeats it', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: '`additionalOperations` repeating a fixed method', version: '1.0.0' },
        paths: {
          '/files': { get: ok, put: ok, additionalOperations: { GET: ok, COPY: ok } },
        },
      } as OpenAPIDocument;

      const pruned = OpenAPIPruner.init(definition).removeOperation('/files', 'get').prune();

      expect(pruned.paths).toStrictEqual({
        '/files': { put: ok, additionalOperations: { GET: ok, COPY: ok } },
      });
    });

    it('ignores `additionalOperations` on a definition that is not OpenAPI 3.2', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: '`additionalOperations` before OpenAPI 3.2', version: '1.0.0' },
        paths: {
          '/files': { get: ok, additionalOperations: { COPY: ok } },
        },
      } as OpenAPIDocument;

      const pruned = OpenAPIPruner.init(definition).removeOperation('/files', 'COPY').prune();

      expect(pruned).toStrictEqual(definition);
    });
  });

  describe('percent-encoded `$ref` pointers', () => {
    it('refuses to remove a path or operation that is referenced through a percent-encoded pointer', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Percent-encoded pointer into a path', version: '1.0.0' },
        paths: {
          '/pets/{id}': { get: respondsWith({ type: 'object' }) },
          '/owners': {
            get: respondsWith({
              $ref: '#/paths/~1pets~1%7Bid%7D/get/responses/200/content/application~1json/schema',
            }),
          },
        },
      } as OpenAPIDocument;

      expect(() => OpenAPIPruner.init(definition).removePath('/pets/{id}').prune()).toThrow(
        'Cannot remove path `/pets/{id}` because one of its operations is referenced.',
      );

      expect(() => OpenAPIPruner.init(definition).removeOperation('/pets/{id}', 'get').prune()).toThrow(
        'Cannot remove operation `GET /pets/{id}` because it is referenced.',
      );
    });

    it('refuses to remove a webhook that is referenced through a percent-encoded pointer', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Percent-encoded pointer into a webhook', version: '1.0.0' },
        paths: {
          '/pets': {
            get: respondsWith({
              $ref: '#/webhooks/pet%2Dcreated/post/responses/200/content/application~1json/schema',
            }),
          },
        },
        webhooks: {
          'pet-created': { post: respondsWith({ type: 'object' }) },
        },
      } as OpenAPIDocument;

      expect(() => OpenAPIPruner.init(definition).removeWebhook('pet-created').prune()).toThrow(
        'Cannot remove webhook `pet-created` because one of its operations is referenced.',
      );

      expect(() => OpenAPIPruner.init(definition).removeWebhook('pet-created', 'post').prune()).toThrow(
        'Cannot remove operation `POST pet-created` because it is referenced.',
      );
    });

    it('refuses to remove an `additionalOperations` entry that is referenced through a percent-encoded pointer', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'Percent-encoded pointer into `additionalOperations`', version: '1.0.0' },
        paths: {
          '/devices': { additionalOperations: { 'M-SEARCH': respondsWith({ type: 'object' }) } },
          '/pets': {
            get: respondsWith({
              $ref: '#/paths/~1devices/additionalOperations/M%2DSEARCH/responses/200/content/application~1json/schema',
            }),
          },
        },
      } as OpenAPIDocument;

      expect(() => OpenAPIPruner.init(definition).removeOperation('/devices', 'M-SEARCH').prune()).toThrow(
        'Cannot remove operation `M-SEARCH /devices` because it is referenced.',
      );
    });

    it('retains components that are only reached through a percent-encoded `$ref`', async () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Percent-encoded pointers to components', version: '1.0.0' },
        paths: {
          '/pets': { $ref: '#/components/pathItems/pet%2Ecollection' },
          '/owners': { get: respondsWith({ $ref: '#/components/schemas/Owner%2EV1' }) },
          '/extra': { get: respondsWith({ $ref: '#/components/schemas/Extra' }) },
        },
        components: {
          pathItems: {
            'pet.collection': { get: respondsWith({ $ref: '#/components/schemas/Pet' }) },
          },
          schemas: {
            'Owner.V1': { type: 'object', properties: { address: { $ref: '#/components/schemas/Address' } } },
            Address: { type: 'object' },
            Pet: { type: 'object' },
            Extra: { type: 'object' },
          },
        },
      };

      const pruned = OpenAPIPruner.init(definition as OpenAPIDocument)
        .removePath('/extra')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();

      // The `$ref`s are left as they were authored.
      expect(pruned.paths).toStrictEqual({
        '/pets': definition.paths['/pets'],
        '/owners': definition.paths['/owners'],
      });

      expect(pruned.components).toStrictEqual({
        pathItems: definition.components.pathItems,
        schemas: {
          'Owner.V1': definition.components.schemas['Owner.V1'],
          Address: definition.components.schemas.Address,
          Pet: definition.components.schemas.Pet,
        },
      });
    });

    it('matches a `$ref` with malformed percent-encoding as it is written', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Malformed percent-encoding', version: '1.0.0' },
        paths: {
          '/discounts': { get: respondsWith({ $ref: '#/components/schemas/100%' }) },
          '/extra': { get: ok },
        },
        components: {
          schemas: {
            '100%': { type: 'object' },
            Unused: { type: 'object' },
          },
        },
      };

      const pruned = OpenAPIPruner.init(definition as OpenAPIDocument)
        .removePath('/extra')
        .prune();

      expect(pruned.components).toStrictEqual({ schemas: { '100%': { type: 'object' } } });
    });
  });

  describe('Path Items that are a `$ref`', () => {
    const petCollection = {
      get: { operationId: 'listPets', tags: ['internal'], ...ok },
      put: { operationId: 'replacePets', ...ok },
    };

    it('leaves an operation behind a `$ref` in place when it is removed by operation ID or tag', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Operations behind a Path Item `$ref`', version: '1.0.0' },
        paths: {
          '/pets': { $ref: '#/components/pathItems/petCollection' },
          '/store/pets': { $ref: '#/components/pathItems/petCollection' },
        },
        components: { pathItems: { petCollection } },
      } as OpenAPIDocument;

      expect(OpenAPIPruner.init(definition).removeOperationId('listPets').prune()).toStrictEqual(definition);
      expect(OpenAPIPruner.init(definition).removeTag('internal').prune()).toStrictEqual(definition);
    });

    describe('given operations that are declared next to a `$ref`', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Operations declared next to a Path Item `$ref`', version: '1.0.0' },
        tags: [{ name: 'local' }],
        paths: {
          '/pets': {
            $ref: '#/components/pathItems/petCollection',
            delete: {
              operationId: 'deletePets',
              tags: ['local'],
              ...respondsWith({ $ref: '#/components/schemas/Deleted' }),
            },
          },
        },
        webhooks: {
          petEvent: {
            $ref: '#/components/pathItems/petCollection',
            post: {
              operationId: 'petCreated',
              tags: ['local'],
              ...respondsWith({ $ref: '#/components/schemas/Created' }),
            },
          },
        },
        components: {
          pathItems: {
            petCollection: { get: ok },
          },
          schemas: {
            Deleted: { type: 'object' },
            Created: { type: 'object' },
          },
        },
      } as OpenAPIDocument;

      it.each([
        ['by path and method', (instance: OpenAPIPruner) => instance.removeOperation('/pets', 'delete')],
        ['by webhook and method', (instance: OpenAPIPruner) => instance.removeWebhook('petEvent', 'post')],
        [
          'by operation ID',
          (instance: OpenAPIPruner) => instance.removeOperationId('deletePets').removeOperationId('petCreated'),
        ],
        ['by tag', (instance: OpenAPIPruner) => instance.removeTag('local')],
      ])('leaves them, and what they reference, in place when they are removed %s', async (_, select) => {
        const pruned = select(OpenAPIPruner.init(definition)).prune();

        await expect(pruned).toBeAValidOpenAPIDefinition();
        expect(pruned).toStrictEqual(definition);
      });

      it('leaves an operation in place when it is removed through the path that the `$ref` points to', () => {
        const pathToPath = refPathItemLocalOperations as OAS31Document;

        // `/pets` is a `$ref` to `/shared`, which is where `post` is declared.
        const pruned = OpenAPIPruner.init(pathToPath).removeOperation('/pets', 'post').prune();

        expect(pruned.paths).toStrictEqual(pathToPath.paths);
      });
    });

    it('follows a chain of `$ref`s when a whole path is removed', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Chain of Path Item `$ref`s', version: '1.0.0' },
        paths: {
          '/pets': { $ref: '#/components/pathItems/alias' },
          '/extra': { get: ok },
        },
        components: {
          pathItems: {
            alias: { $ref: '#/components/pathItems/petCollection' },
            petCollection,
          },
        },
      } as OpenAPIDocument;

      expect(OpenAPIPruner.init(definition).removeOperation('/pets', 'get').prune()).toStrictEqual(definition);
      expect(OpenAPIPruner.init(definition).removePath('/extra').prune()).toStrictEqual({
        ...definition,
        paths: { '/pets': { $ref: '#/components/pathItems/alias' } },
      });

      const pruned = OpenAPIPruner.init(definition).removePath('/pets').prune();

      expect(pruned.paths).toStrictEqual({ '/extra': { get: ok } });
      expect(pruned).not.toHaveProperty('components');
    });

    it('leaves the target in place when a path that `$ref`s another path is removed', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Path Item `$ref` to another path', version: '1.0.0' },
        paths: {
          '/pets': { $ref: '#/paths/~1animals' },
          '/animals': petCollection,
        },
      } as OpenAPIDocument;

      expect(OpenAPIPruner.init(definition).removeOperation('/pets', 'get').prune()).toStrictEqual(definition);
      expect(OpenAPIPruner.init(definition).removePath('/pets').prune().paths).toStrictEqual({
        '/animals': petCollection,
      });
    });

    describe.each([
      ['does not exist', '#/components/pathItems/unknown'],
      ['is external', './path-items.json#/petCollection'],
      ['is empty', ''],
      ['points back to itself', '#/paths/~1pets'],
      ['points at an object prototype', '#/__proto__'],
      ['does not point at a Path Item', '#/info/title'],
    ])('given a `$ref` that %s', (_, $ref) => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Path Item `$ref` that cannot be followed', version: '1.0.0' },
        paths: {
          '/pets': { $ref, get: ok },
          '/extra': { get: ok },
        },
      } as OpenAPIDocument;

      it('leaves the Path Item in place when one of its operations is removed', () => {
        expect(OpenAPIPruner.init(definition).removeOperation('/pets', 'get').prune()).toStrictEqual(definition);
      });

      it('leaves the Path Item in place when another path is removed', () => {
        expect(OpenAPIPruner.init(definition).removePath('/extra').prune().paths).toStrictEqual({
          '/pets': { $ref, get: ok },
        });
      });

      it('removes the Path Item when the whole path is removed', () => {
        expect(OpenAPIPruner.init(definition).removePath('/pets').prune().paths).toStrictEqual({
          '/extra': { get: ok },
        });
      });
    });

    it('handles Path Items that `$ref` each other', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Circular Path Item `$ref`s', version: '1.0.0' },
        paths: {
          '/pets': { $ref: '#/paths/~1animals' },
          '/animals': { $ref: '#/paths/~1pets' },
          '/extra': { get: ok },
        },
      } as OpenAPIDocument;

      expect(OpenAPIPruner.init(definition).removeOperation('/pets', 'get').prune()).toStrictEqual(definition);
      expect(OpenAPIPruner.init(definition).removePath('/extra').prune().paths).toStrictEqual({
        '/pets': { $ref: '#/paths/~1animals' },
        '/animals': { $ref: '#/paths/~1pets' },
      });

      expect(() => OpenAPIPruner.init(definition).removePath('/pets').prune()).toThrow(
        'Cannot remove path `/pets` because one of its operations is referenced.',
      );
    });

    it('does not remove anything from what a `$ref` to something other than a Path Item points at', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Path Item `$ref` to a schema', version: '1.0.0' },
        paths: {
          '/flags': { $ref: '#/components/schemas/Flags/properties' },
          '/extra': { get: ok },
        },
        components: {
          schemas: {
            Flags: { type: 'object', properties: { delete: { type: 'boolean' }, name: { type: 'string' } } },
          },
        },
      } as OpenAPIDocument;

      expect(OpenAPIPruner.init(definition).removeOperation('/flags', 'delete').prune()).toStrictEqual(definition);
    });

    it('does not reach an object prototype through a `$ref` or a name', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'Prototype pointers and names', version: '1.0.0' },
        paths: {
          '/pets': { $ref: '#/__proto__' },
          '/animals': { $ref: '#/constructor/prototype' },
          '/extra': { get: ok },
        },
      } as OpenAPIDocument;

      // `trace` is a fixed method, so if a `$ref` could reach `Object.prototype` this would be
      // found there as an operation. It is only in place while the definition is pruned.
      // oxlint-disable-next-line no-extend-native -- This is what a polluted prototype looks like.
      Object.defineProperty(Object.prototype, 'trace', { value: ok, configurable: true, enumerable: true });

      let pruned: OpenAPIDocument;
      let isStillDefined: boolean;
      try {
        pruned = OpenAPIPruner.init(definition)
          .removeOperation('/pets', 'trace')
          .removeOperation('/extra', 'constructor')
          .removePath('/animals')
          .removePath('constructor')
          .removePath('__proto__')
          .prune();

        isStillDefined = Object.hasOwn(Object.prototype, 'trace');
      } finally {
        delete (Object.prototype as { trace?: unknown }).trace;
      }

      expect(isStillDefined).toBe(true);
      expect(pruned.paths).toStrictEqual({
        '/pets': { $ref: '#/__proto__' },
        '/extra': { get: ok },
      });
    });
  });

  it('leaves a link to a removed operation as it is', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'Links to a removed operation', version: '1.0.0' },
      paths: {
        '/pets': { get: { operationId: 'listPets', ...ok } },
        '/owners': {
          get: {
            responses: {
              200: {
                description: 'OK',
                links: {
                  byOperationId: { operationId: 'listPets' },
                  byOperationRef: { operationRef: '#/paths/~1pets/get' },
                },
              },
            },
          },
        },
      },
    } as OpenAPIDocument;

    const pruned = OpenAPIPruner.init(definition).removePath('/pets').prune();

    expect(pruned.paths).toStrictEqual({ '/owners': definition.paths?.['/owners'] });
  });

  it('removes every path whose name matches when paths only differ by casing', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'Paths that only differ by casing', version: '1.0.0' },
      paths: {
        '/Pets': { get: ok },
        '/pets': { get: ok },
        '/owners': { get: ok },
      },
    } as OpenAPIDocument;

    expect(OpenAPIPruner.init(definition).removePath('/pets').prune().paths).toStrictEqual({
      '/owners': { get: ok },
    });
  });

  it('prunes a definition that is frozen', () => {
    const deepFreeze = <T extends object>(value: T): T => {
      Object.values(value).forEach(child => {
        if (child && typeof child === 'object') {
          deepFreeze(child);
        }
      });

      return Object.freeze(value);
    };

    const definition = deepFreeze(structuredClone(pruner)) as OpenAPIDocument;
    const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

    expect(pruned.paths).not.toHaveProperty('/admin');
    expect(definition.paths).toHaveProperty('/admin');
  });
});
