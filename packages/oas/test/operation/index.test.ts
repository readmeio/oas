import type { HttpMethods, SecuritySchemesObject } from '../../src/types.js';

import parametersCommonSpec from '@readme/oas-examples/3.0/json/parameters-common.json' with { type: 'json' };
import petstoreSpec from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import securitySpec from '@readme/oas-examples/3.0/json/security.json' with { type: 'json' };
import serverPathLevelSpec from '@readme/oas-examples/3.0/json/server-path-level.json' with { type: 'json' };
import serverVariablesSpec from '@readme/oas-examples/3.0/json/server-variables.json' with { type: 'json' };
import readmeSpec from '@readme/oas-examples/3.1/json/readme.json' with { type: 'json' };
import { validate } from '@readme/openapi-parser';
import { beforeAll, describe, expect, it } from 'vitest';

import Oas from '../../src/index.js';
import { Callback, Operation, Webhook } from '../../src/operation/index.js';
import oas31NoResponsesSpec from '../__datasets__/3-1-no-responses.json' with { type: 'json' };
import callbacksWeirdSummaryDescriptionSpec from '../__datasets__/callbacks-weird-summary-description.json' with { type: 'json' };
import callbacksSpec from '../__datasets__/callbacks.json' with { type: 'json' };
import localLinkSpec from '../__datasets__/local-link.json' with { type: 'json' };
import multipleSecuritiesSpec from '../__datasets__/multiple-securities.json' with { type: 'json' };
import petstoreNondereferencedSpec from '../__datasets__/petstore-nondereferenced.json' with { type: 'json' };
import responsesRefExtensionSpec from '../__datasets__/responses-ref-extension.json' with { type: 'json' };
import schemaDeprecatedSpec from '../__datasets__/schema-deprecated.json' with { type: 'json' };
import { createOasForPaths } from '../__fixtures__/create-oas.js';

function callbackIdentifierRefOas() {
  return Oas.init({
    openapi: '3.1.0',
    info: { title: 'Callback identifier refs', version: '1.0.0' },
    paths: {
      '/events': {
        post: {
          callbacks: {
            onEvent: {
              $ref: '#/components/callbacks/onEvent',
            },
          },
          responses: { 200: { description: 'ok' } },
        },
      },
    },
    components: {
      callbacks: {
        onEvent: {
          '{$request.body#/callbackUrl}': {
            post: {
              operationId: 'notifyEvent',
              responses: { 200: { description: 'ok' } },
            },
          },
        },
      },
    },
  });
}

let petstore: Oas;
let callbackSchema: Oas;
let multipleSecurities: Oas;
let securities: Oas;
let referenceSpec: Oas;
let deprecatedSchema: Oas;
let parametersCommon: Oas;
let petstoreNondereferenced: Oas;
let oas31NoResponses: Oas;
let readme: Oas;
let callbacksWeirdSummaryDescription: Oas;
let responsesRefExtension: Oas;

beforeAll(() => {
  petstore = Oas.init(structuredClone(petstoreSpec));
  callbackSchema = Oas.init(structuredClone(callbacksSpec));
  multipleSecurities = Oas.init(structuredClone(multipleSecuritiesSpec));
  securities = Oas.init(structuredClone(securitySpec));
  referenceSpec = Oas.init(structuredClone(localLinkSpec));
  deprecatedSchema = Oas.init(structuredClone(schemaDeprecatedSpec));
  callbacksWeirdSummaryDescription = Oas.init(structuredClone(callbacksWeirdSummaryDescriptionSpec));
  parametersCommon = Oas.init(structuredClone(parametersCommonSpec));
  petstoreNondereferenced = Oas.init(structuredClone(petstoreNondereferencedSpec));
  oas31NoResponses = Oas.init(structuredClone(oas31NoResponsesSpec));
  readme = Oas.init(structuredClone(readmeSpec));
  responsesRefExtension = Oas.init(structuredClone(responsesRefExtensionSpec));
});

describe('#constructor', () => {
  it('should accept an API definition', () => {
    const oas = Oas.init(structuredClone(petstoreSpec));
    const operation = new Operation(oas, '/test', 'get', { summary: 'operation summary' });

    expect(operation.schema).toStrictEqual({ summary: 'operation summary' });
    expect(operation.api).toStrictEqual(petstoreSpec);
  });
});

