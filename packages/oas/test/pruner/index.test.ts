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

  describe('security schemes and tags that are used behind a Path Item `$ref`', () => {
    const ok = { responses: { 200: { description: 'OK' } } };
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

  describe('security schemes and tags that are used by a callback operation', () => {
    const ok = { responses: { 200: { description: 'OK' } } };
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
  });
});
