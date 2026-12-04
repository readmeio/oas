import type { OAS31Document, OAS32Document, OpenAPIDocument } from '../../src/types.js';

import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import webhooksSpec from '@readme/oas-examples/3.1/json/webhooks.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';

import {
  computeOperationScope,
  computeWebhookScope,
  isAncestorOfScope,
  isPointerInScope,
} from '../../src/analyzer/scope.js';
import additionalOperationsSpec from '../__datasets__/additional-operations.json' with { type: 'json' };

describe('#computeOperationScope()', () => {
  it('should scope to the operation itself, and its security scheme, when it has no other `$ref` pointers', () => {
    const scope = computeOperationScope(petstore as OpenAPIDocument, '/store/inventory', 'get');

    expect(scope.rootPointer).toBe('/paths/~1store~1inventory/get');
    expect(scope.reachableRefs).toStrictEqual(new Set(['#/components/securitySchemes/api_key']));
  });

  it('should transitively follow `$ref` pointers into referenced schemas', () => {
    // `POST /pet`'s `requestBody` is a `$ref` to `#/components/requestBodies/Pet`, whose content
    // schemas are themselves `$ref` pointers to `#/components/schemas/Pet`, which itself contains
    // `$ref` pointers to `Category` and `Tag`. All of that should be reachable, even though none of
    // it is directly on the operation.
    const scope = computeOperationScope(petstore as OpenAPIDocument, '/pet', 'post');

    expect(scope.reachableRefs).toStrictEqual(
      new Set([
        '#/components/requestBodies/Pet',
        '#/components/schemas/Pet',
        '#/components/schemas/Category',
        '#/components/schemas/Tag',
        '#/components/securitySchemes/petstore_auth',
      ]),
    );
  });

  it('should be case-insensitive for both the path and the method', () => {
    const scope = computeOperationScope(petstore as OpenAPIDocument, '/PET', 'POST');

    expect(scope.rootPointer).toBe('/paths/~1pet/post');
  });

  it('should scope an OpenAPI 3.2 `query` operation, including case-insensitive lookup', () => {
    const definition = {
      openapi: '3.2.0',
      info: { title: '`query` operations', version: '1.0.0' },
      paths: {
        '/pets/search': {
          parameters: [
            {
              name: 'tenant',
              in: 'header',
              schema: { type: 'string' },
            },
          ],
          query: {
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
            requestBody: {
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/Pet' },
                },
              },
            },
            responses: { 201: { description: 'Created' } },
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

    const scope = computeOperationScope(definition, '/PETS/SEARCH', 'QUERY');

    expect(scope.rootPointer).toBe('/paths/~1pets~1search/query');
    expect(scope.extraPointers).toStrictEqual(['/paths/~1pets~1search/parameters']);
    expect(scope.reachableRefs).toStrictEqual(new Set(['#/components/schemas/SearchResult']));
    expect(isPointerInScope('/paths/~1pets~1search/query/responses/200', scope)).toBe(true);
    expect(isPointerInScope('/paths/~1pets~1search/post/requestBody', scope)).toBe(false);
  });

  it('should scope operation-level security requirements to their security scheme', () => {
    // `GET /pet/{petId}` uses `api_key`, not the `petstore_auth` that `POST /pet` uses.
    const scope = computeOperationScope(petstore as OpenAPIDocument, '/pet/{petId}', 'get');

    expect(scope.reachableRefs.has('#/components/securitySchemes/api_key')).toBe(true);
    expect(scope.reachableRefs.has('#/components/securitySchemes/petstore_auth')).toBe(false);
  });

  it('should resolve Path Item `$ref`s so `components.pathItems` operations are in scope', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'path item ref', version: '1.0.0' },
      paths: {
        '/pets/{petId}': {
          $ref: '#/components/pathItems/petById',
        },
      },
      components: {
        securitySchemes: {
          apiKey: { type: 'http', scheme: 'basic' },
        },
        schemas: {
          Pet: { type: 'object', properties: { id: { type: 'string' } } },
          Store: { type: 'object', properties: { name: { type: 'string' } } },
        },
        pathItems: {
          petById: {
            parameters: [
              {
                name: 'petId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
            get: {
              security: [{ apiKey: [] }],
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
            put: {
              requestBody: {
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/Store' },
                  },
                },
              },
              responses: { 200: { description: 'OK' } },
            },
          },
        },
      },
    } as OAS31Document;

    const scope = computeOperationScope(definition, '/pets/{petId}', 'get');

    expect(scope.rootPointer).toBe('/paths/~1pets~1{petId}/get');
    expect(scope.extraPointers).toStrictEqual([
      '/components/pathItems/petById/get',
      '/components/pathItems/petById/parameters',
    ]);
    expect(scope.reachableRefs).toStrictEqual(
      new Set(['#/components/schemas/Pet', '#/components/securitySchemes/apiKey']),
    );
    expect(isPointerInScope('/components/pathItems/petById/get/responses/200', scope)).toBe(true);
    expect(isPointerInScope('/components/pathItems/petById/parameters', scope)).toBe(true);
    // Sibling methods on the same Path Item must stay out of this operation's scope.
    expect(isPointerInScope('/components/pathItems/petById/put/requestBody', scope)).toBe(false);
    expect(scope.reachableRefs.has('#/components/schemas/Store')).toBe(false);
  });

  it('should anchor scope at the terminal Path Item when `$ref`s are chained', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'chained path item ref', version: '1.0.0' },
      paths: {
        '/pets/{petId}': {
          $ref: '#/components/pathItems/petByIdAlias',
        },
      },
      components: {
        schemas: {
          Pet: { type: 'object' },
        },
        pathItems: {
          petByIdAlias: {
            $ref: '#/components/pathItems/petById',
          },
          petById: {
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
          },
        },
      },
    } as OAS31Document;

    const scope = computeOperationScope(definition, '/pets/{petId}', 'get');

    expect(scope.extraPointers).toStrictEqual(['/components/pathItems/petById/get']);
    expect(isPointerInScope('/components/pathItems/petById/get/responses/200', scope)).toBe(true);
    expect(isPointerInScope('/components/pathItems/petByIdAlias/get/responses/200', scope)).toBe(false);
  });

  it('should decode percent-encoded Path Item `$ref` fragments to match query pointers', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'encoded path item ref', version: '1.0.0' },
      paths: {
        '/pets/{petId}': {
          $ref: '#/components/pathItems/pet%20ById',
        },
      },
      components: {
        schemas: {
          Pet: { type: 'object' },
        },
        pathItems: {
          'pet ById': {
            parameters: [
              {
                name: 'petId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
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
          },
        },
      },
    } as OAS31Document;

    const scope = computeOperationScope(definition, '/pets/{petId}', 'get');

    expect(scope.extraPointers).toStrictEqual([
      '/components/pathItems/pet ById/get',
      '/components/pathItems/pet ById/parameters',
    ]);
    expect(isPointerInScope('/components/pathItems/pet ById/get/responses/200', scope)).toBe(true);
  });

  it('should resolve OpenAPI 3.2 `additionalOperations` and anchor scope within that map', () => {
    const scope = computeOperationScope(additionalOperationsSpec as OpenAPIDocument, '/files/{id}', 'COPY');

    expect(scope.rootPointer).toBe('/paths/~1files~1{id}/additionalOperations/COPY');
    expect(scope.extraPointers).toStrictEqual(['/paths/~1files~1{id}/parameters']);
    expect(scope.reachableRefs).toStrictEqual(
      new Set([
        '#/components/parameters/Destination',
        '#/components/responses/Copied',
        '#/components/schemas/CopyEvent',
        '#/components/schemas/File',
        '#/components/parameters/FileId',
      ]),
    );

    // The sibling `LOCK` operation, and the fixed-field `get`, should not be in scope.
    expect(isPointerInScope('/paths/~1files~1{id}/additionalOperations/LOCK/responses', scope)).toBe(false);
    expect(isPointerInScope('/paths/~1files~1{id}/get/responses', scope)).toBe(false);
    expect(isPointerInScope('/paths/~1files~1{id}/additionalOperations/COPY/responses/201', scope)).toBe(true);
  });

  it('should be case-insensitive for `additionalOperations` methods', () => {
    const scope = computeOperationScope(additionalOperationsSpec as OpenAPIDocument, '/FILES/{id}', 'lock');

    expect(scope.rootPointer).toBe('/paths/~1files~1{id}/additionalOperations/LOCK');
    expect(scope.reachableRefs.has('#/components/securitySchemes/LockToken')).toBe(true);
  });

  it('should not resolve `additionalOperations` for a non-OpenAPI 3.2 definition', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: '`additionalOperations` in OpenAPI 3.1', version: '1.0.0' },
      paths: {
        '/files': {
          additionalOperations: {
            COPY: { responses: { 201: { description: 'Created' } } },
          },
        },
      },
    } as OpenAPIDocument;

    expect(() => computeOperationScope(definition, '/files', 'COPY')).toThrow('Operation `COPY /files` not found.');
  });

  it('should throw if the path does not exist', () => {
    expect(() => computeOperationScope(petstore as OpenAPIDocument, '/nope', 'get')).toThrow('Path `/nope` not found.');
  });

  it('should throw if the operation does not exist on an otherwise valid path', () => {
    expect(() => computeOperationScope(petstore as OpenAPIDocument, '/pet', 'trace')).toThrow(
      'Operation `trace /pet` not found.',
    );
  });
});