describe('server helpers', () => {
  it('should fall back to root-level servers', () => {
    const oas = Oas.init(serverVariablesSpec);
    const operation = oas.operation('/global', 'post');

    expect(operation.getServers()).toStrictEqual(serverVariablesSpec.servers);
    expect(operation.url()).toBe('https://demo.example.com:443/v2');
  });

  it('should prefer path-item servers over root-level servers', () => {
    const oas = Oas.init(serverVariablesSpec);
    const operation = oas.operation('/path', 'put');

    expect(operation.getServers()).toStrictEqual([
      {
        url: 'https://httpbin.com/anything/common/{subpath}',
        variables: {
          subpath: { default: 'demo' },
        },
      },
      {
        url: 'http://httpbin.com/anything/alt-common/{subpath}',
        variables: {
          subpath: { default: 'demo' },
        },
      },
    ]);
    expect(operation.url()).toBe('https://httpbin.com/anything/common/demo');
    expect(operation.defaultVariables()).toStrictEqual({ subpath: 'demo' });
    expect(operation.splitUrl()[1]).toStrictEqual({
      key: 'subpath-1',
      type: 'variable',
      value: 'subpath',
      description: undefined,
      enum: undefined,
    });
  });

  it('should prefer operation servers over path-item and root-level servers', () => {
    const oas = Oas.init(serverVariablesSpec);
    const operation = oas.operation('/combo', 'put');

    expect(operation.getServers()).toStrictEqual([
      {
        url: 'https://httpbin.com/anything/{subpath}',
        variables: {
          subpath: { default: 'demo' },
        },
      },
      {
        url: 'http://httpbin.com/anything/alt/{subpath}',
        variables: {
          subpath: { default: 'demo' },
        },
      },
    ]);
    expect(operation.url()).toBe('https://httpbin.com/anything/demo');
    expect(operation.variables()).toStrictEqual({
      subpath: { default: 'demo' },
    });
  });

  it('should embellish operation server defaults with user variables', () => {
    const oas = new Oas(serverVariablesSpec, { subpath: 'user-subpath' });
    const operation = oas.operation('/operation', 'post');

    expect(operation.defaultVariables()).toStrictEqual({ subpath: 'user-subpath' });
    expect(operation.url()).toBe('https://httpbin.com/anything/user-subpath');
  });

  it('should use the selected operation server and its variables', () => {
    const oas = Oas.init(serverVariablesSpec);
    const operation = oas.operation('/operation', 'post');

    expect(operation.url()).toBe('https://httpbin.com/anything/demo');
    expect(operation.url(1)).toBe('http://httpbin.com/anything/alt/demo');
    expect(operation.defaultVariables(1)).toStrictEqual({ subpath: 'demo' });
  });

  it('should normalize relative path-item and operation servers', () => {
    const oas = Oas.init(serverPathLevelSpec);

    expect(oas.operation('/relative-path-server', 'get').url()).toBe('https://example.com/v2');
    expect(oas.operation('/relative-operation-server', 'get').url()).toBe('https://example.com/v3');
  });

  it('should resolve operation server variables from the shared server fixture', () => {
    const oas = Oas.init(serverPathLevelSpec);
    const operation = oas.operation('/operation-server-variables', 'get');

    expect(operation.url()).toBe('https://operation.example.com/v3');
    expect(operation.defaultVariables()).toStrictEqual({ version: 'v3' });
  });

  it('should normalize a URL supplied by an operation server variable', () => {
    const oas = Oas.init({
      openapi: '3.0.0',
      info: { title: 'server variables', version: '1.0.0' },
      paths: {
        '/pets': {
          get: {
            responses: { 200: { description: 'OK' } },
            servers: [{ url: '{server}/v1', variables: { server: { default: 'https://api.example.com' } } }],
          },
        },
      },
    });
    const operation = oas.operation('/pets', 'get');

    expect(operation.url()).toBe('https://api.example.com/v1');
    expect(operation.url(0, { server: 'http://api.example.com' })).toBe('http://api.example.com/v1');
    expect(operation.url(0, { server: 'api.example.com' })).toBe('https://api.example.com/v1');
  });

  it('should resolve path-item refs when retrieving path-item servers', () => {
    const oas = Oas.init(serverPathLevelSpec);
    const operation = oas.operation('/path-item-ref-server', 'get');

    expect(operation.getServers()).toStrictEqual([{ url: 'https://path-item-ref.example.com' }]);
    expect(operation.url()).toBe('https://path-item-ref.example.com');
  });

  it('should ignore empty operation and path-item server arrays when applying precedence', () => {
    const oas = Oas.init(serverPathLevelSpec);

    expect(oas.operation('/empty-operation-servers', 'get').url()).toBe('https://empty-operation-path.example.com');
    expect(oas.operation('/empty-path-item-servers', 'get').url()).toBe('https://demo.example.com:443/v2');
  });

  it('should return an empty server list and fall back to the default URL if no servers are available', () => {
    const oas = Oas.init({
      openapi: '3.0.0',
      info: { title: 'no servers', version: '1.0.0' },
      paths: {
        '/endpoint': {
          get: {
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    });
    const operation = oas.operation('/endpoint', 'get');

    expect(operation.getServers()).toStrictEqual([]);
    expect(operation.url()).toBe('https://example.com');
  });

  it('should fall back to the default server URL when the selected server is unavailable', () => {
    const oas = Oas.init(serverVariablesSpec);
    const operation = oas.operation('/operation', 'post');

    expect(operation.url(2)).toBe('https://example.com');
    expect(operation.url(99)).toBe('https://example.com');
  });

  it('should fall back to the default server URL when the selected server has no URL', () => {
    const oas = Oas.init({
      openapi: '3.0.0',
      info: { title: 'malformed server', version: '1.0.0' },
      paths: {
        '/endpoint': {
          get: {
            servers: [{}],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    });
    const operation = oas.operation('/endpoint', 'get');

    expect(operation.getServers()).toStrictEqual([{}]);
    expect(operation.url()).toBe('https://example.com');
  });
});

describe('#getSummary() + #getDescription()', () => {
  it('should return if present', () => {
    const operation = petstore.operation('/pet/findByTags', 'get');

    expect(operation.getSummary()).toBe('Finds Pets by tags');
    expect(operation.getDescription()).toBe(
      'Muliple tags can be provided with comma separated strings. Use tag1, tag2, tag3 for testing.',
    );
  });

  it('should return nothing if not present', () => {
    const operation = referenceSpec.operation('/2.0/users/{username}', 'get');

    expect(operation.getSummary()).toBeUndefined();
    expect(operation.getDescription()).toBeUndefined();
  });

  it('should allow an operation-level summary + description to override the common one', () => {
    const operation = parametersCommon.operation('/anything/{id}', 'get');

    expect(operation.getSummary()).toBe('[get] Summary');
    expect(operation.getDescription()).toBe('[get] Description');
  });

  it('should read Path Item summary and description through a `$ref` without mutating the definition', () => {
    const oas = Oas.init({
      openapi: '3.1.0',
      info: { title: 'testing', version: '1.0.0' },
      paths: {
        '/pets': {
          $ref: '#/components/pathItems/Pets',
        },
      },
      components: {
        pathItems: {
          Pets: {
            summary: 'Pets collection',
            description: 'Pets collection description',
            get: {
              operationId: 'listPets',
              responses: { 200: { description: 'ok' } },
            },
          },
        },
      },
    });

    oas.getPaths();
    const operation = oas.operation('/pets', 'get');

    expect(operation.getSummary()).toBe('Pets collection');
    expect(operation.getDescription()).toBe('Pets collection description');
    expect(oas.getDefinition().paths?.['/pets']).toStrictEqual({
      $ref: '#/components/pathItems/Pets',
    });
  });

  it('should account for non-string summaries and descriptions', () => {
    const operation = callbacksWeirdSummaryDescription.operation('/callbacks', 'get');

    expect(operation.getSummary()).toBeUndefined();
    expect(operation.getDescription()).toBeUndefined();
  });

  it('should account for non-string common summaries and descriptions', () => {
    const operation = callbacksWeirdSummaryDescription.operation('/callbacks', 'post');

    expect(operation.getSummary()).toBeUndefined();
    expect(operation.getDescription()).toBeUndefined();
  });

  describe('callbacks', () => {
    it('should return a summary if present', () => {
      const operation = callbackSchema.operation('/callbacks', 'get');
      const callback = operation.getCallback('myCallback', '{$request.query.queryUrl}', 'post') as Callback;

      expect(callback.getSummary()).toBe('Callback summary');
      expect(callback.getDescription()).toBe('Callback description');
    });

    it('should return nothing if present', () => {
      const operation = callbackSchema.operation('/callbacks', 'get');
      const callback = operation.getCallback(
        'multipleCallback',
        '{$request.multipleExpression.queryUrl}',
        'post',
      ) as Callback;

      expect(callback.getSummary()).toBeUndefined();
      expect(callback.getDescription()).toBeUndefined();
    });

    it('should allow an operation-level callback summary + description to override the common one', () => {
      const operation = callbackSchema.operation('/callbacks', 'get');
      const callback = operation.getCallback(
        'multipleCallback',
        '{$request.multipleMethod.queryUrl}',
        'post',
      ) as Callback;

      expect(callback.getSummary()).toBe('[post] callback summary');
      expect(callback.getDescription()).toBe('[post] callback description');
    });

    it('should account for non-string summaries and descriptions', () => {
      const operation = callbacksWeirdSummaryDescription.operation('/callbacks', 'get');

      const callback = operation.getCallback('myCallback', '{$request.query.queryUrl}', 'post') as Callback;

      expect(callback.getSummary()).toBeUndefined();
      expect(callback.getDescription()).toBeUndefined();
    });

    it('should dereference a callback operation `$ref`', () => {
      const callback = Oas.init({
        openapi: '3.1.0',
        info: { title: 'testing', version: '1.0.0' },
        paths: {
          '/events': {
            post: {
              callbacks: {
                onEvent: {
                  '{$request.body#/callbackUrl}': {
                    post: {
                      $ref: '#/components/pathItems/callbackOp/post',
                    },
                  },
                },
              },
              responses: {
                200: { description: 'ok' },
              },
            },
          },
        },
        components: {
          pathItems: {
            callbackOp: {
              post: {
                summary: 'Callback operation',
                responses: {
                  200: { description: 'ok' },
                },
              },
            },
          },
        },
      })
        .operation('/events', 'post')
        .getCallback('onEvent', '{$request.body#/callbackUrl}', 'post');

      expect(callback).not.toBe(false);
      expect((callback as Callback).getSummary()).toBe('Callback operation');
      expect((callback as Callback).getResponseStatusCodes()).toStrictEqual(['200']);
    });

    it('should account for non-string common callback summary + descriptions', () => {
      const operation = callbacksWeirdSummaryDescription.operation('/callbacks', 'get');
      const callback = operation.getCallback(
        'multipleCallback',
        '{$request.multipleMethod.queryUrl}',
        'post',
      ) as Callback;

      expect(callback.getSummary()).toBeUndefined();
      expect(callback.getDescription()).toBeUndefined();
    });
  });

  describe('webhooks', () => {
    it('should read Path Item summary and description through a webhook `$ref` without mutating it', () => {
      const oas = Oas.init({
        openapi: '3.1.0',
        info: { title: 'testing', version: '1.0.0' },
        webhooks: {
          newPet: {
            $ref: '#/components/pathItems/sharedHook',
          },
        },
        components: {
          pathItems: {
            sharedHook: {
              summary: 'Shared webhook',
              description: 'Shared webhook description',
              post: {
                operationId: 'sharedWebhookOp',
                responses: { 200: { description: 'ok' } },
              },
            },
          },
        },
      });

      const webhook = oas.operation('newPet', 'post', { isWebhook: true });

      expect(webhook.getSummary()).toBe('Shared webhook');
      expect(webhook.getDescription()).toBe('Shared webhook description');
      expect(oas.getDefinition().webhooks?.newPet).toStrictEqual({
        $ref: '#/components/pathItems/sharedHook',
      });
    });
  });
});

describe('#getContentType()', () => {
  it('should return the content type on an operation', () => {
    expect(petstore.operation('/pet', 'post').getContentType()).toBe('application/json');
  });

  it('should prioritize json if it exists', () => {
    expect(
      new Operation(petstore, '/body', 'get', {
        requestBody: {
          content: {
            'text/xml': {
              schema: {
                type: 'string',
                required: ['a'],
                properties: {
                  a: {
                    type: 'string',
                  },
                },
              },
              example: { a: 'value' },
            },
            'application/json': {
              schema: {
                type: 'object',
                required: ['a'],
                properties: {
                  a: {
                    type: 'string',
                  },
                },
              },
              example: { a: 'value' },
            },
          },
        },
      }).getContentType(),
    ).toBe('application/json');
  });

  it('should fetch the type from the first requestBody if it is not JSON-like', () => {
    expect(
      new Operation(petstore, '/body', 'get', {
        requestBody: {
          content: {
            'text/xml': {
              schema: {
                type: 'object',
                required: ['a'],
                properties: {
                  a: {
                    type: 'string',
                  },
                },
              },
              example: { a: 'value' },
            },
          },
        },
      }).getContentType(),
    ).toBe('text/xml');
  });

  it('should handle cases where the requestBody is a $ref', () => {
    const oas = Oas.init({
      ...petstore.getDefinition(),
      components: {
        requestBodies: {
          payload: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  properties: {
                    'Document file': {
                      type: 'string',
                      format: 'binary',
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const op = new Operation(oas, '/body', 'post', {
      requestBody: {
        $ref: '#/components/requestBodies/payload',
      },
    });

    expect(op.getContentType()).toBe('multipart/form-data');
  });
});

describe('#isFormUrlEncoded()', () => {
  it('should identify `application/x-www-form-urlencoded`', () => {
    const op = new Operation(petstore, '/form-urlencoded', 'get', {
      requestBody: {
        content: {
          'application/x-www-form-urlencoded': {
            schema: {
              type: 'array',
              items: {
                type: 'string',
              },
            },
          },
        },
      },
    });

    expect(op.getContentType()).toBe('application/x-www-form-urlencoded');
    expect(op.isFormUrlEncoded()).toBe(true);
  });
});

describe('#isMultipart()', () => {
  it('should identify `multipart/form-data`', () => {
    const op = new Operation(petstore, '/multipart', 'get', {
      requestBody: {
        content: {
          'multipart/form-data': {
            schema: {
              type: 'object',
              properties: {
                documentFile: {
                  type: 'string',
                  format: 'binary',
                },
              },
            },
          },
        },
      },
    });

    expect(op.getContentType()).toBe('multipart/form-data');
    expect(op.isMultipart()).toBe(true);
  });
});

describe('#isJson()', () => {
  it('should identify `application/json`', () => {
    const op = new Operation(petstore, '/json', 'get', {
      requestBody: {
        content: {
          'application/json': {
            schema: {
              type: 'array',
              items: {
                type: 'string',
              },
            },
          },
        },
      },
    });

    expect(op.getContentType()).toBe('application/json');
    expect(op.isJson()).toBe(true);
  });
});

describe('#isXml()', () => {
  it('should identify `application/xml`', () => {
    const op = new Operation(petstore, '/xml', 'get', {
      requestBody: {
        content: {
          'application/xml': {
            schema: {
              type: 'array',
              items: {
                type: 'string',
              },
            },
          },
        },
      },
    });

    expect(op.getContentType()).toBe('application/xml');
    expect(op.isXml()).toBe(true);
  });
});

describe('#isWebhook()', () => {
  it('should return `false` for Operation class', () => {
    const operation = new Operation(petstore, '/test', 'get', {
      summary: 'operation summary',
    });

    expect(operation.isWebhook()).toBe(false);
  });

  it('should return `false` for Callback class', () => {
    const operation = new Callback(petstore, '/test', 'get', { summary: 'operation summary' }, 'test', {});

    expect(operation.isWebhook()).toBe(false);
  });

  it('should return `true` for Webhook class', () => {
    const operation = new Webhook(petstore, '/test', 'get', { summary: 'operation summary' });

    expect(operation.isWebhook()).toBe(true);
  });
});

describe('#getSecurity()', () => {
  const security = [{ auth: [] }];
  const securitySchemes = {
    auth: {
      type: 'http',
      scheme: 'basic',
    },
  };

  it('should return the security on this operation', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              security,
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
        components: {
          securitySchemes,
        },
      })
        .operation('/things', 'post')
        .getSecurity(),
    ).toBe(security);
  });

  it('should fallback to global security', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
        security,
        components: {
          securitySchemes,
        },
      })
        .operation('/things', 'post')
        .getSecurity(),
    ).toBe(security);
  });

  it('should default to empty array if no security object defined', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
      })
        .operation('/things', 'post')
        .getSecurity(),
    ).toStrictEqual([]);
  });

  it('should default to empty array if no `securitySchemes` are defined', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              security,
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
        components: {},
      })
        .operation('/things', 'post')
        .getSecurity(),
    ).toStrictEqual([]);
  });

  it('should default to empty array if an empty `securitySchemes` object is defined', () => {
    expect(
      Oas.init({
        openapi: '3.1.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              security,
            },
          },
        },
        components: {
          securitySchemes: {},
        },
      })
        .operation('/things', 'post')
        .getSecurity(),
    ).toStrictEqual([]);
  });
});

