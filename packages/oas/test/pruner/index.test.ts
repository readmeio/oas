import type { OAS31Document, OpenAPIDocument } from '../../src/types.js';

import webhooks from '@readme/oas-examples/3.1/json/webhooks.json' with { type: 'json' };
import openapi32Features from '@readme/oas-examples/3.2/json/openapi32-features.json' with { type: 'json' };
import tagGrouping from '@readme/oas-examples/3.2/json/tag-grouping.json' with { type: 'json' };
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

function petDefinition(discriminator: Record<string, unknown>, openapi: string = '3.1.0') {
  return {
    openapi,
    info: { title: 'Discriminator', version: '1.0.0' },
    paths: {
      '/pets': { get: respondsWith({ $ref: '#/components/schemas/Pet' }) },
      '/admin': { get: ok },
    },
    components: {
      schemas: {
        Pet: {
          oneOf: [{ $ref: '#/components/schemas/Cat' }],
          discriminator: { propertyName: 'kind', ...discriminator },
        },
        Cat: { type: 'object' },
        Dog: { type: 'object' },
        Unused: { type: 'object' },
      },
    },
  } as OpenAPIDocument;
}

function searchDefinition() {
  return {
    openapi: '3.2.0',
    info: { title: '`query` operations', version: '1.0.0' },
    tags: [{ name: 'pets' }, { name: 'search' }],
    paths: {
      '/pets': {
        get: { tags: ['pets'], ...ok },
        query: {
          operationId: 'searchPets',
          tags: ['search'],
          ...respondsWith({ $ref: '#/components/schemas/PetSearch' }),
        },
      },
    },
    webhooks: {
      petSearched: { post: ok, query: ok },
    },
    components: { schemas: { PetSearch: { type: 'object' } } },
  } as OpenAPIDocument;
}

function tagDefinition(openapi: string = '3.2.0') {
  return {
    openapi,
    info: { title: 'Tag hierarchy', version: '1.0.0' },
    tags: [
      { name: 'animals', kind: 'nav' },
      { name: 'pets', parent: 'animals' },
      { name: 'cats', parent: 'pets' },
      { name: 'admin' },
    ],
    paths: {
      '/cats': { get: { tags: ['cats'], ...ok } },
      '/pets': { get: { tags: ['pets'], ...ok } },
      '/admin': { get: { tags: ['admin'], ...ok } },
    },
  } as OpenAPIDocument;
}

function selfDefinition($ref: string, $self: string = 'https://example.com/apis/openapi.json') {
  return {
    openapi: '3.2.0',
    $self,
    info: { title: '`$self`', version: '1.0.0' },
    paths: {
      '/pets': { get: respondsWith({ $ref: '#/components/schemas/Pet' }) },
      '/cats': { get: respondsWith({ $ref }) },
      '/admin': { get: ok },
    },
    components: {
      schemas: {
        Pet: { type: 'object' },
        Cat: { type: 'object' },
        Unused: { type: 'object' },
      },
    },
  } as OpenAPIDocument;
}