describe('#computeWebhookScope()', () => {
  it('should transitively follow `$ref` pointers into referenced schemas', () => {
    const scope = computeWebhookScope(webhooksSpec as OAS31Document, 'newPet', 'post');

    expect(scope.rootPointer).toBe('/webhooks/newPet/post');
    expect(scope.reachableRefs).toStrictEqual(new Set(['#/components/schemas/Pet']));
  });

  it('should be case-insensitive for both the webhook name and the method', () => {
    const scope = computeWebhookScope(webhooksSpec as OAS31Document, 'NEWPET', 'POST');

    expect(scope.rootPointer).toBe('/webhooks/newPet/post');
  });

  it('should encode webhook names that contain slashes in the root pointer', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'encoded webhook', version: '1.0.0' },
      webhooks: {
        'order/created': {
          post: { responses: { 200: { description: 'OK' } } },
        },
      },
    } as OAS31Document;

    const scope = computeWebhookScope(definition, 'order/created', 'post');

    expect(scope.rootPointer).toBe('/webhooks/order~1created/post');
  });

  it('should resolve webhook Path Item `$ref`s so referenced operations are in scope', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'webhook path item ref', version: '1.0.0' },
      webhooks: {
        newPet: {
          $ref: '#/components/pathItems/newPetHook',
        },
      },
      components: {
        schemas: {
          Pet: { type: 'object', properties: { id: { type: 'string' } } },
        },
        pathItems: {
          newPetHook: {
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
      },
    } as OAS31Document;

    const scope = computeWebhookScope(definition, 'newPet', 'post');

    expect(scope.rootPointer).toBe('/webhooks/newPet/post');
    expect(scope.extraPointers).toStrictEqual(['/components/pathItems/newPetHook/post']);
    expect(scope.reachableRefs).toStrictEqual(new Set(['#/components/schemas/Pet']));
    expect(isAncestorOfScope('/webhooks/newPet', scope)).toBe(true);
  });

  it('should anchor webhook scope at the terminal Path Item for chained and percent-encoded `$ref`s', () => {
    const definition = {
      openapi: '3.1.0',
      info: { title: 'chained webhook path item ref', version: '1.0.0' },
      webhooks: {
        newPet: {
          $ref: '#/components/pathItems/new%20Pet%20Alias',
        },
      },
      components: {
        schemas: {
          Pet: { type: 'object' },
        },
        pathItems: {
          'new Pet Alias': {
            $ref: '#/components/pathItems/new%20Pet%20Hook',
          },
          'new Pet Hook': {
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
      },
    } as OAS31Document;

    const scope = computeWebhookScope(definition, 'newPet', 'post');

    expect(scope.extraPointers).toStrictEqual(['/components/pathItems/new Pet Hook/post']);
    expect(isPointerInScope('/components/pathItems/new Pet Hook/post/requestBody', scope)).toBe(true);
  });

  it('should resolve OpenAPI 3.2 webhook `additionalOperations`', () => {
    const scope = computeWebhookScope(additionalOperationsSpec as OAS32Document, 'fileCopied', 'NOTIFY');

    expect(scope.rootPointer).toBe('/webhooks/fileCopied/additionalOperations/NOTIFY');
    expect(scope.reachableRefs).toStrictEqual(new Set(['#/components/schemas/CopyEvent', '#/components/schemas/File']));
  });

  it('should throw if the webhook does not exist', () => {
    expect(() => computeWebhookScope(webhooksSpec as OAS31Document, 'nope', 'post')).toThrow(
      'Webhook `nope` not found.',
    );
  });

  it('should throw if the webhook operation does not exist on an otherwise valid webhook', () => {
    expect(() => computeWebhookScope(webhooksSpec as OAS31Document, 'newPet', 'patch')).toThrow(
      'Webhook operation `patch newPet` not found.',
    );
  });
});