describe('#getSecurityWithTypes()', () => {
  const security = [{ auth: [], invalid: [] }];
  const securitySchemes = {
    auth: {
      type: 'http',
      scheme: 'basic',
    },
  };
  const securitiesWithTypes = [
    [
      {
        security: {
          _key: 'auth',
          _requirements: [],
          scheme: 'basic',
          type: 'http',
        },
        type: 'Basic',
      },
      false,
    ],
  ];

  const filteredSecuritiesWithTypes = [
    [
      {
        security: {
          _key: 'auth',
          _requirements: [],
          scheme: 'basic',
          type: 'http',
        },
        type: 'Basic',
      },
    ],
  ];

  it('should return the array of securities on this operation', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              security,
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
        components: {
          securitySchemes,
        },
      })
        .operation('/things', 'post')
        .getSecurityWithTypes(),
    ).toStrictEqual(securitiesWithTypes);
  });

  it('should return the filtered array if filter flag is set to true', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              security,
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
        components: {
          securitySchemes,
        },
      })
        .operation('/things', 'post')
        .getSecurityWithTypes(true),
    ).toStrictEqual(filteredSecuritiesWithTypes);
  });

  it('should treat http scheme names as case-insensitive', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              security: [{ basicAuth: [] }, { bearerAuth: [] }],
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
        components: {
          securitySchemes: {
            basicAuth: { type: 'http', scheme: 'Basic' },
            bearerAuth: { type: 'http', scheme: 'Bearer' },
          },
        },
      })
        .operation('/things', 'post')
        .getSecurityWithTypes(),
    ).toStrictEqual([
      [{ type: 'Basic', security: { type: 'http', scheme: 'Basic', _key: 'basicAuth', _requirements: [] } }],
      [{ type: 'Bearer', security: { type: 'http', scheme: 'Bearer', _key: 'bearerAuth', _requirements: [] } }],
    ]);
  });

  it('should fallback to global security', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
        security,
        components: {
          securitySchemes,
        },
      })
        .operation('/things', 'post')
        .getSecurityWithTypes(),
    ).toStrictEqual(securitiesWithTypes);
  });

  it('should default to empty array if no security object defined', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
      })
        .operation('/things', 'post')
        .getSecurityWithTypes(),
    ).toStrictEqual([]);
  });

  it('should default to empty array if no `securitySchemes` are defined', () => {
    expect(
      Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0' },
        paths: {
          '/things': {
            post: {
              security,
              responses: {
                200: {
                  description: 'ok',
                },
              },
            },
          },
        },
        components: {},
      })
        .operation('/things', 'post')
        .getSecurityWithTypes(),
    ).toStrictEqual([]);
  });

  it('should not pollute the original OAS with a `_key` property in the security scheme', async () => {
    const spec = Oas.init({
      openapi: '3.1.0',
      info: { title: 'testing', version: '1.0' },
      paths: {
        '/things': {
          get: {
            security: [
              {
                api_key: [],
              },
            ],
          },
        },
      },
      components: {
        securitySchemes: {
          api_key: {
            type: 'apiKey',
            name: 'api_key',
            in: 'query',
          },
        },
      },
    });

    expect(spec.operation('/things', 'get').getSecurityWithTypes()).toStrictEqual([
      [
        {
          type: 'Query',
          security: { type: 'apiKey', name: 'api_key', in: 'query', _key: 'api_key', _requirements: [] },
        },
      ],
    ]);

    expect(spec.api.components?.securitySchemes?.api_key).toStrictEqual({
      type: 'apiKey',
      name: 'api_key',
      in: 'query',
      // _key: 'api_key' // This property should not have been added to the original API doc.
    });

    // The original API definition should still be valid.
    await expect(validate(spec.api)).resolves.toStrictEqual({
      valid: true,
      warnings: [],
      specification: 'OpenAPI',
    });
  });
});