describe('OpenAPIPruner', () => {
  it('removes paths and operations together with dependencies that are no longer reachable', async () => {
    const definition = structuredClone(pruner);
    Object.assign(definition.paths, { 'x-defaults': { get: { tags: 'public' } } });
    const original = structuredClone(definition);

    const pruned = OpenAPIPruner.init(definition as OpenAPIDocument)
      .removeOperation('/PETS', 'POST')
      .removePath('/ADMIN')
      .removeOperation('/admin', 'get')
      .prune();

    await expect(pruned).toBeAValidOpenAPIDefinition();
    expect(pruned.paths).toStrictEqual({
      'x-defaults': { get: { tags: 'public' } },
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

    expect(webhookPruned.webhooks).toStrictEqual({});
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

    expect(webhookPruned.webhooks).toStrictEqual({});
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

  describe('security schemes and tags that are used behind a Path Item `$ref`', () => {
    const petAuth = { type: 'http', scheme: 'bearer' };
    const getPet = { tags: ['pets'], security: [{ petAuth: [] }], ...ok };
    const pets = { $ref: '#/components/pathItems/pets' };

    function definitionOf({ pathItems, paths, ...rest }: Record<string, object>, openapi: string = '3.1.0') {
      return {
        openapi,
        info: { title: 'Path Item `$ref`', version: '1.0.0' },
        tags: [{ name: 'pets' }, { name: 'admin' }, { name: 'unused' }],
        paths: { ...paths, '/admin': { get: { tags: ['admin'], ...ok } } },
        ...rest,
        components: {
          ...(pathItems && { pathItems }),
          securitySchemes: { petAuth, unused: petAuth },
        },
      } as OpenAPIDocument;
    }

    it.each<[string, Record<string, object>]>([
      ['a Path Item component', { paths: { '/pets': pets }, pathItems: { pets: { get: getPet } } }],
      [
        'a Path Item component that is a `$ref` to another',
        {
          paths: { '/pets': pets },
          pathItems: { pets: { $ref: '#/components/pathItems/shared' }, shared: { get: getPet } },
        },
      ],
      [
        'Path Item components that `$ref` each other',
        {
          paths: { '/pets': pets },
          pathItems: { pets: { $ref: '#/components/pathItems/shared', get: getPet }, shared: pets },
        },
      ],
      [
        'a Path Item that is not a component',
        { paths: { '/pets': { $ref: '#/x-path-items/pets' } }, 'x-path-items': { pets: { get: getPet } } },
      ],
      ['another path', { paths: { '/pets': { $ref: '#/paths/~1shared' }, '/shared': { get: getPet } } }],
      ['a Path Item component, from a webhook', { webhooks: { newPet: pets }, pathItems: { pets: { post: getPet } } }],
      [
        'a Path Item component, from a callback',
        {
          paths: { '/pets': { post: { ...ok, callbacks: { created: { '{$request.body#/url}': pets } } } } },
          pathItems: { pets: { post: getPet } },
        },
      ],
    ])('retains them when the `$ref` is to %s', (_, definition) => {
      const pruned = OpenAPIPruner.init(definitionOf(definition)).removePath('/admin').prune();

      expect(pruned.components?.securitySchemes).toStrictEqual({ petAuth });
      expect(pruned.tags).toStrictEqual([{ name: 'pets' }]);
    });

    it('retains them for an OpenAPI 3.2 `additionalOperations` entry', async () => {
      const definition = definitionOf(
        { paths: { '/pets': pets }, pathItems: { pets: { additionalOperations: { COPY: getPet } } } },
        '3.2.0',
      );

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.components?.securitySchemes).toStrictEqual({ petAuth });
      expect(pruned.tags).toStrictEqual([{ name: 'pets' }]);
    });

    it('retains a tag that is removed when an operation behind a `$ref` still has it', async () => {
      const definition = definitionOf({ paths: { '/pets': pets }, pathItems: { pets: { get: getPet } } });

      const pruned = OpenAPIPruner.init(definition).removeTag('pets').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.paths?.['/pets']).toStrictEqual(pets);
      expect(pruned.components).toStrictEqual({ pathItems: { pets: { get: getPet } }, securitySchemes: { petAuth } });
      expect(pruned.tags).toStrictEqual([{ name: 'pets' }, { name: 'admin' }]);
    });

    it('retains the security scheme that a retained security scheme is a `$ref` to', async () => {
      const definition = definitionOf({ paths: { '/pets': pets }, pathItems: { pets: { get: getPet } } });
      definition.components!.securitySchemes = {
        petAuth: { $ref: '#/components/securitySchemes/sharedAuth' },
        sharedAuth: { $ref: '#/components/securitySchemes/bearerAuth' },
        bearerAuth: petAuth,
        unused: petAuth,
      };

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(Object.keys(pruned.components?.securitySchemes || {})).toStrictEqual([
        'petAuth',
        'sharedAuth',
        'bearerAuth',
      ]);
    });

    it('removes them together with the path that `$ref`s the Path Item', () => {
      const definition = definitionOf({ paths: { '/pets': pets }, pathItems: { pets: { get: getPet } } });

      const pruned = OpenAPIPruner.init(definition).removePath('/pets').prune();

      expect(pruned).not.toHaveProperty('components');
      expect(pruned.tags).toStrictEqual([{ name: 'admin' }]);
    });

    it('does not retain them for a Paths Object extension that is a `$ref`', () => {
      const definition = definitionOf({
        paths: { '/pets': { get: ok }, 'x-defaults': pets },
        pathItems: { pets: { get: getPet } },
      });

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(Object.keys(pruned.paths || {})).toStrictEqual(['/pets', 'x-defaults']);
      expect(pruned).not.toHaveProperty('components');
      expect(pruned).not.toHaveProperty('tags');
    });

    it('does not retain them for a Path Item component that nothing references', () => {
      const definition = definitionOf({ paths: { '/pets': { get: ok } }, pathItems: { pets: { get: getPet } } });

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(pruned).not.toHaveProperty('components');
      expect(pruned).not.toHaveProperty('tags');
    });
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
    expect(pruned.components?.securitySchemes).toStrictEqual(definition.components?.securitySchemes);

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

    expect(webhookPruned.webhooks).toStrictEqual({});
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

  describe('security schemes and tags that are used by a callback operation', () => {
    const petAuth = { type: 'http', scheme: 'bearer' };
    const url = '{$request.query.url}';
    const notify = { tags: ['events'], security: [{ petAuth: [] }], ...ok };
    const created = { $ref: '#/components/callbacks/created' };
    const createPet = { post: { ...ok, callbacks: { created } } };

    function definitionOf({ components, paths, ...rest }: Record<string, object>, openapi: string = '3.1.0') {
      return {
        openapi,
        info: { title: 'Callbacks', version: '1.0.0' },
        tags: [{ name: 'events' }, { name: 'admin' }, { name: 'unused' }],
        paths: { ...paths, '/admin': { get: { tags: ['admin'], ...ok } } },
        ...rest,
        components: { ...components, securitySchemes: { petAuth, unused: petAuth } },
      } as OpenAPIDocument;
    }

    it.each<[string, Record<string, object>]>([
      [
        'is written inline',
        { paths: { '/pets': { post: { ...ok, callbacks: { created: { [url]: { post: notify } } } } } } },
      ],
      [
        'is a component',
        { paths: { '/pets': createPet }, components: { callbacks: { created: { [url]: { post: notify } } } } },
      ],
      [
        'is a component that is a `$ref` to another',
        {
          paths: { '/pets': createPet },
          components: {
            callbacks: { created: { $ref: '#/components/callbacks/shared' }, shared: { [url]: { post: notify } } },
          },
        },
      ],
      [
        'is a component that is only referenced in part',
        {
          paths: {
            '/pets': {
              get: { responses: { 200: { $ref: `#/components/callbacks/created/${url}/post/responses/200` } } },
            },
          },
          components: { callbacks: { created: { [url]: { post: notify } } } },
        },
      ],
      [
        'is on a webhook operation',
        { webhooks: { newPet: createPet }, components: { callbacks: { created: { [url]: { post: notify } } } } },
      ],
      [
        'is on an operation that is declared next to a Path Item `$ref`',
        {
          paths: { '/pets': { $ref: '#/components/pathItems/pets', ...createPet } },
          components: { callbacks: { created: { [url]: { post: notify } } }, pathItems: { pets: { get: ok } } },
        },
      ],
      [
        'is on an operation that is behind a Path Item `$ref`',
        {
          paths: { '/pets': { $ref: '#/components/pathItems/pets' } },
          components: { callbacks: { created: { [url]: { post: notify } } }, pathItems: { pets: createPet } },
        },
      ],
      [
        'is on an operation that is behind Path Items that `$ref` each other',
        {
          webhooks: { newPet: { $ref: '#/components/pathItems/pets' } },
          components: {
            callbacks: { created: { [url]: { post: notify } } },
            pathItems: {
              pets: { $ref: '#/components/pathItems/shared' },
              shared: { $ref: '#/components/pathItems/pets', ...createPet },
            },
          },
        },
      ],
      [
        'is on an operation of a Path Item component that is only referenced in part',
        {
          paths: {
            '/pets': { get: { responses: { 200: { $ref: '#/components/pathItems/pets/get/responses/200' } } } },
          },
          components: {
            pathItems: {
              pets: { get: ok, post: { ...ok, callbacks: { created: { [url]: { post: notify } } } } },
            },
          },
        },
      ],
      [
        'is within another callback',
        {
          paths: { '/pets': createPet },
          components: {
            callbacks: {
              created: { [url]: { post: { ...ok, callbacks: { delivered: { [url]: { post: notify } } } } } },
            },
          },
        },
      ],
      [
        'has an operation with that same callback',
        {
          paths: { '/pets': createPet },
          components: { callbacks: { created: { [url]: { post: { ...notify, callbacks: { created } } } } } },
        },
      ],
      [
        'has a Path Item that is a `$ref`',
        {
          paths: { '/pets': createPet },
          components: {
            callbacks: { created: { [url]: { $ref: '#/components/pathItems/notify' } } },
            pathItems: { notify: { post: notify } },
          },
        },
      ],
      [
        'has a Path Item with an operation that is declared next to a `$ref`',
        {
          paths: { '/pets': createPet },
          components: {
            callbacks: { created: { [url]: { $ref: '#/components/pathItems/notify', post: notify } } },
            pathItems: { notify: { $ref: '#/components/pathItems/notify' } },
          },
        },
      ],
    ])('retains them when the callback %s', (_, definition) => {
      const pruned = OpenAPIPruner.init(definitionOf(definition)).removePath('/admin').prune();

      expect(pruned.components?.securitySchemes).toStrictEqual({ petAuth });
      expect(pruned.tags).toStrictEqual([{ name: 'events' }]);
    });

    it('retains them for OpenAPI 3.2 `additionalOperations`', async () => {
      const definition = definitionOf(
        {
          paths: {
            '/pets': {
              additionalOperations: {
                COPY: { ...ok, callbacks: { copied: { [url]: { additionalOperations: { NOTIFY: notify } } } } },
              },
            },
          },
        },
        '3.2.0',
      );

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.components?.securitySchemes).toStrictEqual({ petAuth });
      expect(pruned.tags).toStrictEqual([{ name: 'events' }]);
    });

    it('retains a tag that is removed when a callback operation still has it', async () => {
      const definition = definitionOf({
        paths: { '/pets': createPet, '/events': { get: { tags: ['events'], ...ok } } },
        components: { callbacks: { created: { [url]: { post: notify } } } },
      });

      const pruned = OpenAPIPruner.init(definition).removeTag('events').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(Object.keys(pruned.paths || {})).toStrictEqual(['/pets', '/admin']);
      expect(pruned.components).toStrictEqual({
        callbacks: { created: { [url]: { post: notify } } },
        securitySchemes: { petAuth },
      });
      expect(pruned.tags).toStrictEqual([{ name: 'events' }, { name: 'admin' }]);
    });

    it('retains the security scheme that a retained security scheme is a `$ref` to', async () => {
      const definition = definitionOf({
        paths: { '/pets': createPet },
        components: { callbacks: { created: { [url]: { post: notify } } } },
      });
      definition.components!.securitySchemes = {
        petAuth: { $ref: '#/components/securitySchemes/sharedAuth' },
        sharedAuth: { $ref: '#/components/securitySchemes/bearerAuth' },
        bearerAuth: petAuth,
        unused: petAuth,
      };

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(Object.keys(pruned.components?.securitySchemes || {})).toStrictEqual([
        'petAuth',
        'sharedAuth',
        'bearerAuth',
      ]);
    });

    it('removes them together with the operation that has the callback', () => {
      const definition = definitionOf({
        paths: { '/pets': { ...createPet, get: ok } },
        components: { callbacks: { created: { [url]: { post: notify } } } },
      });

      const pruned = OpenAPIPruner.init(definition).removeOperation('/pets', 'post').prune();

      expect(pruned.paths?.['/pets']).toStrictEqual({ get: ok });
      expect(pruned).not.toHaveProperty('components');
      expect(pruned.tags).toStrictEqual([{ name: 'admin' }]);
    });

    it('does not retain them for a Paths Object extension', () => {
      const definition = definitionOf({
        paths: {
          '/pets': { get: ok },
          'x-defaults': { post: { ...ok, callbacks: { created: { [url]: { post: notify } } } } },
        },
      });

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(Object.keys(pruned.paths || {})).toStrictEqual(['/pets', 'x-defaults']);
      expect(pruned).not.toHaveProperty('components');
      expect(pruned).not.toHaveProperty('tags');
    });

    it('does not retain them for a callback component that nothing references', () => {
      const definition = definitionOf({
        paths: { '/pets': { get: ok } },
        components: { callbacks: { created: { [url]: { post: notify } } } },
      });

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(pruned).not.toHaveProperty('components');
      expect(pruned).not.toHaveProperty('tags');
    });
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

    expect(webhookPruned.webhooks).toStrictEqual({});
    expect(webhookPruned).not.toHaveProperty('components');
  });

  it('returns an empty paths object when every path and webhook is removed', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'Paths and webhooks', version: '1.0.0' },
      paths: { '/pets': { get: ok } },
      webhooks: { newPet: { post: ok } },
    } as OpenAPIDocument;

    const pruned = OpenAPIPruner.init(definition).removePath('/pets').removeWebhook('newPet').prune();

    expect(pruned.paths).toStrictEqual({});
    expect(pruned).not.toHaveProperty('webhooks');
  });

  describe('`$ref`s that do not point into the definition', () => {
    it.each([
      ['another document', 'https://example.com/schemas/pet.json'],
      ['a relative file', 'schemas/pet.json#/Pet'],
      ['a `$anchor`', '#pet'],
    ])('leaves a `$ref` to %s as it is', (_, $ref) => {
      const pets = { get: respondsWith({ $ref }) };
      const definition = {
        openapi: '3.1.0',
        info: { title: 'External `$ref`', version: '1.0.0' },
        paths: {
          '/pets': pets,
          '/admin': { get: respondsWith({ $ref: '#/components/schemas/Admin' }) },
        },
        components: { schemas: { Admin: { type: 'object' } } },
      } as OpenAPIDocument;

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(pruned.paths).toStrictEqual({ '/pets': pets });
      expect(pruned).not.toHaveProperty('components');
    });

    it('leaves a Path Item that is a `$ref` to another document as it is', () => {
      const definition = {
        openapi: '3.1.0',
        info: { title: 'External Path Item `$ref`', version: '1.0.0' },
        paths: {
          '/pets': { $ref: 'paths/pets.json' },
          '/admin': { get: ok },
        },
        webhooks: {
          newPet: { $ref: 'https://example.com/webhooks/new-pet.json' },
        },
      } as OpenAPIDocument;

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(pruned.paths).toStrictEqual({ '/pets': { $ref: 'paths/pets.json' } });
      expect(pruned.webhooks).toStrictEqual({ newPet: { $ref: 'https://example.com/webhooks/new-pet.json' } });
    });
  });

  describe('schemas that a discriminator names', () => {
    it.each([
      ['a schema name', 'Dog'],
      ['a URI reference', '#/components/schemas/Dog'],
    ])('retains a schema that `mapping` identifies by %s', async (_, dog) => {
      const pruned = OpenAPIPruner.init(petDefinition({ mapping: { dog } }))
        .removePath('/admin')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Pet', 'Cat', 'Dog']);
    });

    it.each([
      ['a schema name', 'Dog'],
      ['a URI reference', '#/components/schemas/Dog'],
    ])('retains a schema that an OpenAPI 3.2 `defaultMapping` identifies by %s', async (_, defaultMapping) => {
      const pruned = OpenAPIPruner.init(petDefinition({ defaultMapping }, '3.2.0')).removePath('/admin').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Pet', 'Cat', 'Dog']);
    });

    it('retains a schema that is only named by a discriminator within an operation', () => {
      const definition = petDefinition({});
      definition.paths!['/pets'] = {
        get: respondsWith({
          oneOf: [{ $ref: '#/components/schemas/Cat' }],
          discriminator: { propertyName: 'kind', mapping: { dog: 'Dog' } },
        }),
      };

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Cat', 'Dog']);
    });

    it('removes the schemas that a discriminator names once the discriminator itself is removed', () => {
      const pruned = OpenAPIPruner.init(petDefinition({ mapping: { dog: 'Dog' }, defaultMapping: 'Dog' }, '3.2.0'))
        .removePath('/pets')
        .prune();

      expect(pruned).not.toHaveProperty('components');
    });

    it('ignores `defaultMapping` on a definition that is not OpenAPI 3.2', () => {
      const pruned = OpenAPIPruner.init(petDefinition({ defaultMapping: 'Dog' }))
        .removePath('/admin')
        .prune();

      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Pet', 'Cat']);
    });

    it('does not treat a `discriminator` key without a `propertyName` as a discriminator', () => {
      const definition = petDefinition({});
      definition.components!.schemas!.Pet = {
        type: 'object',
        example: { discriminator: { mapping: { dog: 'Dog' } } },
      };

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Pet']);
    });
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

  describe('OpenAPI 3.2 `query` operations', () => {
    it.each<[string, (instance: OpenAPIPruner) => OpenAPIPruner]>([
      ['an operation ID', instance => instance.removeOperationId('searchPets')],
      ['a tag', instance => instance.removeTag('search')],
    ])('removes a `query` operation by %s', async (_, remove) => {
      const pruned = remove(OpenAPIPruner.init(searchDefinition())).prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.paths).toStrictEqual({ '/pets': { get: { tags: ['pets'], ...ok } } });
      expect(pruned.tags).toStrictEqual([{ name: 'pets' }]);
      expect(pruned).not.toHaveProperty('components');
    });

    it('removes a `query` operation from a webhook', () => {
      const pruned = OpenAPIPruner.init(searchDefinition()).removeWebhook('petSearched', 'QUERY').prune();

      expect(pruned.webhooks).toStrictEqual({ petSearched: { post: ok } });
    });

    it('refuses to remove a `query` operation that is referenced', () => {
      const definition = searchDefinition();
      definition.paths!['/cats'] = {
        get: respondsWith({ $ref: '#/paths/~1pets/query/responses/200/content/application~1json/schema' }),
      };

      expect(() => {
        OpenAPIPruner.init(definition).removeOperation('/pets', 'query').prune();
      }).toThrow('Cannot remove operation `QUERY /pets` because it is referenced.');
    });
  });

  describe('OpenAPI 3.2 tag hierarchies', () => {
    it('retains every ancestor of a tag that is still in use', async () => {
      const pruned = OpenAPIPruner.init(tagDefinition()).removePath('/pets').removePath('/admin').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.tags).toStrictEqual([
        { name: 'animals', kind: 'nav' },
        { name: 'pets', parent: 'animals' },
        { name: 'cats', parent: 'pets' },
      ]);
    });

    it('removes a parent tag once neither it nor its children are in use', () => {
      const pruned = OpenAPIPruner.init(tagDefinition()).removePath('/cats').removePath('/pets').prune();

      expect(pruned.tags).toStrictEqual([{ name: 'admin' }]);
    });

    it('does not remove operations that are tagged with a child of the removed tag', () => {
      const pruned = OpenAPIPruner.init(tagDefinition()).removeTag('pets').prune();

      expect(Object.keys(pruned.paths || {})).toStrictEqual(['/cats', '/admin']);
      expect(pruned.tags).toStrictEqual(tagDefinition().tags);
    });

    it('retains the parents of the tags that remain in the tag grouping example', async () => {
      const pruned = OpenAPIPruner.init(tagGrouping as OpenAPIDocument)
        .removeTag('public')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(Object.keys(pruned.paths || {})).toStrictEqual([
        '/books',
        '/wholesale/orders',
        '/account/billing/invoices',
      ]);
      expect(pruned.tags?.map(tag => tag.name)).toStrictEqual([
        'storefront',
        'catalog',
        'books',
        'checkout',
        'orders',
        'account',
        'billing',
        'partner',
        'wholesale',
        'internal',
      ]);
    });

    it('handles tags that name each other as their parent', () => {
      const definition = tagDefinition();
      definition.tags = [{ name: 'cats', parent: 'pets' }, { name: 'pets', parent: 'cats' }, { name: 'admin' }];

      const pruned = OpenAPIPruner.init(definition).removePath('/pets').removePath('/admin').prune();

      expect(pruned.tags).toStrictEqual([
        { name: 'cats', parent: 'pets' },
        { name: 'pets', parent: 'cats' },
      ]);
    });

    it('ignores `parent` on a definition that is not OpenAPI 3.2', () => {
      const pruned = OpenAPIPruner.init(tagDefinition('3.1.0')).removePath('/pets').removePath('/admin').prune();

      expect(pruned.tags).toStrictEqual([{ name: 'cats', parent: 'pets' }]);
    });
  });

  describe('OpenAPI 3.2 security requirements that are a URI', () => {
    const petAuth = { type: 'http', scheme: 'bearer' };
    const unused = { type: 'http', scheme: 'basic' };

    function securedDefinition(requirement: string, openapi: string = '3.2.0') {
      return {
        openapi,
        info: { title: 'Security requirement by URI', version: '1.0.0' },
        paths: {
          '/pets': { get: { security: [{ [requirement]: [] }], ...ok } },
          '/admin': { get: ok },
        },
        components: { securitySchemes: { petAuth, unused } },
      } as OpenAPIDocument;
    }

    it('retains a security scheme that an operation requires by URI', async () => {
      const pruned = OpenAPIPruner.init(securedDefinition('#/components/securitySchemes/petAuth'))
        .removePath('/admin')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.components).toStrictEqual({ securitySchemes: { petAuth } });
    });

    it('retains a security scheme that the definition requires by URI', () => {
      const definition = securedDefinition('petAuth');
      definition.security = [{ '#/components/securitySchemes/unused': [] }];

      const pruned = OpenAPIPruner.init(definition).removePath('/pets').prune();

      expect(pruned.components).toStrictEqual({ securitySchemes: { unused } });
    });

    it('removes a security scheme once the operation that requires it by URI is removed', () => {
      const pruned = OpenAPIPruner.init(securedDefinition('#/components/securitySchemes/petAuth'))
        .removePath('/pets')
        .prune();

      expect(pruned).not.toHaveProperty('components');
    });

    it('treats a requirement that is the name of a security scheme as that name', () => {
      const definition = securedDefinition('#/components/securitySchemes/petAuth');
      definition.components!.securitySchemes!['#/components/securitySchemes/petAuth'] = unused;

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(pruned.components).toStrictEqual({
        securitySchemes: { '#/components/securitySchemes/petAuth': unused },
      });
    });

    it('ignores a URI on a definition that is not OpenAPI 3.2', () => {
      const pruned = OpenAPIPruner.init(securedDefinition('#/components/securitySchemes/petAuth', '3.1.0'))
        .removePath('/admin')
        .prune();

      expect(pruned).not.toHaveProperty('components');
    });
  });

  describe('OpenAPI 3.2 `$self`', () => {
    it.each([
      ['its full URI', 'https://example.com/apis/openapi.json#/components/schemas/Cat'],
      ['a relative URI', 'openapi.json#/components/schemas/Cat'],
      ['an absolute path', '/apis/openapi.json#/components/schemas/Cat'],
    ])('retains a component that is referenced through `$self` by %s', (_, $ref) => {
      const pruned = OpenAPIPruner.init(selfDefinition($ref)).removePath('/admin').prune();

      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Pet', 'Cat']);
    });

    it('retains a component that is referenced through a `$self` that is relative', () => {
      const pruned = OpenAPIPruner.init(selfDefinition('openapi.json#/components/schemas/Cat', '/apis/openapi.json'))
        .removePath('/admin')
        .prune();

      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Pet', 'Cat']);
    });

    it('refuses to remove an operation that is referenced through `$self`', () => {
      const definition = selfDefinition(
        'https://example.com/apis/openapi.json#/paths/~1pets/get/responses/200/content/application~1json/schema',
      );

      expect(() => {
        OpenAPIPruner.init(definition).removePath('/pets').prune();
      }).toThrow('Cannot remove path `/pets` because one of its operations is referenced.');
    });

    it('retains a security scheme and a discriminator schema that are identified through `$self`', () => {
      const definition = selfDefinition('#/components/schemas/Cat');
      definition.components!.schemas!.Cat = {
        oneOf: [{ $ref: '#/components/schemas/Pet' }],
        discriminator: {
          propertyName: 'kind',
          defaultMapping: 'https://example.com/apis/openapi.json#/components/schemas/Unused',
        },
      };
      definition.components!.securitySchemes = { petAuth: { type: 'http', scheme: 'bearer' } };
      definition.security = [{ 'https://example.com/apis/openapi.json#/components/securitySchemes/petAuth': [] }];

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Pet', 'Cat', 'Unused']);
      expect(Object.keys(pruned.components?.securitySchemes || {})).toStrictEqual(['petAuth']);
    });

    it('does not retain a component for a `$ref` into another document', () => {
      const pruned = OpenAPIPruner.init(selfDefinition('https://example.com/apis/other.json#/components/schemas/Cat'))
        .removePath('/admin')
        .prune();

      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Pet']);
    });

    it('ignores `$self` on a definition that is not OpenAPI 3.2', () => {
      const definition = selfDefinition('https://example.com/apis/openapi.json#/components/schemas/Cat');
      definition.openapi = '3.1.0';

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      expect(Object.keys(pruned.components?.schemas || {})).toStrictEqual(['Pet']);
    });
  });

  describe('OpenAPI 3.2 components and `$ref` locations', () => {
    it('retains what is referenced from fields that are new in OpenAPI 3.2', async () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'OpenAPI 3.2 `$ref` locations', version: '1.0.0' },
        paths: {
          '/events': {
            get: {
              parameters: [
                {
                  name: 'filter',
                  in: 'querystring',
                  content: {
                    'application/x-www-form-urlencoded': { schema: { $ref: '#/components/schemas/Filter' } },
                  },
                },
              ],
              responses: {
                200: {
                  description: 'OK',
                  content: {
                    'application/json': { $ref: '#/components/mediaTypes/EventList' },
                    'application/jsonl': {
                      itemSchema: { $ref: '#/components/schemas/Event' },
                      examples: { created: { $ref: '#/components/examples/Created' } },
                    },
                  },
                },
              },
            },
          },
          '/admin': { get: ok },
        },
        components: {
          examples: {
            Created: { dataValue: { type: 'created' } },
            Unused: { dataValue: { type: 'unused' } },
          },
          mediaTypes: {
            EventList: { schema: { $ref: '#/components/schemas/EventList' } },
            Unused: { schema: { $ref: '#/components/schemas/Unused' } },
          },
          schemas: {
            Event: { type: 'object' },
            EventList: { type: 'array', items: { $ref: '#/components/schemas/Event' } },
            Filter: { type: 'object' },
            Unused: { type: 'object' },
          },
        },
      } as OpenAPIDocument;

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.components).toStrictEqual({
        examples: { Created: expect.any(Object) },
        mediaTypes: { EventList: expect.any(Object) },
        schemas: {
          Event: expect.any(Object),
          EventList: expect.any(Object),
          Filter: expect.any(Object),
        },
      });

      expect(OpenAPIPruner.init(definition).removePath('/events').prune()).not.toHaveProperty('components');
    });

    it('removes a media type component from the OpenAPI 3.2 example once nothing uses it', async () => {
      const pruned = OpenAPIPruner.init(openapi32Features as OpenAPIDocument)
        .removePath('/anything/files/{id}')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.components).not.toHaveProperty('mediaTypes');

      // `Files` no longer has any operations, but it is the parent of `Documents`.
      expect(pruned.tags?.map(tag => tag.name)).toStrictEqual(['Files', 'Documents', 'Events', 'Webhooks']);
    });

    it('retains a media type component from the OpenAPI 3.2 example while it is in use', async () => {
      const pruned = OpenAPIPruner.init(openapi32Features as OpenAPIDocument)
        .removePath('/anything/documents')
        .removePath('/anything/documents/search')
        .removePath('/anything/events')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.components?.mediaTypes).toStrictEqual(openapi32Features.components.mediaTypes);
      expect(pruned.components?.schemas).toHaveProperty('File');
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

    it('removes `additionalOperations` on paths and webhooks by tag', async () => {
      const pruned = OpenAPIPruner.init(additionalOperations as OpenAPIDocument)
        .removeTag('webdav')
        .removeTag('webhooks')
        .prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();

      expect(pruned.paths?.['/files/{id}']).not.toHaveProperty('additionalOperations');
      expect(pruned.paths?.['/documents']).toStrictEqual(additionalOperations.paths['/documents']);
      expect(pruned).not.toHaveProperty('webhooks');
      expect(pruned.tags).toStrictEqual([{ name: 'Files' }, { name: 'Documents' }]);
    });

    it('removes `additionalOperations` on paths and webhooks by an authored or generated operation ID', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: '`additionalOperations` operation IDs', version: '1.0.0' },
        paths: {
          '/files': { get: ok, additionalOperations: { COPY: { operationId: 'copyFile', ...ok }, LOCK: ok } },
        },
        webhooks: {
          fileCopied: { post: ok, additionalOperations: { NOTIFY: { operationId: 'fileCopiedNotification', ...ok } } },
        },
      } as OpenAPIDocument;

      const pruned = OpenAPIPruner.init(definition)
        .removeOperationId('lock_files')
        .removeOperationId('fileCopiedNotification')
        .prune();

      expect(pruned.paths).toStrictEqual({
        '/files': { get: ok, additionalOperations: { COPY: { operationId: 'copyFile', ...ok } } },
      });
      expect(pruned.webhooks).toStrictEqual({ fileCopied: { post: ok } });
    });

    it('retains the components that a callback within `additionalOperations` references', async () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: '`additionalOperations` callbacks', version: '1.0.0' },
        paths: {
          '/files': {
            additionalOperations: {
              COPY: {
                ...ok,
                callbacks: {
                  copied: {
                    '{$request.body#/callbackUrl}': {
                      additionalOperations: { NOTIFY: respondsWith({ $ref: '#/components/schemas/Copied' }) },
                    },
                  },
                },
              },
            },
          },
          '/admin': { get: ok },
        },
        components: { schemas: { Copied: { type: 'object' }, Unused: { type: 'object' } } },
      } as OpenAPIDocument;

      const pruned = OpenAPIPruner.init(definition).removePath('/admin').prune();

      await expect(pruned).toBeAValidOpenAPIDefinition();
      expect(pruned.components).toStrictEqual({ schemas: { Copied: { type: 'object' } } });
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