describe('#isPointerInScope()', () => {
  const scope = computeOperationScope(petstore as OpenAPIDocument, '/pet', 'post');

  it('should consider the operation itself in scope', () => {
    expect(isPointerInScope('/paths/~1pet/post/requestBody', scope)).toBe(true);
  });

  it('should consider a reachable component in scope', () => {
    expect(isPointerInScope('/components/schemas/Pet/properties/category', scope)).toBe(true);
  });

  it('should not consider an unrelated operation in scope', () => {
    expect(isPointerInScope('/paths/~1pet/put/requestBody', scope)).toBe(false);
  });

  it('should not treat a sibling with a shared prefix as in scope', () => {
    // `/paths/~1pet` is a prefix of `/paths/~1pet~1findByStatus` as a raw string, but they're
    // unrelated paths and shouldn't be conflated.
    expect(isPointerInScope('/paths/~1pet~1findByStatus/get', scope)).toBe(false);
  });
});

describe('#isAncestorOfScope()', () => {
  it('should identify when a scope is nested within a coarser pointer', () => {
    const scope = computeWebhookScope(webhooksSpec as OAS31Document, 'newPet', 'post');

    expect(isAncestorOfScope('/webhooks/newPet', scope)).toBe(true);
    expect(isAncestorOfScope('/webhooks/somethingElse', scope)).toBe(false);
  });
});