describe('#prepareSecurity()', () => {
  const path = '/auth';
  const method = 'get';

  /**
   * @param schemes SecurtiySchemesObject to create a test API definition for.
   */
  function createSecurityOas(schemes: SecuritySchemesObject): Oas {
    const security = Object.keys(schemes).map(scheme => {
      return { [scheme]: [] };
    });

    return Oas.init({
      openapi: '3.0.0',
      info: {
        title: 'testing',
        version: '1.0.0',
      },
      components: { securitySchemes: schemes },
      paths: {
        [path]: {
          [method]: {
            security,
            responses: {
              200: {
                description: 'ok',
              },
            },
          },
        },
      },
    });
  }

  it('http/basic: should return with a type of Basic', () => {
    const oas = createSecurityOas({
      securityScheme: {
        type: 'http',
        scheme: 'basic',
      },
    });

    expect(oas.operation(path, method).prepareSecurity()).toStrictEqual({
      Basic: [{ scheme: 'basic', type: 'http', _key: 'securityScheme' }],
    });
  });

  it('http/bearer: should return with a type of Bearer', () => {
    const oas = createSecurityOas({
      securityScheme: {
        type: 'http',
        scheme: 'bearer',
      },
    });

    expect(oas.operation(path, method).prepareSecurity()).toStrictEqual({
      Bearer: [{ scheme: 'bearer', type: 'http', _key: 'securityScheme' }],
    });
  });

  it('apiKey/query: should return with a type of Query', () => {
    const oas = createSecurityOas({
      securityScheme: {
        type: 'apiKey',
        in: 'query',
        name: 'apiKey',
      },
    });

    expect(oas.operation(path, method).prepareSecurity()).toStrictEqual({
      Query: [{ type: 'apiKey', in: 'query', name: 'apiKey', _key: 'securityScheme' }],
    });
  });

  it('apiKey/header: should return with a type of Header', () => {
    const oas = createSecurityOas({
      securityScheme: {
        type: 'apiKey',
        in: 'header',
        name: 'x-api-key',
      },
    });

    expect(oas.operation(path, method).prepareSecurity()).toStrictEqual({
      Header: [{ type: 'apiKey', in: 'header', name: 'x-api-key', _key: 'securityScheme' }],
    });
  });

  it('apiKey/cookie: should return with a type of Cookie', () => {
    const oas = createSecurityOas({
      securityScheme: {
        type: 'apiKey',
        in: 'cookie',
        name: 'api_key',
      },
    });

    expect(oas.operation(path, method).prepareSecurity()).toStrictEqual({
      Cookie: [{ type: 'apiKey', in: 'cookie', name: 'api_key', _key: 'securityScheme' }],
    });
  });

  it('should work for petstore', () => {
    const operation = petstore.operation('/pet', 'post');

    expect(operation.prepareSecurity()).toMatchSnapshot();
  });

  it('should work for multiple securities (||)', () => {
    const operation = multipleSecurities.operation('/or-security', 'post');

    expect(Object.keys(operation.prepareSecurity())).toHaveLength(2);
  });

  it('should work for multiple securities (&&)', () => {
    const operation = multipleSecurities.operation('/and-security', 'post');

    expect(Object.keys(operation.prepareSecurity())).toHaveLength(2);
  });

  it('should work for multiple securities (&& and ||)', () => {
    const operation = multipleSecurities.operation('/and-or-security', 'post');

    expect(operation.prepareSecurity().OAuth2).toHaveLength(2);
    expect(operation.prepareSecurity().Header).toHaveLength(1);
  });

  it('should dedupe securities in within an && and || situation', () => {
    const operation = multipleSecurities.operation('/multiple-combo-auths-duped', 'get');

    expect(operation.prepareSecurity().Bearer).toHaveLength(1);
    expect(operation.prepareSecurity().Header).toHaveLength(2);
  });

  it.todo('should set a `key` property');

  it.todo('should throw if attempting to use a non-existent scheme');

  it('should return empty object if no security', () => {
    const operation = multipleSecurities.operation('/no-auth', 'post');

    expect(Object.keys(operation.prepareSecurity())).toHaveLength(0);
  });

  it('should return empty object if security scheme doesnt exist', () => {
    const operation = multipleSecurities.operation('/unknown-scheme', 'post');

    expect(Object.keys(operation.prepareSecurity())).toHaveLength(0);
  });

  it('should return empty if security scheme type doesnt exist', () => {
    const operation = multipleSecurities.operation('/unknown-auth-type', 'post');

    expect(Object.keys(operation.prepareSecurity())).toHaveLength(0);
  });
});

describe('#getHeaders()', () => {
  it('should return an object containing request headers if params exist', () => {
    const operation = petstore.operation('/pet/{petId}', 'delete');

    expect(operation.getHeaders()).toMatchObject({
      request: ['Authorization', 'api_key'],
      response: [],
    });
  });

  it('should return an object containing content-type request header if media types exist in request body', () => {
    const operation = petstore.operation('/pet', 'post');

    expect(operation.getHeaders()).toMatchObject({
      request: ['Authorization', 'Content-Type'],
      response: [],
    });
  });

  it('should return an object containing accept and content-type headers if media types exist in response', () => {
    const operation = petstore.operation('/pet/findByStatus', 'get');

    expect(operation.getHeaders()).toMatchObject({
      request: ['Authorization', 'Accept'],
      response: ['Content-Type'],
    });
  });

  it('should return an object containing request headers if security exists', () => {
    const operation = multipleSecurities.operation('/multiple-combo-auths', 'post');

    expect(operation.getHeaders()).toMatchObject({
      request: ['testKey', 'Authorization'],
      response: [],
    });
  });

  it('should return a Cookie header if security is located in cookie scheme', () => {
    const operation = referenceSpec.operation('/2.0/users/{username}', 'get');

    expect(operation.getHeaders()).toMatchObject({
      request: ['Authorization', 'Cookie', 'Accept'],
      response: ['Content-Type'],
    });
  });

  describe('authorization headers', () => {
    it.each([
      ['HTTP Basic', '/anything/basic', 'post'],
      ['HTTP Bearer', '/anything/bearer', 'post'],
      ['OAuth2', '/anything/oauth2', 'post'],
    ])('should find an authorization header for a %s request', (_, path, method) => {
      const operation = securities.operation(path, method as HttpMethods);
      const headers = operation.getHeaders();

      expect(headers.request).toContain('Authorization');
    });
  });

  it('should target parameter refs and return names if applicable', () => {
    const operation = referenceSpec.operation('/2.0/repositories/{username}/{slug}/pullrequests', 'get');

    expect(operation.getHeaders()).toMatchObject({
      request: ['hostname', 'Accept'],
      response: ['Content-Type'],
    });
  });

  it('should include common header parameters from the path item, including `$ref` parameters', () => {
    const oas = Oas.init({
      openapi: '3.1.0',
      info: { title: 'common header params', version: '1.0.0' },
      paths: {
        '/pets': {
          parameters: [
            { name: 'X-Trace-Id', in: 'header', schema: { type: 'string' } },
            { $ref: '#/components/parameters/tenantHeader' },
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
          ],
          get: {
            responses: { 200: { description: 'OK' } },
          },
        },
      },
      components: {
        parameters: {
          tenantHeader: {
            name: 'X-Tenant-Id',
            in: 'header',
            schema: { type: 'string' },
          },
        },
      },
    });

    expect(oas.operation('/pets', 'get').getHeaders()).toStrictEqual({
      request: ['X-Trace-Id', 'X-Tenant-Id'],
      response: [],
    });
  });

  it('should only list a header once when declared on both the path item and the operation', () => {
    const oas = Oas.init({
      openapi: '3.1.0',
      info: { title: 'duplicate header params', version: '1.0.0' },
      paths: {
        '/pets': {
          parameters: [
            { name: 'X-Request-Id', in: 'header', schema: { type: 'string' } },
            { name: 'X-Common-Only', in: 'header', schema: { type: 'string' } },
          ],
          get: {
            parameters: [{ name: 'X-Request-Id', in: 'header', required: true, schema: { type: 'string' } }],
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    });

    expect(oas.operation('/pets', 'get').getHeaders()).toStrictEqual({
      request: ['X-Request-Id', 'X-Common-Only'],
      response: [],
    });
  });

  it('should include common header parameters from a webhook path item', () => {
    const oas = Oas.init({
      openapi: '3.1.0',
      info: { title: 'webhook header params', version: '1.0.0' },
      paths: {},
      webhooks: {
        newPet: {
          parameters: [{ name: 'X-Hook-Secret', in: 'header', schema: { type: 'string' } }],
          post: {
            responses: { 200: { description: 'OK' } },
          },
        },
      },
    });

    expect(oas.operation('newPet', 'post', { isWebhook: true }).getHeaders()).toStrictEqual({
      request: ['X-Hook-Secret'],
      response: [],
    });
  });

  it('should not fail if there are no responses', () => {
    const operation = oas31NoResponses.operation('/pet/{petId}', 'delete');

    expect(operation.getHeaders()).toMatchObject({
      request: ['Authorization', 'api_key'],
      response: [],
    });
  });
});

describe('#hasOperationId()', () => {
  it('should return true if one exists', () => {
    const operation = petstore.operation('/pet/{petId}', 'delete');

    expect(operation.hasOperationId()).toBe(true);
  });

  it('should return false if one does not exist', () => {
    const operation = multipleSecurities.operation('/multiple-combo-auths-duped', 'get');

    expect(operation.hasOperationId()).toBe(false);
  });

  it("should return false if one is present but it's empty", () => {
    const spec = Oas.init({
      openapi: '3.1.0',
      info: {
        title: 'testing',
        version: '1.0.0',
      },
      paths: {
        '/anything': {
          get: {
            operationId: '',
          },
        },
      },
    });

    const operation = spec.operation('/anything', 'get');

    expect(operation.hasOperationId()).toBe(false);
  });

  describe('and we are using the static method instead of the instance', () => {
    it('should return true if one exists', () => {
      const operation = petstore.operation('/pet/{petId}', 'delete');

      expect(Operation.hasOperationId(operation.schema)).toBe(true);
    });
  });
});

describe('#getOperationId()', () => {
  it('should return an operation id if one exists', () => {
    const operation = petstore.operation('/pet/{petId}', 'delete');

    expect(operation.getOperationId()).toBe('deletePet');
  });

  it('should create one if one does not exist', () => {
    const operation = multipleSecurities.operation('/multiple-combo-auths-duped', 'get');

    expect(operation.getOperationId()).toBe('get_multiple-combo-auths-duped');
  });

  it('should not sanitize underscores by default', () => {
    const spec = Oas.init({
      openapi: '3.1.0',
      info: {
        title: 'testing',
        version: '1.0.0',
      },
      paths: {
        '/ac_eq_hazard/18.0': {
          post: {},
        },
      },
    });

    const operation = spec.operation('/ac_eq_hazard/18.0', 'post');

    expect(operation.getOperationId()).toBe('post_ac-eq-hazard-18-0');
  });

  describe('options', () => {
    describe('given a path without an operationId', () => {
      it.each([
        ['camelCase', 'getMultipleComboAuthsDuped'],
        ['friendlyCase', 'getMultipleComboAuthsDuped'],
      ])('%s', (option, expected) => {
        const operation = multipleSecurities.operation('/multiple-combo-auths-duped', 'get');

        expect(operation.getOperationId({ [option]: true })).toBe(expected);
      });
    });

    describe('given a path with underscores', () => {
      it.each([
        ['camelCase', 'postAc_eq_hazard180'],
        ['friendlyCase', 'postAcEqHazard180'],
      ])('%s', (option, expected) => {
        const spec = createOasForPaths({
          '/ac_eq_hazard/18.0': {
            post: {
              responses: {},
            },
          },
        });

        const operation = spec.operation('/ac_eq_hazard/18.0', 'post');

        expect(operation.getOperationId({ [option]: true })).toBe(expected);
      });
    });

    describe('given a path that begins with a prefix matching the http method its associated with', () => {
      it.each([
        ['camelCase', 'getPets'],
        ['friendlyCase', 'getPets'],
      ])('%s', (option, expected) => {
        const spec = createOasForPaths({
          '/get-pets': {
            get: {
              responses: {},
            },
          },
        });

        const operation = spec.operation('/get-pets', 'get');

        expect(operation.getOperationId({ [option]: true })).toBe(expected);
      });
    });

    describe('given a path that begins with double forward slashes', () => {
      it.each([
        ['camelCase', 'getCandidateCandidate_id'],
        ['friendlyCase', 'getCandidateId'],
      ])('%s', (option, expected) => {
        const spec = createOasForPaths({
          '//candidate/{candidate_id}/': {
            get: {
              responses: {},
            },
          },
        });

        const operation = spec.operation('/candidate/{candidate_id}/', 'get');

        expect(operation.getOperationId({ [option]: true })).toBe(expected);
      });
    });

    describe('given an operationId that we already consider to be good enough', () => {
      it.each([
        ['camelCase', 'exchangeRESTAPI_GetAccounts'],
        ['friendlyCase', 'exchangeRESTAPIGetAccounts'],
      ])('%s', (option, expected) => {
        const spec = createOasForPaths({
          '/anything': {
            get: {
              // This operationID is already fine to use as a JS method accessor we're just slightly
              // modifying it so it fits as a method accessor.
              operationId: 'ExchangeRESTAPI_GetAccounts',
              responses: {},
            },
          },
        });

        const operation = spec.operation('/anything', 'get');

        expect(operation.getOperationId({ [option]: true })).toBe(expected);
      });
    });

    describe('given an operationId that contains non-alphanumeric characters', () => {
      it.each([
        ['camelCase', 'findPetsByStatus'],
        ['friendlyCase', 'findPetsByStatus'],
      ])('%s', (option, expected) => {
        const spec = createOasForPaths({
          '/anything': {
            get: {
              // This mess of a string is intentionally nasty so we can be sure that we're not
              // including anything that wouldn't look right as an operationID for a potential method
              // accessor in `api`.
              operationId: 'find/?*!@#$%^&*()-=.,<>+[]{}\\|pets-by-status',
              responses: {},
            },
          },
        });

        const operation = spec.operation('/anything', 'get');

        expect(operation.getOperationId({ [option]: true })).toBe(expected);
      });
    });

    describe('given an operationId that ends in non-alphanumeric characters', () => {
      it.each([
        ['camelCase', 'findPetsByStatusDeprecated'],
        ['friendlyCase', 'findPetsByStatusDeprecated'],
      ])('%s', (option, expected) => {
        const spec = createOasForPaths({
          '/anything': {
            get: {
              operationId: 'find pets by status (deprecated?*!@#$%^&*()-=.,<>+[]{})',
              responses: {},
            },
          },
        });

        const operation = spec.operation('/anything', 'get');

        expect(operation.getOperationId({ [option]: true })).toBe(expected);
      });
    });

    describe('given an operationId that begins with non-alphanumeric characters', () => {
      it.each([
        ['camelCase', 'findPetsByStatus'],
        ['friendlyCase', 'findPetsByStatus'],
      ])('%s', (option, expected) => {
        const spec = createOasForPaths({
          '/anything': {
            get: {
              operationId: '(?*!@#$%^&*()-=.,<>+[]{}) find pets by status',
              responses: {},
            },
          },
        });

        const operation = spec.operation('/anything', 'get');

        expect(operation.getOperationId({ [option]: true })).toBe(expected);
      });
    });

    describe('given an operationId that begins with a number', () => {
      it.each([
        ['camelCase', '_400oD_Browse_by_Date_Feed'],
        ['friendlyCase', '_400oDBrowseByDateFeed'],
      ])('%s', (option, expected) => {
        const spec = createOasForPaths({
          '/anything': {
            get: {
              operationId: '400oD_Browse_by_Date_Feed',
              responses: {},
            },
          },
        });

        const operation = spec.operation('/anything', 'get');

        expect(operation.getOperationId({ [option]: true })).toBe(expected);
      });
    });

    describe('`friendlyCase`', () => {
      it('should not create an operationId that includes the same word in a consecutive sequence', () => {
        const spec = createOasForPaths({
          '/pet/{pet}/adoption': {
            post: {
              responses: {},
            },
          },
        });

        const operation = spec.operation('/pet/{pet}/adoption', 'post');

        expect(operation.getOperationId({ friendlyCase: true })).toBe('postPetAdoption');
      });
    });

    describe('`customGenerator`', () => {
      it('should use the custom generator when an operationId does not exist', () => {
        const spec = createOasForPaths({
          '/pet/{petId}': {
            get: {
              responses: {},
            },
          },
        });

        const operation = spec.operation('/pet/{petId}', 'get');

        expect(
          operation.getOperationId({
            customGenerator: (path, method) => `${method}:${path}`,
          }),
        ).toBe('get:/pet/{petId}');
      });

      it('should pass the operation schema to the custom generator', () => {
        const spec = createOasForPaths({
          '/pet': {
            post: {
              summary: 'Add a new pet',
              responses: {},
            },
          },
        });

        const operation = spec.operation('/pet', 'post');

        expect(
          operation.getOperationId({
            customGenerator: (path, method, schema) => `${method} ${path} ${schema.summary}`,
          }),
        ).toBe('post /pet Add a new pet');
      });

      it('should not override an operationId that already exists', () => {
        const operation = petstore.operation('/pet/{petId}', 'delete');
        let called = false;

        expect(
          operation.getOperationId({
            customGenerator: () => {
              called = true;
              return 'customId';
            },
          }),
        ).toBe('deletePet');
        expect(called).toBe(false);
      });

      it('should fall back to the default generation if the custom generator returns an empty string', () => {
        const operation = multipleSecurities.operation('/multiple-combo-auths-duped', 'get');

        expect(operation.getOperationId({ customGenerator: () => '' })).toBe('get_multiple-combo-auths-duped');
      });

      it('should take precedence over `friendlyCase`', () => {
        const operation = multipleSecurities.operation('/multiple-combo-auths-duped', 'get');

        expect(operation.getOperationId({ friendlyCase: true, customGenerator: () => 'customId' })).toBe('customId');
      });
    });
  });

  describe('and we are using the static method instead of the instance', () => {
    it('should return an operation id if one exists', () => {
      const operation = petstore.operation('/pet/{petId}', 'delete');

      expect(Operation.getOperationId(operation.path, operation.method, operation.schema)).toBe('deletePet');
    });
  });
});

describe('#getTags()', () => {
  it('should return tags if tags exist', () => {
    const operation = petstore.operation('/pet', 'post');

    expect(operation.getTags()).toStrictEqual([
      {
        name: 'pet',
        description: 'Everything about your Pets',
        externalDocs: { description: 'Find out more', url: 'http://swagger.io' },
      },
    ]);
  });

  it("should not return any tag metadata with the tag if it isn't defined at the OAS level", () => {
    const spec = Oas.init({
      openapi: '3.0.0',
      info: {
        title: 'testing',
        version: '1.0.0',
      },
      paths: {
        '/': {
          get: {
            tags: ['dogs'],
            responses: {
              200: {
                description: 'OK',
              },
            },
          },
        },
      },
    });

    const operation = spec.operation('/', 'get');

    expect(operation.getTags()).toStrictEqual([{ name: 'dogs' }]);
  });

  it('should return an empty array if no tags are present', () => {
    const spec = Oas.init({
      openapi: '3.0.0',
      info: { title: 'testing', version: '1.0.0' },
      paths: {
        '/': {
          get: {
            responses: {
              200: {
                description: 'OK',
              },
            },
          },
        },
      },
    });

    const operation = spec.operation('/', 'get');

    expect(operation.getTags()).toHaveLength(0);
  });
});

describe('#isDeprecated()', () => {
  it('should return deprecated flag if present', () => {
    const operation = deprecatedSchema.operation('/anything', 'post');

    expect(operation.isDeprecated()).toBe(true);
  });

  it('should return false if no deprecated flag is present', () => {
    const operation = petstore.operation('/pet/{petId}', 'delete');

    expect(operation.isDeprecated()).toBe(false);
  });
});

describe('#hasParameters()', () => {
  it('should return true on an operation with parameters', () => {
    const operation = petstore.operation('/pet/{petId}', 'delete');

    expect(operation.hasParameters()).toBe(true);
  });

  it('should return false on an operation without any parameters', () => {
    const operation = petstore.operation('/pet', 'put');

    expect(operation.hasParameters()).toBe(false);
  });

  describe('callbacks', () => {
    it('should return parameters', () => {
      const operation = callbackSchema.operation('/callbacks', 'get');
      const callback = operation.getCallback(
        'multipleCallback',
        '{$request.multipleMethod.queryUrl}',
        'post',
      ) as Callback;

      expect(callback.hasParameters()).toBe(true);
    });

    it('should return an empty array if there are none', () => {
      const operation = callbackSchema.operation('/callbacks', 'get');
      const callback = operation.getCallback(
        'multipleCallback',
        '{$request.multipleExpression.queryUrl}',
        'post',
      ) as Callback;

      expect(callback.hasParameters()).toBe(false);
    });
  });
});

describe('#getParameters()', () => {
  it('should return parameters', () => {
    const operation = petstore.operation('/pet/{petId}', 'delete');

    expect(operation.getParameters()).toHaveLength(2);
  });

  it('should support retrieving common parameters', () => {
    const operation = parametersCommon.operation('/anything/{id}', 'post');

    expect(operation.getParameters()).toHaveLength(3);
  });

  it('should retrieve common parameters from a referenced Path Item', () => {
    const oas = Oas.init({
      openapi: '3.1.0',
      info: { title: 'path item ref parameters', version: '1.0.0' },
      paths: {
        '/pets/{petId}': {
          $ref: '#/components/pathItems/petById',
        },
      },
      components: {
        pathItems: {
          petById: {
            parameters: [
              {
                name: 'petId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
              {
                name: 'verbose',
                in: 'query',
                schema: { type: 'boolean' },
              },
            ],
            get: {
              responses: { 200: { description: 'OK' } },
            },
          },
        },
      },
    });

    expect(oas.operation('/pets/{petId}', 'get').getParameters()).toStrictEqual([
      expect.objectContaining({ name: 'petId', in: 'path' }),
      expect.objectContaining({ name: 'verbose', in: 'query' }),
    ]);
  });

  it('should retrieve common parameters from a webhook Path Item, including `$ref` targets', () => {
    const oas = Oas.init({
      openapi: '3.1.0',
      info: { title: 'webhook parameters', version: '1.0.0' },
      paths: {},
      webhooks: {
        inlineHook: {
          parameters: [
            {
              name: 'X-Hook-Secret',
              in: 'header',
              required: true,
              schema: { type: 'string' },
            },
          ],
          post: {
            responses: { 200: { description: 'OK' } },
          },
        },
        referencedHook: {
          $ref: '#/components/pathItems/referencedHook',
        },
      },
      components: {
        pathItems: {
          referencedHook: {
            parameters: [
              {
                name: 'X-Delivery-Id',
                in: 'header',
                required: true,
                schema: { type: 'string' },
              },
            ],
            post: {
              responses: { 200: { description: 'OK' } },
            },
          },
        },
      },
    });

    expect(oas.operation('inlineHook', 'post', { isWebhook: true }).getParameters()).toStrictEqual([
      expect.objectContaining({ name: 'X-Hook-Secret', in: 'header' }),
    ]);
    expect(oas.operation('referencedHook', 'post', { isWebhook: true }).getParameters()).toStrictEqual([
      expect.objectContaining({ name: 'X-Delivery-Id', in: 'header' }),
    ]);
  });

  it('should return an empty array if there are none', () => {
    const operation = petstore.operation('/pet', 'put');

    expect(operation.getParameters()).toHaveLength(0);
  });

  describe('callbacks', () => {
    it('should return parameters', () => {
      const operation = callbackSchema.operation('/callbacks', 'get');
      const callback = operation.getCallback(
        'multipleCallback',
        '{$request.multipleMethod.queryUrl}',
        'post',
      ) as Callback;

      expect(callback.getParameters()).toHaveLength(1);
    });

    it('should support retrieving common parameters', () => {
      const operation = callbackSchema.operation('/callbacks', 'get');
      const callback = operation.getCallback(
        'multipleCallback',
        '{$request.multipleMethod.queryUrl}',
        'get',
      ) as Callback;

      expect(callback.getParameters()).toHaveLength(2);
    });

    it('should return an empty array if there are none', () => {
      const operation = callbackSchema.operation('/callbacks', 'get');
      const callback = operation.getCallback(
        'multipleCallback',
        '{$request.multipleExpression.queryUrl}',
        'post',
      ) as Callback;

      expect(callback.getParameters()).toHaveLength(0);
    });

    it('should lazily dereference callback operation and common parameter refs', () => {
      const oas = Oas.init({
        openapi: '3.1.0',
        info: {
          title: 'Callback parameter refs',
          version: '1.0.0',
        },
        paths: {
          '/callbacks': {
            get: {
              callbacks: {
                myCallback: {
                  '{$request.query.callbackUrl}': {
                    parameters: [
                      {
                        $ref: '#/components/parameters/commonHeader',
                      },
                    ],
                    post: {
                      parameters: [
                        {
                          $ref: '#/components/parameters/operationQuery',
                        },
                      ],
                      responses: {
                        '204': {
                          description: 'No content',
                        },
                      },
                    },
                  },
                },
              },
              responses: {
                '200': {
                  description: 'ok',
                },
              },
            },
          },
        },
        components: {
          parameters: {
            commonHeader: {
              name: 'x-trace-id',
              in: 'header',
              required: false,
              schema: {
                type: 'string',
              },
            },
            operationQuery: {
              name: 'verbose',
              in: 'query',
              required: false,
              schema: {
                type: 'boolean',
              },
            },
          },
        },
      });

      const operation = oas.operation('/callbacks', 'get');
      const callback = operation.getCallback('myCallback', '{$request.query.callbackUrl}', 'post') as Callback;

      expect(callback.getParameters()).toStrictEqual([
        expect.objectContaining({ name: 'verbose', in: 'query' }),
        expect.objectContaining({ name: 'x-trace-id', in: 'header' }),
      ]);
    });
  });
});

describe('#hasRequiredParameters()', () => {
  it('should return true if some parameters are required', () => {
    expect(readme.operation('/api-specification', 'get').hasRequiredParameters()).toBe(false);
  });

  it('should return false if there are no parameters', () => {
    expect(petstore.operation('/store/inventory', 'get').hasRequiredParameters()).toBe(false);
  });
});

describe('#getParametersAsJSONSchema()', () => {
  it('should return json schema', () => {
    const operation = petstore.operation('/pet', 'put');

    expect(operation.getParametersAsJSONSchema()).toMatchSnapshot();
  });
});

describe('#hasRequestBody()', () => {
  it('should return true on an operation with a requestBody', () => {
    const operation = petstore.operation('/pet', 'put');

    expect(operation.hasRequestBody()).toBe(true);
  });

  it('should return false on an operation without a requestBody', () => {
    const operation = petstore.operation('/pet/findByStatus', 'get');

    expect(operation.hasRequestBody()).toBe(false);
  });
});

describe('#getRequestBodyMediaTypes()', () => {
  it('should return an empty array if no requestBody is present', () => {
    const operation = petstoreNondereferenced.operation('/pet/findByStatus', 'get');

    expect(operation.getRequestBodyMediaTypes()).toHaveLength(0);
  });

  it('should lazily dereference an operation with a requestBody $ref pointer', () => {
    const operation = petstoreNondereferenced.operation('/anything', 'post');

    expect(operation.getRequestBodyMediaTypes()).toStrictEqual(['application/json']);
  });

  it('should return the available requestBody media types', () => {
    const operation = petstore.operation('/pet', 'put');

    expect(operation.getRequestBodyMediaTypes()).toStrictEqual(['application/json', 'application/xml']);
  });
});

describe('#hasRequiredRequestBody()', () => {
  it('should return true on an operation with a required requestBody', () => {
    const operation = petstore.operation('/pet', 'put');

    expect(operation.hasRequiredRequestBody()).toBe(true);
  });

  it('should return true on an optional requestBody payload that required schemas', () => {
    const operation = new Operation(petstore, '/anything', 'post', {
      requestBody: {
        required: false,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['a'],
              properties: {
                a: {
                  type: 'string',
                },
              },
            },
          },
        },
      },
    });

    expect(operation.hasRequiredRequestBody()).toBe(true);
  });

  it('should return true on an optional `application/x-www-form-urlencoded` requestBody payload that required schemas', () => {
    const operation = new Operation(petstore, '/anything', 'post', {
      requestBody: {
        required: false,
        content: {
          'application/x-www-form-urlencoded': {
            schema: {
              type: 'object',
              required: ['a'],
              properties: {
                a: {
                  type: 'string',
                },
              },
            },
          },
        },
      },
    });

    expect(operation.hasRequiredRequestBody()).toBe(true);
  });

  it('should return false on an operation without a requestBody', () => {
    const operation = petstore.operation('/pet/findByStatus', 'get');

    expect(operation.hasRequiredRequestBody()).toBe(false);
  });

  it('should lazily dereference a request body $ref pointer and return true if its required', () => {
    const operation = petstoreNondereferenced.operation('/anything', 'post');

    expect(operation.hasRequiredRequestBody()).toBe(true);
  });
});

describe('#getRequestBody()', () => {
  it('should return false on an operation without a requestBody', () => {
    const operation = petstore.operation('/pet/findByStatus', 'get');

    expect(operation.getRequestBody('application/json')).toBe(false);
  });

  it('should return false on an operation without the specified requestBody media type', () => {
    const operation = petstore.operation('/pet', 'put');

    expect(operation.getRequestBody('text/xml')).toBe(false);
  });

  it('should return the specified requestBody media type', () => {
    const oas = Oas.init(structuredClone(petstoreSpec));
    const operation = oas.operation('/pet', 'put');

    expect(operation.getRequestBody('application/json')).toStrictEqual({
      mediaType: 'application/json',
      mediaTypeObject: {
        schema: {
          $ref: '#/components/schemas/Pet',
        },
      },
      description: 'Pet object that needs to be added to the store',
    });
  });

  it('should lazily dereference a found requestBody $ref pointer', () => {
    const oas = Oas.init(structuredClone(petstoreNondereferencedSpec));
    const operation = oas.operation('/anything', 'post');

    // Sanity check to ensure that our resulting request body isn't this `requestBodies` reference.
    expect(oas.api?.paths?.['/anything']?.post?.requestBody).toStrictEqual({
      $ref: '#/components/requestBodies/Pet',
    });

    expect(operation.getRequestBody('application/json')).toStrictEqual({
      description: undefined,
      mediaType: 'application/json',
      mediaTypeObject: {
        schema: {
          $ref: '#/components/schemas/Pet',
        },
      },
    });
  });

  describe('should support retrieval without a given media type', () => {
    it('should return false on an operation without a requestBody', () => {
      const operation = petstore.operation('/pet/findByStatus', 'get');

      expect(operation.getRequestBody()).toBe(false);
    });

    it('should prefer `application/json` media types', () => {
      const operation = petstore.operation('/pet', 'put');

      expect(operation.getRequestBody()).toStrictEqual({
        mediaType: 'application/json',
        mediaTypeObject: { schema: expect.any(Object) },
        description: 'Pet object that needs to be added to the store',
      });
    });

    it('should prefer other JSON-like media types when `application/json` is not present', () => {
      const oas = Oas.init(petstore.getDefinition());
      const op = new Operation(oas, '/json-like', 'post', {
        requestBody: {
          content: {
            'text/plain': { schema: { type: 'string' } },
            'application/vnd.api+json': { schema: { type: 'object' } },
          },
        },
      });

      expect(op.getRequestBody()).toStrictEqual({
        description: undefined,
        mediaType: 'application/vnd.api+json',
        mediaTypeObject: { schema: { type: 'object' } },
      });
    });

    it('should pick first available if no json-like media types present', () => {
      const operation = petstore.operation('/pet/{petId}', 'post');

      expect(operation.getRequestBody()).toStrictEqual({
        description: undefined,
        mediaType: 'application/x-www-form-urlencoded',
        mediaTypeObject: { schema: expect.any(Object) },
      });
    });

    it('should return false when requestBody has no content types', () => {
      const oas = Oas.init(petstore.getDefinition());
      const op = new Operation(oas, '/empty-content', 'post', {
        requestBody: {
          content: {},
        },
      });

      expect(op.getRequestBody()).toBe(false);
    });

    it('should include the description when present', () => {
      const oas = Oas.init(petstore.getDefinition());
      const op = new Operation(oas, '/with-desc', 'post', {
        requestBody: {
          description: 'A request body description',
          content: {
            'application/json': { schema: { type: 'object' } },
          },
        },
      });

      expect(op.getRequestBody()).toStrictEqual({
        mediaType: 'application/json',
        mediaTypeObject: { schema: { type: 'object' } },
        description: 'A request body description',
      });
    });

    it('should resolve an OpenAPI 3.2 request body content `$ref`', () => {
      const oas = Oas.init({
        openapi: '3.2.0',
        info: { title: 'media types', version: '1.0.0' },
        paths: {
          '/files': {
            post: {
              requestBody: {
                description: 'A file',
                content: {
                  'application/json': { $ref: '#/components/mediaTypes/File' },
                },
              },
              responses: { '201': { description: 'Created' } },
            },
          },
        },
        components: {
          mediaTypes: {
            File: { schema: { $ref: '#/components/schemas/File' } },
          },
        },
      });

      expect(oas.operation('/files', 'post').getRequestBody('application/json')).toStrictEqual({
        description: 'A file',
        mediaType: 'application/json',
        mediaTypeObject: { schema: { $ref: '#/components/schemas/File' } },
      });
    });

    it('should return false when a request body content `$ref` does not resolve', () => {
      const oas = Oas.init({
        openapi: '3.2.0',
        info: { title: 'media types', version: '1.0.0' },
        paths: {
          '/files': {
            post: {
              requestBody: {
                content: {
                  'application/json': { $ref: '#/components/mediaTypes/Missing' },
                },
              },
              responses: { '201': { description: 'Created' } },
            },
          },
        },
      });

      expect(oas.operation('/files', 'post').getRequestBody('application/json')).toBe(false);
    });

    it('should omit the description when not present', () => {
      const oas = Oas.init(petstore.getDefinition());
      const op = new Operation(oas, '/no-desc', 'post', {
        requestBody: {
          content: {
            'application/json': { schema: { type: 'object' } },
          },
        },
      });

      expect(op.getRequestBody()).toStrictEqual({
        description: undefined,
        mediaType: 'application/json',
        mediaTypeObject: { schema: { type: 'object' } },
      });
    });
  });
});

describe('#getResponseByStatusCode()', () => {
  it('should return false if the status code doesnt exist', () => {
    const operation = petstore.operation('/pet/findByStatus', 'get');

    expect(operation.getResponseByStatusCode(202)).toBe(false);
  });

  it('should return the response', () => {
    const operation = petstore.operation('/pet/findByStatus', 'get');

    expect(operation.getResponseByStatusCode(200)).toStrictEqual({
      description: 'successful operation',
      content: {
        'application/json': {
          schema: {
            type: 'array',
            items: expect.any(Object),
          },
        },
        'application/xml': {
          schema: {
            type: 'array',
            items: expect.any(Object),
          },
        },
      },
    });
  });
});

describe('#getResponseStatusCodes()', () => {
  it('should return all valid status codes for a response', () => {
    const operation = petstore.operation('/pet/findByStatus', 'get');

    expect(operation.getResponseStatusCodes()).toStrictEqual(['200', '400']);
  });

  it('should return an empty array if there are no responses', () => {
    const operation = petstore.operation('/pet/findByStatus', 'doesnotexist' as HttpMethods);

    expect(operation.getResponseStatusCodes()).toStrictEqual([]);
  });

  it('should support lazy `$ref` resolutions and not return extension properties like x-readme-ref-name as status codes', () => {
    const operation = responsesRefExtension.operation('/jobs', 'post');

    expect(operation.getResponseStatusCodes()).toStrictEqual(['200', '400']);
  });
});

describe('#getResponseContentTypes()', () => {
  it('should return all content types from response content', () => {
    const operation = petstore.operation('/pet/findByStatus', 'get');

    expect(operation.getResponseContentTypes()).toStrictEqual(['application/xml', 'application/json']);
  });

  it('should return an empty array if there are no responses', () => {
    const operation = petstore.operation('/pet/findByStatus', 'delete');

    expect(operation.getResponseContentTypes()).toHaveLength(0);
  });

  it('should return an empty array when responses have no content', () => {
    const oas = createOasForPaths({
      '/': {
        get: {
          responses: {
            '200': { description: 'OK' },
            '404': { description: 'Not found' },
          },
        },
      },
    });
    const operation = oas.operation('/', 'get');

    expect(operation.getResponseContentTypes()).toHaveLength(0);
  });

  it('should deduplicate content types across multiple responses', () => {
    const oas = createOasForPaths({
      '/': {
        get: {
          responses: {
            '200': {
              description: 'OK',
              content: {
                'application/json': { schema: { type: 'object' } },
                'application/xml': { schema: { type: 'object' } },
              },
            },
            '400': {
              description: 'Bad request',
              content: {
                'application/json': { schema: { type: 'object' } },
              },
            },
          },
        },
      },
    });
    const operation = oas.operation('/', 'get');

    expect(operation.getResponseContentTypes()).toStrictEqual(['application/json', 'application/xml']);
  });
});

describe('#hasCallbacks()', () => {
  it('should return true on an operation with callbacks', () => {
    const operation = callbackSchema.operation('/callbacks', 'get');

    expect(operation.hasCallbacks()).toBe(true);
  });

  it('should return false on an operation without callbacks', () => {
    const operation = petstore.operation('/pet/findByStatus', 'get');

    expect(operation.hasCallbacks()).toBe(false);
  });
});

describe('#getCallback()', () => {
  it('should return an operation from a callback if it exists', () => {
    const operation = callbackSchema.operation('/callbacks', 'get');
    const callback = operation.getCallback(
      'multipleCallback',
      '{$request.multipleMethod.queryUrl}',
      'post',
    ) as Callback;

    expect(callback.identifier).toBe('multipleCallback');
    expect(callback.method).toBe('post');
    expect(callback.path).toBe('{$request.multipleMethod.queryUrl}');
    expect(callback).toBeInstanceOf(Callback);

    expect(callback.parentSchema).toStrictEqual({
      summary: '[common] callback summary',
      description: '[common] callback description',
      parameters: expect.any(Array),
      post: {
        description: '[post] callback description',
        summary: '[post] callback summary',
        requestBody: expect.any(Object),
        responses: expect.any(Object),
      },
      get: {
        description: '[get] callback description',
        summary: '[get] callback summary',
        parameters: expect.any(Array),
        responses: expect.any(Object),
      },
    });
  });

  it('should return false if that callback doesnt exist', () => {
    const operation = callbackSchema.operation('/callbacks', 'get');

    expect(operation.getCallback('fakeCallback', 'doesntExist', 'get')).toBe(false);
  });

  it('should return a callback under the OpenAPI 3.2 `query` field', () => {
    const oas = Oas.init({
      openapi: '3.2.0',
      info: { version: '1.0.0', title: '`query` callbacks' },
      paths: {
        '/events': {
          post: {
            callbacks: {
              onSearch: {
                '{$request.body#/url}': {
                  query: {
                    operationId: 'searchCallback',
                    responses: { 200: { description: 'OK' } },
                  },
                },
              },
            },
            responses: { 200: { description: 'ok' } },
          },
        },
      },
    });

    const operation = oas.operation('/events', 'post');
    const callback = operation.getCallback('onSearch', '{$request.body#/url}', 'query') as Callback;

    expect(callback).toBeInstanceOf(Callback);
    expect(callback.method).toBe('query');
    expect(callback.getOperationId()).toBe('searchCallback');
  });

  it('should return a callback under an OpenAPI 3.2 `additionalOperations` method', () => {
    const oas = Oas.init({
      openapi: '3.2.0',
      info: { version: '1.0.0', title: 'custom method callbacks' },
      paths: {
        '/events': {
          post: {
            callbacks: {
              onNotify: {
                '{$request.body#/url}': {
                  additionalOperations: {
                    NOTIFY: {
                      operationId: 'notifyCallback',
                      responses: { 200: { description: 'OK' } },
                    },
                  },
                },
              },
            },
            responses: { 200: { description: 'ok' } },
          },
        },
      },
    });

    const operation = oas.operation('/events', 'post');
    const callback = operation.getCallback('onNotify', '{$request.body#/url}', 'NOTIFY') as Callback;

    expect(callback).toBeInstanceOf(Callback);
    expect(callback.method).toBe('NOTIFY');
    expect(callback.getOperationId()).toBe('notifyCallback');
  });
});

describe('#getCallbacks()', () => {
  it('should return an array of operations created from each callback', () => {
    const operation = callbackSchema.operation('/callbacks', 'get');
    const callbacks = operation.getCallbacks();

    expect(callbacks).toHaveLength(4);
    expect(callbacks.every(cb => cb instanceof Callback)).toBe(true);
  });

  it('should return an empty array if theres no callbacks', () => {
    const operation = petstore.operation('/pet', 'put');

    expect(operation.getCallbacks()).toHaveLength(0);
  });

  it('should include callbacks under the OpenAPI 3.2 `query` field', () => {
    const oas = Oas.init({
      openapi: '3.2.0',
      info: { version: '1.0.0', title: '`query` callbacks' },
      paths: {
        '/events': {
          post: {
            callbacks: {
              onSearch: {
                '{$request.body#/url}': {
                  query: {
                    operationId: 'searchCallback',
                    responses: { 200: { description: 'OK' } },
                  },
                },
              },
            },
            responses: { 200: { description: 'ok' } },
          },
        },
      },
    });

    const callbacks = oas.operation('/events', 'post').getCallbacks();

    expect(callbacks).toHaveLength(1);
    expect(callbacks[0]).toBeInstanceOf(Callback);
    expect(callbacks[0].method).toBe('query');
    expect(callbacks[0].getOperationId()).toBe('searchCallback');
  });

  it('should include callbacks under an OpenAPI 3.2 `additionalOperations` method', () => {
    const oas = Oas.init({
      openapi: '3.2.0',
      info: { version: '1.0.0', title: 'custom method callbacks' },
      paths: {
        '/events': {
          post: {
            callbacks: {
              onNotify: {
                '{$request.body#/url}': {
                  additionalOperations: {
                    NOTIFY: {
                      operationId: 'notifyCallback',
                      responses: { 200: { description: 'OK' } },
                    },
                  },
                },
              },
            },
            responses: { 200: { description: 'ok' } },
          },
        },
      },
    });

    const callbacks = oas.operation('/events', 'post').getCallbacks();

    expect(callbacks).toHaveLength(1);
    expect(callbacks[0]).toBeInstanceOf(Callback);
    expect(callbacks[0].method).toBe('NOTIFY');
    expect(callbacks[0].getOperationId()).toBe('notifyCallback');
  });

  it('should dereference a callback identifier `$ref` in getCallback()', () => {
    const callback = callbackIdentifierRefOas()
      .operation('/events', 'post')
      .getCallback('onEvent', '{$request.body#/callbackUrl}', 'post') as Callback;

    expect(callback).toBeInstanceOf(Callback);
    expect(callback.getOperationId()).toBe('notifyEvent');
  });

  it('should dereference a callback identifier `$ref` in getCallbacks()', () => {
    const callbacks = callbackIdentifierRefOas().operation('/events', 'post').getCallbacks();

    expect(callbacks).toHaveLength(1);
    expect(callbacks[0].getOperationId()).toBe('notifyEvent');
  });

  it("should return an empty array for the operation if only callbacks present aren't supported HTTP methods", () => {
    const oas = Oas.init({
      openapi: '3.1.0',
      info: {
        version: '1.0.0',
        title: 'operation with just common param callbacks',
      },
      paths: {
        '/anything': {
          post: {
            callbacks: {
              batchSuccess: {
                '{$url}': {
                  // Instead of `post`, `get`, etc being here we just have `summary` and since that
                  // isn't a valid HTTP method we don't have any usable callbacks here to pull back
                  // with `getCallbacks()`.
                  summary: 'Batch call webhook',
                },
              },
            },
          },
        },
      },
    });

    expect(oas.operation('/anything', 'post').getCallbacks()).toStrictEqual([]);
  });
});

describe('#getCallbackExamples()', () => {
  it('should return an array of examples for each callback that has them', () => {
    const operation = callbackSchema.operation('/callbacks', 'get');

    expect(operation.getCallbackExamples()).toHaveLength(3);
  });

  it('should an empty array if there are no callback examples', () => {
    const operation = petstore.operation('/pet', 'put');

    expect(operation.getCallbackExamples()).toHaveLength(0);
  });
});

describe('#hasExtension()', () => {
  it('should return true if the extension exists', () => {
    const operation = petstore.operation('/pet', 'put');
    operation.schema['x-samples-languages'] = false;

    expect(operation.hasExtension('x-samples-languages')).toBe(true);
  });

  it("should return false if the extension doesn't exist", () => {
    const operation = deprecatedSchema.operation('/pet', 'put');

    expect(operation.hasExtension('x-readme')).toBe(false);
  });

  it('should not fail if the Operation instance has no API definition', () => {
    // @ts-expect-error -- mistyping test case
    const operation = Oas.init().operation('/pet', 'put');

    expect(operation.hasExtension('x-readme')).toBe(false);
  });
});

describe('#getExtension()', () => {
  it('should return the extension if it exists', () => {
    const oas = Oas.init({
      ...petstore.getDefinition(),
      'x-readme': {
        'samples-languages': ['js', 'python'],
      },
    });

    const operation = oas.operation('/pet', 'put');
    operation.schema['x-readme'] = {
      'samples-languages': ['php', 'go'],
    };

    expect(operation.getExtension('x-readme')).toStrictEqual({
      'samples-languages': ['php', 'go'],
    });
  });

  it("should return nothing if the extension doesn't exist", () => {
    const operation = deprecatedSchema.operation('/pet', 'put');

    expect(operation.getExtension('x-readme')).toBeUndefined();
  });

  it('should not fail if the Operation instance has no API definition', () => {
    // @ts-expect-error -- mistyping test case
    const operation = Oas.init().operation('/pet', 'put');

    expect(operation.getExtension('x-readme')).toBeUndefined();
  });
});
