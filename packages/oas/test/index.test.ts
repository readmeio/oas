import type { HttpMethods, OpenAPIDocument } from '../src/types.js';

import petstoreSpec from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import serverPathLevelSpec from '@readme/oas-examples/3.0/json/server-path-level.json' with { type: 'json' };
import operationServersSpec from '@readme/oas-examples/3.0/json/server-variables.json' with { type: 'json' };
import webhooksSpec from '@readme/oas-examples/3.1/json/webhooks.json' with { type: 'json' };
import openapi32FeaturesSpec from '@readme/oas-examples/3.2/json/openapi32-features.json' with { type: 'json' };
import { beforeEach, describe, expect, it } from 'vitest';

import Oas from '../src/index.js';
import { Operation, Webhook } from '../src/operation/index.js';

import additionalOperationsSpec from './__datasets__/additional-operations.json' with { type: 'json' };
import multipleSecuritiesSpec from './__datasets__/multiple-securities.json' with { type: 'json' };
import orderedTagsSpec from './__datasets__/ordered-tags.json' with { type: 'json' };
import pathMatchingQuirksSpec from './__datasets__/path-matching-quirks.json' with { type: 'json' };
import pathVariableQuirksSpec from './__datasets__/path-variable-quirks.json' with { type: 'json' };
import pathItemsComponentSpec from './__datasets__/pathitems-component.json' with { type: 'json' };
import petstoreServerVarsSpec from './__datasets__/petstore-server-vars.json' with { type: 'json' };
import serverVariablesSpec from './__datasets__/server-variables.json' with { type: 'json' };
import { createOasForPaths } from './__fixtures__/create-oas.js' with { type: 'json' };

describe('Oas', () => {
  let additionalOps: Oas;
  let multipleSecurities: Oas;
  let openapi32Features: Oas;
  let orderedTags: Oas;
  let pathMatchingQuirks: Oas;
  let pathVariableQuirks: Oas;
  let petstore: Oas;
  let serverVariables: Oas;
  let webhooks: Oas;

  beforeEach(() => {
    additionalOps = Oas.init(structuredClone(additionalOperationsSpec));
    multipleSecurities = Oas.init(structuredClone(multipleSecuritiesSpec));
    openapi32Features = Oas.init(structuredClone(openapi32FeaturesSpec));
    orderedTags = Oas.init(structuredClone(orderedTagsSpec));
    pathMatchingQuirks = Oas.init(structuredClone(pathMatchingQuirksSpec));
    pathVariableQuirks = Oas.init(structuredClone(pathVariableQuirksSpec));
    petstore = Oas.init(structuredClone(petstoreSpec));
    serverVariables = Oas.init(structuredClone(serverVariablesSpec));
    webhooks = Oas.init(structuredClone(webhooksSpec));
  });

  it('should be able to access properties on the class instance', () => {
    expect(petstore.api.info.version).toBe('1.0.0');
  });

  it('should be able to accept an `OpenAPIDocument` in the constructor', () => {
    expect(new Oas(petstoreSpec as OpenAPIDocument).getVersion()).toBe('3.0.0');
  });

  it('should be able to accept a string in the constructor', () => {
    expect(new Oas(JSON.stringify(petstoreSpec)).getVersion()).toBe('3.0.0');
  });

  describe('#init()', () => {
    it('should return an instance of Oas with a user', () => {
      const user = { username: 'buster' };
      const oas = Oas.init(petstoreSpec, user);

      expect(oas).toBeInstanceOf(Oas);
      expect(oas.api).toStrictEqual(petstoreSpec);
      expect(oas.user).toStrictEqual(user);
    });
  });

  describe('.getVersion()', () => {
    it('should be able to identify an OpenAPI definition', () => {
      expect(petstore.getVersion()).toBe('3.0.0');
      expect(webhooks.getVersion()).toBe('3.1.0');
    });

    it('should throw an error if unable to identify', () => {
      expect(() => {
        return Oas.init({}).getVersion();
      }).toThrow('Unable to recognize what specification version this API definition conforms to.');
    });
  });

  describe('.url([selected])', () => {
    it('should trim surrounding whitespace from the url', () => {
      expect(Oas.init({ servers: [{ url: '  http://example.com/' }] }).url()).toBe('http://example.com');
    });

    it('should remove end slash from the server URL', () => {
      expect(Oas.init({ servers: [{ url: 'http://example.com/' }] }).url()).toBe('http://example.com');
    });

    it('should default missing servers array to example.com', () => {
      expect(Oas.init({}).url()).toBe('https://example.com');
    });

    it('should default empty servers array to example.com', () => {
      expect(Oas.init({ servers: [] }).url()).toBe('https://example.com');
    });

    it('should default empty server object to example.com', () => {
      expect(Oas.init({ servers: [{}] }).url()).toBe('https://example.com');
    });

    it('should add https:// if url starts with //', () => {
      expect(Oas.init({ servers: [{ url: '//example.com' }] }).url()).toBe('https://example.com');
    });

    it('should add https:// if url does not start with a protocol', () => {
      expect(Oas.init({ servers: [{ url: 'example.com' }] }).url()).toBe('https://example.com');
    });

    it('should add https:// if a path contains double slashes', () => {
      expect(Oas.init({ servers: [{ url: 'api.example.com/v1//users' }] }).url()).toBe(
        'https://api.example.com/v1//users',
      );
    });

    it('should accept an index for servers selection', () => {
      expect(Oas.init({ servers: [{ url: 'example.com' }, { url: 'https://api.example.com' }] }).url(1)).toBe(
        'https://api.example.com',
      );
    });

    it('should default to first if selected is not valid', () => {
      expect(Oas.init({ servers: [{ url: 'https://example.com' }] }).url(10)).toBe('https://example.com');
    });

    it('should make example.com the origin if none is present', () => {
      expect(Oas.init({ servers: [{ url: '/api/v3' }] }).url()).toBe('https://example.com/api/v3');
    });

    it('should default a root-relative server URL to example.com', () => {
      expect(Oas.init({ servers: [{ url: '/' }] }).url()).toBe('https://example.com');
    });

    describe('server variables', () => {
      const oas = new Oas({
        openapi: '3.0.0',
        info: {
          title: 'testing',
          version: '1.0.0',
        },
        servers: [
          {
            url: 'https://{name}.example.com:{port}/{basePath}',
            variables: {
              name: {
                default: 'demo',
              },
              port: {
                default: '443',
              },
              basePath: {
                default: 'v2',
              },
            },
          },
        ],
        paths: {},
      });

      it('should use default variables if no variables are supplied', () => {
        expect(oas.url(0)).toBe('https://demo.example.com:443/v2');
      });

      it('should prefill in variables if supplied', () => {
        expect(oas.url(0, { basePath: 'v3', name: 'subdomain', port: '8080' })).toBe(
          'https://subdomain.example.com:8080/v3',
        );
      });

      it('should use defaults', () => {
        expect(
          new Oas({
            openapi: '3.0.0',
            info: {
              title: 'testing',
              version: '1.0.0',
            },
            servers: [{ url: 'https://example.com/{path}', variables: { path: { default: 'path' } } }],
            paths: {},
          }).url(),
        ).toBe('https://example.com/path');
      });

      it('should use user variables over defaults', () => {
        expect(
          new Oas(
            {
              openapi: '3.0.0',
              info: {
                title: 'testing',
                version: '1.0.0',
              },
              servers: [{ url: 'https://{username}.example.com', variables: { username: { default: 'demo' } } }],
              paths: {},
            },
            { username: 'domh' },
          ).url(),
        ).toBe('https://domh.example.com');
      });

      it('should use user variables over defaults even if user payload has keys array', () => {
        expect(
          new Oas(
            {
              openapi: '3.0.0',
              info: {
                title: 'testing',
                version: '1.0.0',
              },
              servers: [{ url: 'https://{username}.example.com', variables: { username: { default: 'demo' } } }],
              paths: {},
            },
            {
              username: 'domh',
              keys: [
                { apiKey: '123456', name: 'app-1' },
                { apiKey: '7890', name: 'app-2' },
              ],
            },
          ).url(),
        ).toBe('https://domh.example.com');
      });

      it('should use supplied variables over user variables', () => {
        expect(
          new Oas(
            {
              openapi: '3.0.0',
              info: {
                title: 'testing',
                version: '1.0.0',
              },
              servers: [{ url: 'https://{username}.example.com', variables: { username: { default: 'demo' } } }],
              paths: {},
            },
            { username: 'domh' },
          ).url(0, { username: 'owlbert' }),
        ).toBe('https://owlbert.example.com');
      });

      it('should fetch user variables from keys array', () => {
        expect(
          new Oas(
            {
              openapi: '3.0.0',
              info: {
                title: 'testing',
                version: '1.0.0',
              },
              servers: [{ url: 'https://{username}.example.com', variables: { username: { default: 'demo' } } }],
              paths: {},
            },
            { keys: [{ name: 1, username: 'domh' }] },
          ).url(),
        ).toBe('https://domh.example.com');
      });

      it('should look for variables in selected server', () => {
        expect(
          new Oas({
            openapi: '3.0.0',
            info: {
              title: 'testing',
              version: '1.0.0',
            },
            servers: [
              { url: 'https://{username1}.example.com', variables: { username1: { default: 'demo1' } } },
              { url: 'https://{username2}.example.com', variables: { username2: { default: 'demo2' } } },
            ],
            paths: {},
          }).url(1),
        ).toBe('https://demo2.example.com');
      });

      // Test encodeURI
      it('should pass through if no default set', () => {
        expect(Oas.init({ servers: [{ url: 'https://example.com/{path}' }] }).url()).toBe('https://example.com/{path}');
      });

      it('should normalize a URL supplied by a server variable', () => {
        const oasWithServerOrigin = Oas.init({
          servers: [{ url: '{server}/v1', variables: { server: { default: 'https://api.example.com' } } }],
        });

        expect(oasWithServerOrigin.url()).toBe('https://api.example.com/v1');
        expect(oasWithServerOrigin.url(0, { server: 'http://api.example.com' })).toBe('http://api.example.com/v1');
        expect(oasWithServerOrigin.url(0, { server: 'api.example.com' })).toBe('https://api.example.com/v1');
      });
    });
  });

  describe('.replaceUrl()', () => {
    const url = 'https://{name}.example.com:{port}/{basePath}';

    it('should pull data from user variables', () => {
      const oas = Oas.init({}, { name: 'mysubdomain', port: '8000', basePath: 'v5' });

      expect(oas.replaceUrl(url)).toBe('https://mysubdomain.example.com:8000/v5');
    });

    it('should use template names as variables if no variables are supplied', () => {
      expect(Oas.init({}).replaceUrl(url)).toBe(url);
    });

    it('should allow variables to come in as an object of defaults from `oas.defaultVariables`', () => {
      expect(
        Oas.init({}).replaceUrl(url, {
          name: {
            default: 'demo',
          },
          port: {
            default: '443',
          },
          basePath: {
            default: 'v2',
          },
        }),
      ).toBe('https://demo.example.com:443/v2');
    });

    it('should allow variable key-value pairs to be supplied', () => {
      expect(
        Oas.init({}).replaceUrl(url, {
          name: 'subdomain',
          port: '8080',
          basePath: 'v3',
        }),
      ).toBe('https://subdomain.example.com:8080/v3');
    });

    it('should not fail if the variable objects are in weird shapes', () => {
      expect(
        Oas.init({}).replaceUrl(url, {
          name: {
            // This would normally have something like `default: 'demo'` but we're testing a weird
            // case here.
          },
          port: '443',
          basePath: [{ default: 'v2' }],
        }),
      ).toBe('https://{name}.example.com:443/{basePath}');
    });
  });

  describe('.splitUrl()', () => {
    it('should default an empty server object to example.com', () => {
      expect(Oas.init({ servers: [{}] }).splitUrl()).toStrictEqual([
        { key: 'https://example.com-0', type: 'text', value: 'https://example.com' },
      ]);
    });

    it('should split url into chunks', () => {
      expect(
        Oas.init({
          servers: [{ url: 'https://example.com/{path}' }],
        }).splitUrl(),
      ).toStrictEqual([
        { key: 'https://example.com/-0', type: 'text', value: 'https://example.com/' },
        { key: 'path-1', type: 'variable', value: 'path', description: undefined, enum: undefined },
      ]);
    });

    it('should infer protocols from server variable defaults', () => {
      expect(
        Oas.init({
          servers: [{ url: '{server}/v1', variables: { server: { default: 'https://api.example.com' } } }],
        }).splitUrl(),
      ).toStrictEqual([
        { key: 'server-0', type: 'variable', value: 'server', description: undefined, enum: undefined },
        { key: '/v1-1', type: 'text', value: '/v1' },
      ]);

      expect(
        Oas.init({
          servers: [{ url: '{host}/v1', variables: { host: { default: 'api.example.com' } } }],
        }).splitUrl(),
      ).toStrictEqual([
        { key: 'https://-0', type: 'text', value: 'https://' },
        { key: 'host-1', type: 'variable', value: 'host', description: undefined, enum: undefined },
        { key: '/v1-2', type: 'text', value: '/v1' },
      ]);
    });

    it('should work for multiple path params', () => {
      expect(
        Oas.init({
          servers: [{ url: 'https://example.com/{a}/{b}/c' }],
        }).splitUrl(),
      ).toStrictEqual([
        {
          key: 'https://example.com/-0',
          type: 'text',
          value: 'https://example.com/',
        },
        {
          description: undefined,
          enum: undefined,
          key: 'a-1',
          type: 'variable',
          value: 'a',
        },
        {
          key: '/-2',
          type: 'text',
          value: '/',
        },
        {
          description: undefined,
          enum: undefined,
          key: 'b-3',
          type: 'variable',
          value: 'b',
        },
        {
          key: '/c-4',
          type: 'text',
          value: '/c',
        },
      ]);

      expect(
        Oas.init({
          servers: [{ url: 'https://example.com/v1/flight/{FlightID}/sitezonetargeting/{SiteZoneTargetingID}' }],
        }).splitUrl(),
      ).toStrictEqual([
        {
          key: 'https://example.com/v1/flight/-0',
          type: 'text',
          value: 'https://example.com/v1/flight/',
        },
        {
          description: undefined,
          enum: undefined,
          key: 'FlightID-1',
          type: 'variable',
          value: 'FlightID',
        },
        {
          key: '/sitezonetargeting/-2',
          type: 'text',
          value: '/sitezonetargeting/',
        },
        {
          description: undefined,
          enum: undefined,
          key: 'SiteZoneTargetingID-3',
          type: 'variable',
          value: 'SiteZoneTargetingID',
        },
      ]);
    });

    it('should create unique keys for duplicate values', () => {
      expect(
        Oas.init({
          servers: [{ url: 'https://example.com/{test}/{test}' }],
        }).splitUrl(),
      ).toStrictEqual([
        { key: 'https://example.com/-0', type: 'text', value: 'https://example.com/' },
        { key: 'test-1', type: 'variable', value: 'test', description: undefined, enum: undefined },
        { key: '/-2', type: 'text', value: '/' },
        { key: 'test-3', type: 'variable', value: 'test', description: undefined, enum: undefined },
      ]);
    });

    it('should return with description', () => {
      const split = new Oas({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [
          {
            url: 'https://example.com/{path}',
            variables: { path: { default: 'buster', description: 'path description' } },
          },
        ],
        paths: {},
      }).splitUrl()[1];

      expect(split.type === 'variable' && split.description).toBe('path description');
    });

    it('should return with enum values', () => {
      const split = new Oas({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [{ url: 'https://example.com/{path}', variables: { path: { default: 'v1', enum: ['v1', 'v2'] } } }],
        paths: {},
      }).splitUrl()[1];

      expect(split.type === 'variable' && split.enum).toStrictEqual(['v1', 'v2']);
    });
  });

  describe('.splitVariables()', () => {
    it('should return false if no match was found', () => {
      expect(Oas.init({}).splitVariables('https://local.dev')).toBe(false);
    });

    it('should not return any variables for a server url that has none', () => {
      expect(
        Oas.init({ servers: [{ url: 'https://example.com' }] }).splitVariables('https://example.com'),
      ).toStrictEqual({
        selected: 0,
        variables: {},
      });
    });

    it('should match a root-relative server when it is the only one', () => {
      expect(Oas.init({ servers: [{ url: '/' }] }).splitVariables('https://example.com/pets')).toStrictEqual({
        selected: 0,
        variables: {},
      });
    });

    it('should prefer a specific server over a root-relative one, regardless of order', () => {
      const rootFirst = Oas.init({
        servers: [{ url: '/' }, { url: 'https://{name}.example.com', variables: { name: { default: 'api' } } }],
      });
      const rootLast = Oas.init({
        servers: [{ url: 'https://{name}.example.com', variables: { name: { default: 'api' } } }, { url: '/' }],
      });

      expect(rootFirst.splitVariables('https://buster.example.com/pets')).toStrictEqual({
        selected: 1,
        variables: { name: 'buster' },
      });
      expect(rootLast.splitVariables('https://buster.example.com/pets')).toStrictEqual({
        selected: 0,
        variables: { name: 'buster' },
      });
    });

    it('should find and return variables', () => {
      const oas = new Oas({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [
          {
            url: 'http://{name}.local/{basePath}',
            variables: {
              name: { default: 'demo' },
              basePath: { default: 'v2' },
            },
          },
          {
            url: 'https://{name}.example.com:{port}/{basePath}',
            variables: {
              name: { default: 'demo' },
              port: { default: '443' },
              basePath: { default: 'v2' },
            },
          },
        ],
        paths: {},
      });

      const url = 'https://buster.example.com:3000/pet';
      const split = oas.splitVariables(url);

      expect(split).toStrictEqual({
        selected: 1,
        variables: {
          name: 'buster',
          port: '3000',
          basePath: 'pet',
        },
      });

      // @ts-expect-error This is an annoying exclusion but `split` is a known object at this point.
      expect(oas.url(split.selected, split.variables)).toBe(url);
    });

    // Surprisingly this is valid by the spec. :cowboy-sweat:
    it('should handle if a variable is duped in the server url', () => {
      const oas = new Oas({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [
          {
            url: 'http://{region}.api.example.com/region/{region}/{lang}',
            variables: {
              region: { default: 'us' },
              lang: { default: 'en-US' },
            },
          },
        ],
        paths: {},
      });

      expect(oas.splitVariables('http://eu.api.example.com/region/eu/fr-CH')).toStrictEqual({
        selected: 0,
        variables: {
          region: 'eu',
          lang: 'fr-CH',
        },
      });
    });

    it('should not treat regex metacharacters in a server URL as a pattern', () => {
      const oas = new Oas({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [{ url: 'https://api.example.com' }],
        paths: {},
      });

      expect(oas.splitVariables('https://api.example.com')).toStrictEqual({
        selected: 0,
        variables: {},
      });
      expect(oas.splitVariables('https://api-example.com')).toBe(false);
    });

    it('should not treat dots in a variable server URL as a pattern', () => {
      const oas = new Oas({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [
          {
            url: 'https://{name}.example.com',
            variables: { name: { default: 'demo' } },
          },
        ],
        paths: {},
      });

      expect(oas.splitVariables('https://buster.example.com')).toStrictEqual({
        selected: 0,
        variables: { name: 'buster' },
      });
      expect(oas.splitVariables('https://buster-example.com')).toBe(false);
    });
  });

  describe('.variables([selected])', () => {
    it('should return with list of variables', () => {
      const variables = { path: { default: 'buster', description: 'path description' } };

      expect(
        new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://example.com/{path}', variables }],
          paths: {},
        }).variables(),
      ).toStrictEqual(variables);
    });

    it('should return with empty object if out of bounds', () => {
      expect(
        new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [
            {
              url: 'https://example.com/{path}',
              variables: { path: { default: 'buster', description: 'path description' } },
            },
          ],
          paths: {},
        }).variables(10),
      ).toStrictEqual({});
    });
  });

  describe('.defaultVariables([selected])', () => {
    it('should return with list of variables', () => {
      expect(
        new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [
            {
              url: 'https://example.com/{path}',
              variables: {
                path: { default: '', description: 'path description' },
                port: { default: '8000' },
              },
            },
          ],
          paths: {},
        }).defaultVariables(),
      ).toStrictEqual({ path: '', port: '8000' });
    });

    it('should embellish with user variables', () => {
      expect(
        new Oas(
          {
            openapi: '3.0.0',
            info: { title: 'testing', version: '1.0.0' },
            servers: [
              {
                url: 'https://example.com/{path}',
                variables: {
                  path: { default: 'default-path', description: 'path description' },
                  port: { default: '8000' },
                },
              },
            ],
            paths: {},
          },
          {
            path: 'user-path',
          },
        ).defaultVariables(),
      ).toStrictEqual({ path: 'user-path', port: '8000' });
    });

    it('should return with empty object if out of bounds', () => {
      expect(
        new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [
            {
              url: 'https://example.com/{path}',
              variables: { path: { default: 'buster', description: 'path description' } },
            },
          ],
          paths: {},
        }).variables(10),
      ).toStrictEqual({});
    });
  });

  describe('.operation()', () => {
    it('should return an Operation object', () => {
      const operation = petstore.operation('/pet', 'post');

      expect(operation).toBeInstanceOf(Operation);
      expect(operation.path).toBe('/pet');
      expect(operation.method).toBe('post');
      expect(operation.schema).toStrictEqual({
        tags: ['pet'],
        summary: 'Add a new pet to the store',
        description: '',
        operationId: 'addPet',
        responses: expect.any(Object),
        security: expect.any(Array),
        requestBody: expect.any(Object),
      });
    });

    it('should return a Webhook object for a webhook', () => {
      const operation = webhooks.operation('newPet', 'post', { isWebhook: true });

      expect(operation).toBeInstanceOf(Webhook);
      expect(operation.path).toBe('newPet');
      expect(operation.method).toBe('post');
      expect(operation.schema).toStrictEqual({
        requestBody: expect.any(Object),
        responses: {
          200: expect.any(Object),
        },
        tags: expect.any(Array),
      });
    });

    it('should return a Webhook object for a webhook in an OpenAPI 3.2 definition', () => {
      const operation = openapi32Features.operation('fileCopied', 'post', { isWebhook: true });

      expect(operation).toBeInstanceOf(Webhook);
      expect(operation.path).toBe('fileCopied');
      expect(operation.method).toBe('post');
      expect(operation.getSummary()).toBe('A file was copied');
    });

    it('should dereference a webhook operation `$ref`', () => {
      const oas = Oas.init({
        openapi: '3.1.0',
        info: { title: 'testing', version: '1.0.0' },
        webhooks: {
          newPet: {
            post: {
              $ref: '#/components/pathItems/shared/post',
            },
          },
        },
        components: {
          pathItems: {
            shared: {
              post: {
                operationId: 'sharedWebhookOp',
                summary: 'Shared webhook operation',
                responses: {
                  200: { description: 'ok' },
                },
              },
            },
          },
        },
      });

      const operation = oas.operation('newPet', 'post', { isWebhook: true });

      expect(operation).toBeInstanceOf(Webhook);
      expect(operation.getOperationId()).toBe('sharedWebhookOp');
      expect(operation.getSummary()).toBe('Shared webhook operation');
      expect(operation.getResponseStatusCodes()).toStrictEqual(['200']);
    });

    it('should return a default when no operation', () => {
      expect(Oas.init({}).operation('/unknown', 'get')).toMatchSnapshot();
    });

    describe('OpenAPI 3.2 `additionalOperations`', () => {
      it('should return an operation defined within `additionalOperations`', () => {
        const operation = openapi32Features.operation('/anything/files/{id}', 'COPY');

        expect(operation).toBeInstanceOf(Operation);
        expect(operation.path).toBe('/anything/files/{id}');
        expect(operation.method).toBe('COPY');
        expect(operation.getOperationId()).toBe('copyFile');
        expect(operation.getSummary()).toBe('Copy a file with the WebDAV COPY method');

        // Common parameters from the Path Item should be inherited.
        expect(operation.getParameters().map(param => param.name)).toStrictEqual(['Destination', 'id']);
      });

      it('should be lenient with the casing of the method', () => {
        expect(openapi32Features.operation('/anything/files/{id}', 'copy').getOperationId()).toBe('copyFile');
        expect(openapi32Features.operation('/anything/files/{id}', 'Copy').getOperationId()).toBe('copyFile');
        expect(petstore.operation('/pet', 'PUT').getOperationId()).toBe('updatePet');
      });

      it('should return a default when the method is not defined within `additionalOperations`', () => {
        const operation = openapi32Features.operation('/anything/files/{id}', 'MOVE');

        expect(operation.method).toBe('MOVE');
        expect(operation.schema).toStrictEqual({ parameters: [] });
      });

      it('should not consult `additionalOperations` for a non-OpenAPI 3.2 definition', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { version: '1.0.0', title: '`additionalOperations` in OpenAPI 3.1' },
          paths: {
            '/files': {
              additionalOperations: {
                COPY: { operationId: 'copyFile', responses: { 201: { description: 'Created' } } },
              },
            },
          },
        } as OpenAPIDocument);

        expect(oas.operation('/files', 'COPY').schema).toStrictEqual({ parameters: [] });
      });
    });

    it('should return an operation object with security if it has security', () => {
      const operation = petstore.operation('/pet', 'put');

      expect(operation.getSecurity()).toStrictEqual([{ petstore_auth: ['write:pets', 'read:pets'] }]);
    });

    it("should still return an operation object if the operation isn't found", () => {
      const operation = petstore.operation('/pet', 'patch');

      expect(operation).toMatchObject({
        schema: { parameters: [] },
        api: petstore.api,
        path: '/pet',
        method: 'patch',
        contentType: undefined,
        requestBodyExamples: undefined,
        responseExamples: undefined,
        callbackExamples: undefined,
      });
    });

    it('should still return an operation object if the supplied API definition was `undefined`', () => {
      // @ts-expect-error -- mistyping test case
      const operation = Oas.init().operation('/pet', 'patch');

      expect(operation).toMatchObject({
        schema: { parameters: [] },
        api: {},
        path: '/pet',
        method: 'patch',
        contentType: undefined,
        requestBodyExamples: undefined,
        responseExamples: undefined,
        callbackExamples: undefined,
      });
    });
  });

  describe('.findOperation()', () => {
    it('should match OpenAPI 3.2 `additionalOperations`, including operation servers', () => {
      const oas = new Oas({
        openapi: '3.2.0',
        info: { title: 'custom methods', version: '1.0.0' },
        servers: [{ url: 'https://root.example.com' }],
        paths: {
          '/files/{id}': {
            get: { operationId: 'getFile', responses: { 200: { description: 'OK' } } },
            additionalOperations: {
              COPY: { operationId: 'copyFile', responses: { 201: { description: 'Created' } } },
              LOCK: {
                operationId: 'lockFile',
                servers: [{ url: 'https://locks.example.com' }],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        },
      } as OpenAPIDocument);

      expect(oas.findOperation('https://root.example.com/files/1', 'copy')).toMatchObject({
        url: { path: '/files/:id', method: 'COPY' },
        operation: { operationId: 'copyFile' },
      });
      expect(oas.getOperation('https://root.example.com/files/1', 'COPY')?.getOperationId()).toBe('copyFile');

      // LOCK declares its own server, so the root server must not serve it.
      expect(oas.findOperation('https://root.example.com/files/1', 'LOCK')).toBeUndefined();
      expect(oas.findOperation('https://locks.example.com/files/1', 'lock')).toMatchObject({
        url: { method: 'LOCK' },
        operation: { operationId: 'lockFile' },
      });
    });

    it('should return undefined if no server found', () => {
      const uri = 'http://localhost:3000/pet/1';
      const method = 'delete';

      const res = petstore.findOperation(uri, method);

      expect(res).toBeUndefined();
    });

    it('should return undefined if origin is correct but unable to extract path', () => {
      const uri = 'http://petstore.swagger.io/';
      const method = 'get';

      const res = petstore.findOperation(uri, method);

      expect(res).toBeUndefined();
    });

    it('should return undefined if no path matches found', () => {
      const uri = 'http://petstore.swagger.io/v2/search';
      const method = 'get';

      const res = petstore.findOperation(uri, method);

      expect(res).toBeUndefined();
    });

    it('should return undefined if no matching methods in path', () => {
      const uri = 'http://petstore.swagger.io/v2/pet/1';
      const method = 'patch';

      const res = petstore.findOperation(uri, method);

      expect(res).toBeUndefined();
    });

    it('should return a result if found', () => {
      const uri = 'http://petstore.swagger.io/v2/pet/1';
      const method = 'delete';

      const res = petstore.findOperation(uri, method);

      expect(res).toMatchObject({
        url: {
          origin: 'http://petstore.swagger.io/v2',
          path: '/pet/:petId',
          slugs: {
            ':petId': '1',
          },
          method: 'DELETE',
        },
      });
    });

    it('should return normally if path is formatted poorly', () => {
      const uri = 'http://petstore.swagger.io/v2/pet/1/';
      const method = 'delete';

      const res = petstore.findOperation(uri, method);

      expect(res).toMatchObject({
        url: {
          origin: 'http://petstore.swagger.io/v2',
          path: '/pet/:petId',
          slugs: {
            ':petId': '1',
          },
          method: 'DELETE',
        },
      });
    });

    it('should return object if query string is included', () => {
      const uri = 'http://petstore.swagger.io/v2/pet/findByStatus?test=2';
      const method = 'get';

      const res = petstore.findOperation(uri, method);

      expect(res).toMatchObject({
        url: {
          origin: 'http://petstore.swagger.io/v2',
          path: '/pet/findByStatus',
          slugs: {},
          method: 'GET',
        },
      });
    });

    it('should support schemeless servers', () => {
      const schemeless = structuredClone(petstoreSpec) as OpenAPIDocument;
      schemeless.servers = [{ url: '//petstore.swagger.io/v2' }];

      const oas = new Oas(schemeless);
      const uri = 'http://petstore.swagger.io/v2/pet/findByStatus?test=2';
      const method = 'get';

      const res = oas.findOperation(uri, method);

      expect(res).toMatchObject({
        url: {
          origin: '//petstore.swagger.io/v2',
          path: '/pet/findByStatus',
          slugs: {},
          method: 'GET',
        },
      });
    });

    it('should support a root-relative server URL', () => {
      const oas = new Oas({
        openapi: '3.1.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [{ url: '/' }],
        paths: {
          '/pets': {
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

      const res = oas.findOperation('http://localhost:3000/pets', 'get');

      expect(res).toMatchObject({
        url: {
          origin: '/',
          path: '/pets',
          slugs: {},
          method: 'GET',
        },
      });
    });

    it('should support a root-relative server URL with a multi-segment path', () => {
      const oas = new Oas({
        openapi: '3.1.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [{ url: '/' }],
        paths: {
          '/pets/{id}': {
            get: {
              parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
              responses: {
                200: {
                  description: 'OK',
                },
              },
            },
          },
        },
      });

      const res = oas.findOperation('http://localhost:3000/pets/123', 'get');

      expect(res).toMatchObject({
        url: {
          origin: '/',
          path: '/pets/:id',
          slugs: { ':id': '123' },
          method: 'GET',
        },
      });
    });

    it('should not let a root-relative server take priority over a templated one', () => {
      const spec: OpenAPIDocument = {
        openapi: '3.1.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [{ url: '/' }, { url: 'https://{name}.example.com/v1', variables: { name: { default: 'api' } } }],
        paths: {
          '/pets': {
            get: {
              responses: {
                200: {
                  description: 'OK',
                },
              },
            },
          },
        },
      };

      const rootFirst = new Oas(structuredClone(spec));
      const rootLast = new Oas({ ...structuredClone(spec), servers: [spec.servers![1], spec.servers![0]] });
      const uri = 'https://buster.example.com/v1/pets';

      expect(rootFirst.findOperation(uri, 'get')).toMatchObject({ url: { path: '/pets', method: 'GET' } });
      expect(rootLast.findOperation(uri, 'get')).toMatchObject({ url: { path: '/pets', method: 'GET' } });
    });

    it('should support a root-relative path-item or operation server', () => {
      const oas = new Oas({
        openapi: '3.1.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [{ url: 'https://root-only.example.com' }],
        paths: {
          '/pets': {
            servers: [{ url: '/' }],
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

      const res = oas.findOperation('https://api.example.com/pets', 'get');

      expect(res).toMatchObject({
        url: {
          origin: '',
          path: '/pets',
          slugs: {},
          method: 'GET',
        },
      });
    });

    it('should return result if server has a trailing slash', () => {
      const oas = new Oas({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [
          {
            url: 'https://example.com/',
          },
        ],
        paths: {
          '/pets/:id': {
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

      const uri = 'https://example.com/pets/:id';
      const method = 'get';

      const res = oas.findOperation(uri, method);

      expect(res?.url).toStrictEqual({
        origin: 'https://example.com',
        path: '/pets/:id',
        nonNormalizedPath: '/pets/:id',
        slugs: { ':id': ':id' },
        method: 'GET',
      });
    });

    it('should return result if path is slash', () => {
      const oas = new Oas({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [
          {
            url: 'https://example.com',
          },
        ],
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

      const uri = 'https://example.com';
      const method = 'get';

      const res = oas.findOperation(uri, method);

      expect(res?.url).toStrictEqual({
        origin: 'https://example.com',
        path: '/',
        nonNormalizedPath: '/',
        slugs: {},
        method: 'GET',
      });

      expect(res?.operation).toStrictEqual({
        responses: {
          200: {
            description: 'OK',
          },
        },
      });
    });

    it('should return result if in server variable defaults', () => {
      const uri = 'https://demo.example.com:443/v2/post';
      const method = 'post';

      const res = serverVariables.findOperation(uri, method);

      expect(res).toMatchObject({
        url: {
          origin: 'https://demo.example.com:443/v2',
          path: '/post',
          nonNormalizedPath: '/post',
          slugs: {},
          method: 'POST',
        },
        operation: expect.objectContaining({
          summary: 'Should fetch variables from defaults and user values',
        }),
      });
    });

    it('should render any target server variable defaults', () => {
      const oas = Oas.init(structuredClone(petstoreServerVarsSpec));
      const uri = 'http://petstore.swagger.io/v2/pet';
      const method = 'post';

      const res = oas.findOperation(uri, method);

      expect(res).toMatchObject({
        url: {
          origin: 'http://petstore.swagger.io/v2',
          path: '/pet',
          nonNormalizedPath: '/pet',
          slugs: {},
          method: 'POST',
        },
        operation: {
          summary: 'Add a new pet to the store',
          description: '',
          responses: {},
        },
      });
    });

    it('should not overwrite the servers in the core OAS while looking for matches', () => {
      const uri = 'https://demo.example.com:443/v2/post';
      const method = 'post';

      expect(serverVariables.api.servers?.[0].url).toBe('https://{name}.example.com:{port}/{basePath}');

      const res = serverVariables.findOperation(uri, method);

      expect(res?.url).toMatchObject({
        origin: 'https://demo.example.com:443/v2',
        path: '/post',
        nonNormalizedPath: '/post',
        slugs: {},
        method: 'POST',
      });

      expect(serverVariables.api.servers?.[0].url).toBe('https://{name}.example.com:{port}/{basePath}');
    });

    it('should be able to match against servers with a variable hostname that includes subdomains and a port', () => {
      const uri = 'http://online.example.global:3001/api/public/v1/tables/c445a575-ee58-4aa7/rows/5ba96283-29c2-47f7';
      const method = 'put';

      const res = serverVariables.findOperation(uri, method);

      expect(res?.url).toStrictEqual({
        origin: '{protocol}://{hostname}/api/public/v1',
        path: '/tables/:tableId/rows/:rowId',
        nonNormalizedPath: '/tables/{tableId}/rows/{rowId}',
        slugs: {
          ':rowId': '5ba96283-29c2-47f7',
          ':tableId': 'c445a575-ee58-4aa7',
        },
        method: 'PUT',
      });
    });

    describe('quirks', () => {
      it('should return result if the operation path has malformed path parameters', () => {
        const uri = 'https://api.example.com/v2/games/destiny-2/dlc/witch-queen';
        const method = 'get';
        const res = pathMatchingQuirks.findOperation(uri, method);

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com/v2',
          path: '/games/:game/dlc/:dlcrelease',
          nonNormalizedPath: '/games/{game}/dlc/{dlcrelease}}',
          slugs: { ':game': 'destiny-2', ':dlcrelease': 'witch-queen' },
          method: 'GET',
        });
      });

      it('should support a path parameter that has a hypen in it', () => {
        const uri = 'https://api.example.com/v2/games/destiny-2/platforms/ps5/dlc/witch-queen';
        const method = 'get';
        const res = pathMatchingQuirks.findOperation(uri, method);

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com/v2',
          path: '/games/:game/platforms/:platform/dlc/:dlcrelease',
          nonNormalizedPath: '/games/{game}/platforms/{platform}/dlc/{dlc-release}',
          slugs: {
            ':game': 'destiny-2',
            ':platform': 'ps5',
            ':dlcrelease': 'witch-queen',
          },
          method: 'GET',
        });
      });

      it('should support a path parameter that has multiple hyphens in it', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/accounts/{account-holder-id}': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const res = oas.findOperation('https://api.example.com/accounts/acc-99', 'get');

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com',
          path: '/accounts/:accountholderid',
          nonNormalizedPath: '/accounts/{account-holder-id}',
          slugs: { ':accountholderid': 'acc-99' },
          method: 'GET',
        });
      });

      it('should keep hyphenated and dehyphenated path parameters distinct', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/accounts/{account-holder-id}/{accountholderid}': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const res = oas.findOperation('https://api.example.com/accounts/holder-1/holder-2', 'get');

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com',
          path: '/accounts/:accountholderid/:accountholderid_2',
          nonNormalizedPath: '/accounts/{account-holder-id}/{accountholderid}',
          slugs: {
            ':accountholderid': 'holder-1',
            ':accountholderid_2': 'holder-2',
          },
          method: 'GET',
        });
      });

      it('should not treat colliding hyphenated parameters as a more specific match', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/accounts/{account-holder-id}/{accountholderid}': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
            '/accounts/{foo}/{bar}': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        // Both templates have two parameters. If hyphen-stripping collapsed the first to one
        // slug, `findTargetPath` would treat it as more specific and pick it incorrectly.
        const res = oas.findOperation('https://api.example.com/accounts/a/b', 'get');

        expect(res?.url.nonNormalizedPath).toBe('/accounts/{foo}/{bar}');
        expect(res?.url.slugs).toStrictEqual({ ':foo': 'a', ':bar': 'b' });
      });

      it('should disambiguate three path parameters that collapse to the same name', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/items/{foo-bar-baz}/{foobar-baz}/{foobarbaz}': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const res = oas.findOperation('https://api.example.com/items/one/two/three', 'get');

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com',
          path: '/items/:foobarbaz/:foobarbaz_2/:foobarbaz_3',
          nonNormalizedPath: '/items/{foo-bar-baz}/{foobar-baz}/{foobarbaz}',
          slugs: {
            ':foobarbaz': 'one',
            ':foobarbaz_2': 'two',
            ':foobarbaz_3': 'three',
          },
          method: 'GET',
        });
      });

      it('should not reuse a suffix that is already a real parameter name', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/items/{id}/{i-d}/{id_2}': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        // `{id}` → `:id`, `{i-d}` takes `:id_2`, then `{id_2}` is already used so it becomes `:id_2_2`.
        const res = oas.findOperation('https://api.example.com/items/a/b/c', 'get');

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com',
          path: '/items/:id/:id_2/:id_2_2',
          nonNormalizedPath: '/items/{id}/{i-d}/{id_2}',
          slugs: {
            ':id': 'a',
            ':id_2': 'b',
            ':id_2_2': 'c',
          },
          method: 'GET',
        });
      });

      it('should return a match if a defined server has camelcasing, but the uri is all lower', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.EXAMPLE.com/' }],
          paths: {
            '/anything': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const uri = 'https://api.example.com/anything';
        const method = 'get';

        const res = oas.findOperation(uri, method);

        expect(res?.url).toStrictEqual({
          origin: 'https://api.EXAMPLE.com',
          path: '/anything',
          nonNormalizedPath: '/anything',
          slugs: {},
          method: 'GET',
        });
      });

      it("should return a match if the uri has variable casing but the defined server doesn't", () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com/' }],
          paths: {
            '/anything': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const uri = 'https://api.EXAMPLE.com/anything';
        const method = 'get';

        const res = oas.findOperation(uri, method);

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com',
          path: '/anything',
          nonNormalizedPath: '/anything',
          slugs: {},
          method: 'GET',
        });
      });

      it('should return result if path contains non-variabled colons', () => {
        const uri = 'https://api.example.com/people/GWID:3';
        const method = 'post';

        const res = pathVariableQuirks.findOperation(uri, method);

        expect(res).toMatchObject({
          url: {
            origin: 'https://api.example.com',
            path: '/people/:personIdType::personId',
            nonNormalizedPath: '/people/{personIdType}:{personId}',
            slugs: { ':personIdType': 'GWID', ':personId': '3' },
            method: 'POST',
          },
          operation: {
            parameters: [
              {
                name: 'personIdType',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
              {
                name: 'personId',
                in: 'path',
                required: true,
                schema: { type: 'string' },
              },
            ],
          },
        });
      });

      it('should not error if an unrelated OAS path has a query param in it', () => {
        const uri = 'https://api.example.com/v2/listings';
        const method = 'post';

        const res = pathMatchingQuirks.findOperation(uri, method);

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com/v2',
          path: '/listings',
          nonNormalizedPath: '/listings',
          slugs: {},
          method: 'POST',
        });
      });

      it('should match a path that has a query param in its OAS path definition', () => {
        const uri = 'https://api.example.com/v2/rating_stats';
        const method = 'get';

        const res = pathMatchingQuirks.findOperation(uri, method);

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com/v2',
          path: '/rating_stats',
          nonNormalizedPath: '/rating_stats?listing_ids[]=1234567',
          slugs: {},
          method: 'GET',
        });
      });

      it('should match a path that has a hash in its OAS path definition', () => {
        const uri = 'https://api.example.com/v2/listings#hash';
        const method = 'get';

        const res = pathMatchingQuirks.findOperation(uri, method);

        expect(res?.url).toStrictEqual({
          origin: 'https://api.example.com/v2',
          path: '/listings#hash',
          nonNormalizedPath: '/listings#hash',
          slugs: {},
          method: 'GET',
        });
      });

      it('should be able to find an operation if `servers` are missing from the API definition', () => {
        const oas = new Oas({
          openapi: '3.0.1',
          info: {
            title: 'Some Test API',
            version: '1',
          },
          paths: {
            '/v1/endpoint': {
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

        const uri = 'https://example.com/v1/endpoint';
        const method = 'get';

        const res = oas.findOperation(uri, method);

        expect(res?.url).toStrictEqual({
          origin: 'https://example.com',
          path: '/v1/endpoint',
          nonNormalizedPath: '/v1/endpoint',
          slugs: {},
          method: 'GET',
        });
      });

      it('should not error if one of the paths in the API definition has a malformed path parameter', () => {
        const oas = new Oas({
          openapi: '3.0.1',
          info: {
            title: 'Some Test API',
            version: '1',
          },
          paths: {
            '/v1/endpoint': {
              get: {
                responses: {
                  200: {
                    description: 'OK',
                  },
                },
              },
            },
            '/}/v1/endpoint': {
              get: {
                summary:
                  "The path on this operation is malformed and will throw an error in `path-to-regexp` if we don't handle it.",
                responses: {
                  200: {
                    description: 'OK',
                  },
                },
              },
            },
          },
        });

        const uri = 'https://example.com/v1/endpoint';
        const method = 'get';

        // Calling `findOperation` twice in this test so we can make sure that not only does it not
        // throw an exception but that it still returns the data we want.
        expect(() => {
          oas.findOperation(uri, method);
        }).not.toThrow(new TypeError('Unexpected CLOSE at 1, expected END'));

        const res = oas.findOperation(uri, method);

        expect(res?.url).toStrictEqual({
          origin: 'https://example.com',
          path: '/v1/endpoint',
          nonNormalizedPath: '/v1/endpoint',
          slugs: {},
          method: 'GET',
        });
      });

      it('should not throw if the incoming URL has malformed percent-encoding', () => {
        // `%E0%A4%A` is truncated UTF-8; `path-to-regexp` with `decodeURIComponent` throws URIError.
        const uri = 'http://petstore.swagger.io/v2/pet/%E0%A4%A';

        expect(() => {
          petstore.findOperation(uri, 'get');
        }).not.toThrow();
        expect(petstore.findOperation(uri, 'get')).toBeUndefined();
      });

      it('should match a percent-encoded URL against a literal-space OAS path key', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'encoding', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/foo bar': {
              get: {
                operationId: 'getFooBar',
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        // `URL` percent-encodes spaces; browsers and HTTP clients do the same.
        const encoded = new URL('https://api.example.com/foo bar').href;
        const res = oas.findOperation(encoded, 'get');

        expect(res?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/foo bar',
          method: 'GET',
        });
        expect(oas.getOperation(encoded, 'get')?.getOperationId()).toBe('getFooBar');
      });

      it('should decode path-parameter captures only once', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'encoding', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/files/{path}': {
              get: {
                operationId: 'getFile',
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        // `%252F` is a single-encoded `%2F`. Decoding twice would turn the slug into `foo/bar`.
        const res = oas.findOperation('https://api.example.com/files/foo%252Fbar', 'get');

        expect(res?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/files/{path}',
          slugs: { ':path': 'foo%2Fbar' },
          method: 'GET',
        });
      });

      it('should fully decode a path-parameter capture when a static segment is percent-encoded', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'encoding', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/foo bar/{id}': {
              get: {
                operationId: 'getFooBarId',
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const res = oas.findOperation('https://api.example.com/foo%20bar/a%2Fb', 'get');

        expect(res?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/foo bar/{id}',
          slugs: { ':id': 'a/b' },
          method: 'GET',
        });
      });

      it('should match a prefixed path parameter', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'encoding', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/reports/quarterly-{year}': {
              get: {
                operationId: 'getQuarterlyReport',
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const res = oas.findOperation('https://api.example.com/reports/quarterly-2024', 'get');

        expect(res?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/reports/quarterly-{year}',
          slugs: { ':year': '2024' },
          method: 'GET',
        });
      });

      it('should match a percent-encoded URL that has a trailing slash', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'encoding', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/foo bar': {
              get: {
                operationId: 'getFooBarTrailing',
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const res = oas.findOperation('https://api.example.com/foo%20bar/', 'get');

        expect(res?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/foo bar',
          method: 'GET',
        });
        expect(oas.getOperation('https://api.example.com/foo%20bar/', 'get')?.getOperationId()).toBe(
          'getFooBarTrailing',
        );
      });

      it('should not treat a literal colon in an OAS path as a path parameter', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'encoding', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/tasks/status:active': {
              get: {
                operationId: 'getActiveTasks',
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        expect(oas.findOperation('https://api.example.com/tasks/status:active', 'get')?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/tasks/status:active',
          slugs: {},
          method: 'GET',
        });
        expect(oas.findOperation('https://api.example.com/tasks/statusOTHER', 'get')).toBeUndefined();
      });

      it('should match an authored path that includes a trailing slash', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'encoding', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/pets/': {
              get: {
                operationId: 'listPetsTrailing',
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const res = oas.findOperation('https://api.example.com/pets/', 'get');

        expect(res?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/pets/',
          method: 'GET',
        });
        expect(oas.getOperation('https://api.example.com/pets/', 'get')?.getOperationId()).toBe('listPetsTrailing');
        expect(oas.getOperation('https://api.example.com/pets', 'get')?.getOperationId()).toBe('listPetsTrailing');
      });

      it('should not treat percent-encoded braces in an OAS path as a path parameter', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'encoding', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/literal/%7Bid%7D': {
              get: {
                operationId: 'getLiteralBraces',
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        expect(oas.findOperation('https://api.example.com/literal/%7Bid%7D', 'get')?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/literal/%7Bid%7D',
          slugs: {},
          method: 'GET',
        });
        expect(oas.findOperation('https://api.example.com/literal/anything', 'get')).toBeUndefined();
      });

      it('should match a decoded URL against a percent-encoded OAS path key', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'encoding', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/foo%20bar': {
              get: {
                operationId: 'getFooBarEncoded',
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        const res = oas.findOperation('https://api.example.com/foo bar', 'get');

        expect(res?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/foo%20bar',
          method: 'GET',
        });
        expect(oas.getOperation('https://api.example.com/foo bar', 'get')?.getOperationId()).toBe('getFooBarEncoded');
      });

      it('should not throw if the incoming URL is not a valid URL', () => {
        expect(() => {
          petstore.findOperation('not-a-url', 'get');
        }).not.toThrow();
        expect(petstore.findOperation('not-a-url', 'get')).toBeUndefined();
        expect(petstore.findOperation('', 'get')).toBeUndefined();
        expect(petstore.findOperation('http://', 'get')).toBeUndefined();
        expect(petstore.findOperationWithoutMethod('not-a-url')).toBeUndefined();
        expect(petstore.getOperation('not-a-url', 'get')).toBeUndefined();
      });

      it('should not treat regex metacharacters in a server URL as a pattern', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com/v1.0' }],
          paths: {
            '/users': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        expect(oas.findOperation('https://api.example.com/v1.0/users', 'get')?.url).toMatchObject({
          origin: 'https://api.example.com/v1.0',
          path: '/users',
          method: 'GET',
        });

        // `.` must stay literal: `api-example.com` and `v1X0` are different hosts / versions.
        expect(oas.findOperation('https://api-example.com/v1.0/users', 'get')).toBeUndefined();
        expect(oas.findOperation('https://api.example.com/v1X0/users', 'get')).toBeUndefined();
      });

      it('should not match a neighboring IPv4 host via unescaped dots', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'http://192.168.1.1/api' }],
          paths: {
            '/status': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        expect(oas.findOperation('http://192.168.1.1/api/status', 'get')?.url).toMatchObject({
          origin: 'http://192.168.1.1/api',
          path: '/status',
          method: 'GET',
        });
        expect(oas.findOperation('http://192.168.111/api/status', 'get')).toBeUndefined();
      });

      it('should keep `+` in a server URL literal so it does not mean "one or more"', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://example.com/v1+beta' }],
          paths: {
            '/users': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        expect(oas.findOperation('https://example.com/v1+beta/users', 'get')?.url).toMatchObject({
          origin: 'https://example.com/v1+beta',
          path: '/users',
          method: 'GET',
        });
        // Unescaped, `1+` would match `v1beta`, `v11beta`, …
        expect(oas.findOperation('https://example.com/v1beta/users', 'get')).toBeUndefined();
        expect(oas.findOperation('https://example.com/v11beta/users', 'get')).toBeUndefined();
      });

      it('should keep IPv6 brackets in a server URL literal', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'http://[2001:db8::1]/api' }],
          paths: {
            '/status': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        expect(oas.findOperation('http://[2001:db8::1]/api/status', 'get')?.url).toMatchObject({
          origin: 'http://[2001:db8::1]/api',
          path: '/status',
          method: 'GET',
        });
        expect(oas.findOperation('http://[2001:db8::2]/api/status', 'get')).toBeUndefined();
      });

      it('should not match a hyphenated hostname via the hostname fallback', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/users': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        // Origin `http://api-example.com` misses; hostname fallback must not treat `.` as "any char".
        expect(oas.findOperation('http://api-example.com/users', 'get')).toBeUndefined();
      });

      it('should not treat dots in a variable server URL as a pattern', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [
            {
              url: 'https://{region}.example.com/v1',
              variables: { region: { default: 'us' } },
            },
          ],
          paths: {
            '/users': {
              get: {
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        expect(oas.findOperation('https://eu.example.com/v1/users', 'get')?.url).toMatchObject({
          origin: 'https://{region}.example.com/v1',
          path: '/users',
          method: 'GET',
        });
        expect(oas.findOperation('https://eu-example.com/v1/users', 'get')).toBeUndefined();
      });
    });

    describe('operation and path-item servers', () => {
      let operationServers: Oas;
      let pathLevelServers: Oas;

      beforeEach(() => {
        operationServers = Oas.init(structuredClone(operationServersSpec));
        pathLevelServers = Oas.init(structuredClone(serverPathLevelSpec));
      });

      it('should find an operation served by an operation-level server', () => {
        const res = operationServers.findOperation('https://httpbin.com/anything/demo/operation', 'post');

        expect(res?.url).toStrictEqual({
          origin: 'https://httpbin.com/anything/demo',
          path: '/operation',
          nonNormalizedPath: '/operation',
          slugs: {},
          method: 'POST',
        });
      });

      it('should find an operation served by an operation-level server with a non-default variable', () => {
        const res = operationServers.findOperation('https://httpbin.com/anything/custom/operation', 'post');

        expect(res?.url).toStrictEqual({
          origin: 'https://httpbin.com/anything/{subpath}',
          path: '/operation',
          nonNormalizedPath: '/operation',
          slugs: {},
          method: 'POST',
        });
      });

      it('should find an operation served by a path-item server', () => {
        const res = operationServers.findOperation('https://httpbin.com/anything/common/demo/path', 'put');

        expect(res?.url).toStrictEqual({
          origin: 'https://httpbin.com/anything/common/demo',
          path: '/path',
          nonNormalizedPath: '/path',
          slugs: {},
          method: 'PUT',
        });
      });

      it('should prefer operation-level servers over path-item servers', () => {
        const res = operationServers.findOperation('https://httpbin.com/anything/demo/combo', 'put');

        expect(res?.url).toStrictEqual({
          origin: 'https://httpbin.com/anything/demo',
          path: '/combo',
          nonNormalizedPath: '/combo',
          slugs: {},
          method: 'PUT',
        });

        // Because `/combo` defines operation-level servers, its path-item servers shouldn't serve
        // it.
        expect(operationServers.findOperation('https://httpbin.com/anything/common/demo/combo', 'put')).toBeUndefined();
      });

      it('should not treat regex metacharacters in an operation-level server as a pattern', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/hooks': {
              post: {
                servers: [{ url: 'https://hooks.example.com/v2' }],
                responses: { 200: { description: 'OK' } },
              },
            },
          },
        });

        expect(oas.findOperation('https://hooks.example.com/v2/hooks', 'post')?.url).toMatchObject({
          origin: 'https://hooks.example.com/v2',
          path: '/hooks',
          method: 'POST',
        });
        expect(oas.findOperation('https://hooks-example.com/v2/hooks', 'post')).toBeUndefined();
      });

      it('should still match against root servers when an operation has no server overrides', () => {
        const res = operationServers.findOperation('https://demo.example.com:443/v2/global', 'post');

        expect(res?.url).toStrictEqual({
          origin: 'https://demo.example.com:443/v2',
          path: '/global',
          nonNormalizedPath: '/global',
          slugs: {},
          method: 'POST',
        });
      });

      it('should support relative path-item and operation-level servers', () => {
        expect(pathLevelServers.findOperation('https://example.com/v2/relative-path-server', 'get')?.url).toStrictEqual(
          {
            origin: '/v2',
            path: '/relative-path-server',
            nonNormalizedPath: '/relative-path-server',
            slugs: {},
            method: 'GET',
          },
        );

        expect(
          pathLevelServers.findOperation('https://example.com/v3/relative-operation-server', 'get')?.url,
        ).toStrictEqual({
          origin: '/v3',
          path: '/relative-operation-server',
          nonNormalizedPath: '/relative-operation-server',
          slugs: {},
          method: 'GET',
        });
      });

      it('should support operation-level server variables', () => {
        expect(
          pathLevelServers.findOperation('https://operation.example.com/v3/operation-server-variables', 'get')?.url,
        ).toStrictEqual({
          origin: 'https://operation.example.com/v3',
          path: '/operation-server-variables',
          nonNormalizedPath: '/operation-server-variables',
          slugs: {},
          method: 'GET',
        });

        expect(
          pathLevelServers.findOperation('https://operation.example.com/v9/operation-server-variables', 'get')?.url,
        ).toStrictEqual({
          origin: 'https://operation.example.com/{version}',
          path: '/operation-server-variables',
          nonNormalizedPath: '/operation-server-variables',
          slugs: {},
          method: 'GET',
        });
      });

      it('should resolve path-item `$ref` servers', () => {
        expect(
          pathLevelServers.findOperation('https://path-item-ref.example.com/path-item-ref-server', 'get')?.url,
        ).toStrictEqual({
          origin: 'https://path-item-ref.example.com',
          path: '/path-item-ref-server',
          nonNormalizedPath: '/path-item-ref-server',
          slugs: {},
          method: 'GET',
        });
      });

      it('should resolve Path Item `$ref` operations served by root servers', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'path item ref', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/pets/{petId}': {
              $ref: '#/components/pathItems/petById',
            },
          },
          components: {
            pathItems: {
              petById: {
                get: {
                  operationId: 'getPet',
                  responses: { 200: { description: 'OK' } },
                },
              },
            },
          },
        });

        const res = oas.findOperation('https://api.example.com/pets/abc-123', 'get');

        expect(res?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/pets/{petId}',
          slugs: { ':petId': 'abc-123' },
          method: 'GET',
        });
        expect(oas.api.paths?.['/pets/{petId}']).toStrictEqual({ $ref: '#/components/pathItems/petById' });

        const operation = oas.getOperation('https://api.example.com/pets/abc-123', 'get');

        expect(operation).toBeInstanceOf(Operation);
        expect(operation?.getOperationId()).toBe('getPet');
      });

      it('should not match an inline Path Item against root servers when it has server overrides', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'inline path item servers', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/admin': {
              servers: [{ url: 'https://admin.example.com' }],
              get: {
                operationId: 'adminGet',
                responses: { 200: { description: 'OK' } },
              },
            },
            '/pets/{petId}': {
              get: {
                operationId: 'getPet',
                responses: { 200: { description: 'OK' } },
              },
              post: {
                operationId: 'createPet',
                servers: [{ url: 'https://writes.example.com' }],
                responses: { 201: { description: 'Created' } },
              },
            },
          },
        });

        expect(oas.findOperation('https://admin.example.com/admin', 'get')?.url).toMatchObject({
          origin: 'https://admin.example.com',
          nonNormalizedPath: '/admin',
          method: 'GET',
        });
        expect(oas.findOperation('https://api.example.com/admin', 'get')).toBeUndefined();

        expect(oas.findOperation('https://api.example.com/pets/abc-123', 'get')?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/pets/{petId}',
          method: 'GET',
        });
        expect(oas.findOperation('https://api.example.com/pets/abc-123', 'post')).toBeUndefined();
        expect(oas.findOperation('https://writes.example.com/pets/abc-123', 'post')?.url).toMatchObject({
          origin: 'https://writes.example.com',
          nonNormalizedPath: '/pets/{petId}',
          method: 'POST',
        });
      });

      it('should not match a referenced Path Item against root servers when it has server overrides', () => {
        expect(
          pathLevelServers.findOperation('https://demo.example.com:443/v2/path-item-ref-server', 'get'),
        ).toBeUndefined();
        expect(
          pathLevelServers.findOperation('https://path-item-ref.example.com/path-item-ref-server', 'get')?.url,
        ).toMatchObject({
          origin: 'https://path-item-ref.example.com',
          nonNormalizedPath: '/path-item-ref-server',
          method: 'GET',
        });

        const oas = Oas.init({
          openapi: '3.1.0',
          info: { title: 'mixed path item ref servers', version: '1.0.0' },
          servers: [{ url: 'https://api.example.com' }],
          paths: {
            '/pets/{petId}': {
              $ref: '#/components/pathItems/petById',
            },
          },
          components: {
            pathItems: {
              petById: {
                get: {
                  operationId: 'getPet',
                  responses: { 200: { description: 'OK' } },
                },
                post: {
                  operationId: 'createPet',
                  servers: [{ url: 'https://writes.example.com' }],
                  responses: { 201: { description: 'Created' } },
                },
              },
            },
          },
        });

        expect(oas.findOperation('https://api.example.com/pets/abc-123', 'get')?.url).toMatchObject({
          origin: 'https://api.example.com',
          nonNormalizedPath: '/pets/{petId}',
          method: 'GET',
        });
        expect(oas.findOperation('https://api.example.com/pets/abc-123', 'post')).toBeUndefined();
        expect(oas.findOperation('https://writes.example.com/pets/abc-123', 'post')?.url).toMatchObject({
          origin: 'https://writes.example.com',
          nonNormalizedPath: '/pets/{petId}',
          method: 'POST',
        });
      });

      it('should treat empty server arrays as absent when applying precedence', () => {
        expect(
          pathLevelServers.findOperation('https://empty-operation-path.example.com/empty-operation-servers', 'get')
            ?.url,
        ).toStrictEqual({
          origin: 'https://empty-operation-path.example.com',
          path: '/empty-operation-servers',
          nonNormalizedPath: '/empty-operation-servers',
          slugs: {},
          method: 'GET',
        });

        expect(
          pathLevelServers.findOperation('https://demo.example.com:443/v2/empty-path-item-servers', 'get')?.url,
        ).toStrictEqual({
          origin: 'https://demo.example.com:443/v2',
          path: '/empty-path-item-servers',
          nonNormalizedPath: '/empty-path-item-servers',
          slugs: {},
          method: 'GET',
        });
      });

      it('should be discoverable through `findOperationWithoutMethod()` and `getOperation()`', () => {
        // `url.method` is only stamped by method filtering, so it shouldn't appear here.
        expect(
          operationServers.findOperationWithoutMethod('https://httpbin.com/anything/demo/operation')?.url,
        ).toStrictEqual({
          origin: 'https://httpbin.com/anything/demo',
          path: '/operation',
          nonNormalizedPath: '/operation',
          slugs: {},
        });

        const operation = pathLevelServers.getOperation(
          'https://operation.example.com/v3/operation-server-variables',
          'get',
        );

        expect(operation).toBeInstanceOf(Operation);
        expect(operation?.getSummary()).toBe('Operation-level server variables');
        expect(operation?.url()).toBe('https://operation.example.com/v3');
      });
    });
  });

  // Since this is just a wrapper for findOperation, we don't need to re-test everything that the
  // tests for that does. All we need to know is that if findOperation fails this fails, as well as
  // the reverse.
  describe('.getOperation()', () => {
    it('should return undefined if #findOperation returns undefined', () => {
      const uri = 'http://localhost:3000/pet/1';
      const method = 'delete';

      expect(petstore.getOperation(uri, method)).toBeUndefined();
    });

    it('should return a result if found', () => {
      const uri = 'http://petstore.swagger.io/v2/pet/1';
      const method = 'delete';

      const res = petstore.getOperation(uri, method);

      expect(res).toBeInstanceOf(Operation);
      expect(res?.path).toBe('/pet/{petId}');
      expect(res?.method).toBe('delete');
    });

    it('should have security present on an operation that has it', () => {
      const security = [{ petstore_auth: ['write:pets', 'read:pets'] }];

      expect(petstore.api.paths?.['/pet']?.put?.security).toStrictEqual(security);

      const res = petstore.getOperation('http://petstore.swagger.io/v2/pet', 'put');

      expect(res?.getSecurity()).toStrictEqual(security);
    });

    it('should handle paths with uri templates', () => {
      const operation = petstore.getOperation('http://petstore.swagger.io/v2/store/order/1234', 'get');

      expect(operation?.schema.parameters).toHaveLength(1);
      expect(operation?.schema.operationId).toBe('getOrderById');
      expect(operation?.path).toBe('/store/order/{orderId}');
      expect(operation?.method).toBe('get');
    });

    describe('server variables', () => {
      const apiDefinition = {
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        servers: [
          {
            url: 'https://{region}.node.example.com/v14',
            variables: {
              region: {
                default: 'us',
                enum: ['us', 'eu'],
              },
            },
          },
        ],
        paths: {
          '/api/esm': {
            put: {
              responses: {
                200: {
                  description: '200',
                },
              },
            },
          },
        },
      };

      it('should be able to find an operation where the variable matches the url', () => {
        const source = {
          url: 'https://eu.node.example.com/v14/api/esm',
          method: 'put',
        };

        const method = source.method.toLowerCase() as HttpMethods;
        const oas = new Oas(apiDefinition, { region: 'eu' });
        const operation = oas.getOperation(source.url, method);

        expect(operation).toBeDefined();
        expect(operation?.path).toBe('/api/esm');
        expect(operation?.method).toBe('put');
      });

      it("should be able to find an operation where the variable **doesn't** match the url", () => {
        const source = {
          url: 'https://eu.node.example.com/v14/api/esm',
          method: 'put' as HttpMethods,
        };

        const oas = new Oas(apiDefinition, { region: 'us' });
        const operation = oas.getOperation(source.url, source.method);

        expect(operation).toBeDefined();
        expect(operation?.path).toBe('/api/esm');
        expect(operation?.method).toBe('put');
      });

      it('should be able to find an operation if there are no user variables present', () => {
        const source = {
          url: 'https://eu.node.example.com/v14/api/esm',
          method: 'put' as HttpMethods,
        };

        const oas = new Oas(apiDefinition);
        const operation = oas.getOperation(source.url, source.method);

        expect(operation).toBeDefined();
        expect(operation?.path).toBe('/api/esm');
        expect(operation?.method).toBe('put');
      });

      it('should fail to find a match on a url that doesnt quite match', () => {
        const source = {
          url: 'https://eu.buster.example.com/v14/api/esm',
          method: 'put' as HttpMethods,
        };

        const oas = new Oas(apiDefinition, { region: 'us' });
        const operation = oas.getOperation(source.url, source.method);

        expect(operation).toBeUndefined();
      });

      it('should be able to find a match on a url with a non-default port', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://example.com:{port}' }],
          paths: {
            '/api/esm': {
              put: {
                responses: {
                  200: {
                    description: '200',
                  },
                },
              },
            },
          },
        });

        const source = {
          url: 'https://example.com:8080/api/esm',
          method: 'put' as HttpMethods,
        };

        const operation = oas.getOperation(source.url, source.method);

        expect(operation).toBeDefined();
        expect(operation?.path).toBe('/api/esm');
        expect(operation?.method).toBe('put');
      });

      it('should be able to find a match on a url with an server OAS that doesnt have fleshed out server variables', () => {
        const oas = new Oas({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          servers: [{ url: 'https://{region}.node.example.com/v14' }],
          paths: {
            '/api/esm': {
              put: {
                responses: {
                  200: {
                    description: '200',
                  },
                },
              },
            },
          },
        });

        const source = {
          url: 'https://us.node.example.com/v14/api/esm',
          method: 'put' as HttpMethods,
        };

        const operation = oas.getOperation(source.url, source.method);

        expect(operation).toBeDefined();
        expect(operation?.path).toBe('/api/esm');
        expect(operation?.method).toBe('put');
      });

      it('should be able to find a match on a url that contains colons', () => {
        const source = {
          url: 'https://api.example.com/people/GWID:3',
          method: 'post' as HttpMethods,
        };

        const operation = pathVariableQuirks.getOperation(source.url, source.method);

        expect(operation).toBeDefined();
        expect(operation?.path).toBe('/people/{personIdType}:{personId}');
        expect(operation?.method).toBe('post');
      });
    });
  });

  describe('.getOperationById()', () => {
    describe('given an operation that does have an operationId', () => {
      it('should return an operation', () => {
        const operation = petstore.getOperationById('deletePet');

        expect(operation?.path).toBe('/pet/{petId}');
        expect(operation?.method).toBe('delete');
      });

      it('should return `undefined` if not found', () => {
        expect(petstore.getOperationById('deletepet')).toBeUndefined();
      });

      it('should return an operation defined within OpenAPI 3.2 `additionalOperations`', () => {
        const operation = openapi32Features.getOperationById('lockFile');

        expect(operation?.path).toBe('/anything/files/{id}');
        expect(operation?.method).toBe('LOCK');
      });

      it('should return a webhook defined within OpenAPI 3.2 `additionalOperations`', () => {
        const webhook = additionalOps.getOperationById('fileCopiedNotification');

        expect(webhook).toBeInstanceOf(Webhook);
        expect(webhook?.path).toBe('fileCopied');
        expect(webhook?.method).toBe('NOTIFY');
      });

      describe('and the same operationId is duplicated with different casing', () => {
        it('should return the matching operation', () => {
          const spec = createOasForPaths({
            '/anything': {
              get: {
                operationId: 'findpetsbystatus',
                responses: {},
              },
              post: {
                operationId: 'findPetsByStatus',
                responses: {},
              },
            },
          });

          const operation = spec.getOperationById('findPetsByStatus');

          expect(operation?.path).toBe('/anything');
          expect(operation?.method).toBe('post');
        });
      });

      describe('and it contains non-alphanumeric characters', () => {
        it('should return an operation', () => {
          const spec = createOasForPaths({
            '/anything': {
              get: {
                operationId: 'find/?*!@#$%^&*()-=.,<>+[]{}\\|pets-by-status',
                responses: {},
              },
              post: {
                operationId: 'find/?*!@#$%^&*()-=.,<>+[]{}\\|pets-by-statuses',
                responses: {},
              },
            },
          });

          const operation = spec.getOperationById('find/?*!@#$%^&*()-=.,<>+[]{}\\|pets-by-status');

          expect(operation?.path).toBe('/anything');
          expect(operation?.method).toBe('get');
        });
      });
    });

    describe('given an api definition with webhooks', () => {
      it('should return an operation', () => {
        const webhook = webhooks.operation('newPet', 'post', { isWebhook: true });

        expect(webhook).toBeInstanceOf(Webhook);
        expect(webhook.getOperationId()).toBe('post_newpet');

        const operation = webhooks.getOperationById('post_newpet');

        expect(operation?.path).toBe('newPet');
        expect(operation?.method).toBe('post');
      });
    });

    describe('given an operation that doesnt have an operationId', () => {
      it('should return an operation', () => {
        const operation = multipleSecurities.getOperationById('get_multiple-combo-auths-duped');

        expect(operation?.path).toBe('/multiple-combo-auths-duped');
        expect(operation?.method).toBe('get');
      });

      describe('and the path we are looking for begins with double forward slashes', () => {
        it('should return an operation', () => {
          const spec = createOasForPaths({
            '//candidate/{candidate_id}/': {
              get: {
                responses: {},
              },
            },
          });

          const operationId = spec.operation('//candidate/{candidate_id}/', 'get').getOperationId();

          expect(operationId).toBe('get_candidate-candidate-id');

          const operation = spec.getOperationById(operationId);

          expect(operation?.path).toBe('//candidate/{candidate_id}/');
          expect(operation?.method).toBe('get');
        });
      });
    });
  });

  describe('.findOperationWithoutMethod()', () => {
    it('should return undefined if no server found', () => {
      const uri = 'http://localhost:3000/pet/1';

      const res = petstore.findOperationWithoutMethod(uri);

      expect(res).toBeUndefined();
    });

    it('should return undefined if origin is correct but unable to extract path', () => {
      const uri = 'http://petstore.swagger.io/';

      const res = petstore.findOperationWithoutMethod(uri);

      expect(res).toBeUndefined();
    });

    it('should return undefined if no path matches found', () => {
      const uri = 'http://petstore.swagger.io/v2/search';

      const res = petstore.findOperationWithoutMethod(uri);

      expect(res).toBeUndefined();
    });

    it('should return all results for valid path match', () => {
      const uri = 'http://petstore.swagger.io/v2/pet/1';

      const res = petstore.findOperationWithoutMethod(uri);
      const petIndexResult = petstore.api.paths?.['/pet/{petId}'];

      const expected = {
        match: {
          params: {
            petId: '1',
          },
          path: '/pet/1',
        },
        operation: {
          ...petIndexResult,
        },
        url: {
          nonNormalizedPath: '/pet/{petId}',
          origin: 'http://petstore.swagger.io/v2',
          path: '/pet/:petId',
          slugs: {
            ':petId': '1',
          },
        },
      };

      expect(res).toMatchObject(expected);
    });
  });

  describe('.hasSecurityScheme()', () => {
    it('should return true for an existing security scheme name', () => {
      expect(multipleSecurities.hasSecurityScheme('oauthScheme')).toBe(true);
      expect(multipleSecurities.hasSecurityScheme('apiKeyScheme')).toBe(true);
      expect(multipleSecurities.hasSecurityScheme('httpBearer')).toBe(true);
      expect(multipleSecurities.hasSecurityScheme('basicAuth')).toBe(true);
    });

    it('should return false for a non-existent security scheme name', () => {
      expect(multipleSecurities.hasSecurityScheme('nonExistent')).toBe(false);
    });

    it('should return false when the API has no components', () => {
      expect(
        Oas.init({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          paths: {},
        }).hasSecurityScheme('any'),
      ).toBe(false);
    });

    it('should return false when components has no `securitySchemes`', () => {
      expect(
        Oas.init({
          openapi: '3.0.0',
          info: { title: 'testing', version: '1.0.0' },
          paths: {},
          components: {},
        }).hasSecurityScheme('any'),
      ).toBe(false);
    });
  });

  describe('.getSecurityScheme()', () => {
    it('should return the security scheme object for an existing inline scheme', () => {
      const scheme = multipleSecurities.getSecurityScheme('apiKeyScheme');

      expect(scheme).toStrictEqual({
        type: 'apiKey',
        name: 'testKey',
        in: 'header',
      });
    });

    it('should return different scheme types correctly', () => {
      expect(multipleSecurities.getSecurityScheme('httpBearer')).toStrictEqual({
        type: 'http',
        scheme: 'bearer',
      });

      expect(multipleSecurities.getSecurityScheme('oauthScheme')).toStrictEqual({
        type: 'oauth2',
        flows: {
          implicit: {
            authorizationUrl: 'http://example.com/oauth/dialog',
            scopes: {
              'write:things': 'Add things to your account',
            },
          },
        },
      });
    });

    it('should return undefined for a non-existent security scheme name', () => {
      expect(multipleSecurities.getSecurityScheme('nonExistent')).toBeUndefined();
    });

    it('should return undefined when the API has no components or `securitySchemes`', () => {
      expect(
        Oas.init({ openapi: '3.0.0', info: { title: 'testing', version: '1.0.0' }, paths: {} }).getSecurityScheme(
          'any',
        ),
      ).toBeUndefined();
    });

    it('should lazily dereference a security scheme `$ref` and return the resolved scheme', () => {
      const oas = Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        paths: {},
        components: {
          securitySchemes: {
            inlineScheme: {
              type: 'apiKey',
              name: 'X-Key',
              in: 'header',
            },
            refScheme: {
              $ref: '#/components/securitySchemes/inlineScheme',
            },
          },
        },
      });

      expect(oas.hasSecurityScheme('refScheme')).toBe(true);

      const scheme = oas.getSecurityScheme('refScheme');

      expect(scheme).toBeDefined();
      expect(scheme).toMatchObject({
        type: 'apiKey',
        name: 'X-Key',
        in: 'header',
      });
    });

    it('should return undefined when the security scheme $ref cannot be resolved', () => {
      const oas = Oas.init({
        openapi: '3.0.0',
        info: { title: 'testing', version: '1.0.0' },
        paths: {},
        components: {
          securitySchemes: {
            invalidRef: {
              $ref: '#/components/securitySchemes/missing',
            },
          },
        },
      });

      expect(oas.getSecurityScheme('invalidRef')).toBeUndefined();
    });
  });

  describe('.getPaths()', () => {
    it('should return all paths if paths are present', () => {
      const paths = petstore.getPaths();

      expect(Object.keys(paths)).toHaveLength(14);
      expect(paths['/pet']).toStrictEqual({
        post: expect.any(Operation),
        put: expect.any(Operation),
      });
    });

    it('should return an empty object if no paths are present', () => {
      expect(webhooks.getPaths()).toStrictEqual({});
    });

    it('should include operations under the OpenAPI 3.2 `query` field', () => {
      const oas = Oas.init({
        openapi: '3.2.0',
        info: { version: '1.0.0', title: '`query` operations' },
        paths: {
          '/pets/search': {
            query: {
              operationId: 'searchPets',
              requestBody: { content: { 'application/json': { schema: { type: 'object' } } } },
              responses: { 200: { description: 'OK' } },
            },
            post: { operationId: 'createPet', responses: { 201: { description: 'Created' } } },
          },
        },
      } as OpenAPIDocument);

      const paths = oas.getPaths();

      expect(paths['/pets/search']).toStrictEqual({
        query: expect.any(Operation),
        post: expect.any(Operation),
      });
      expect(paths['/pets/search'].query.method).toBe('query');
      expect(paths['/pets/search'].query.getOperationId()).toBe('searchPets');
    });

    it('should not treat a path with only a `query` operation as empty', () => {
      const oas = Oas.init({
        openapi: '3.2.0',
        info: { version: '1.0.0', title: '`query` operations' },
        paths: {
          '/pets/search': {
            query: { operationId: 'searchPets', responses: { 200: { description: 'OK' } } },
          },
        },
      } as OpenAPIDocument);

      expect(Object.keys(oas.getPaths()['/pets/search'])).toStrictEqual(['query']);
    });

    it("should return an empty object for the path if only only properties present aren't supported HTTP methods", () => {
      const oas = Oas.init({
        openapi: '3.0.0',
        info: {
          version: '1.0.0',
          title: 'Unknown object keys',
        },
        servers: [{ url: 'http://httpbin.org' }],
        paths: {
          '/post': {
            'x-deprecated': true,
          },
        },
      });

      expect(oas.getPaths()).toStrictEqual({
        '/post': {},
      });
    });

    it('should be able to handle, and ignore, extensions set at the `paths` level', () => {
      const oas = Oas.init({
        openapi: '3.0.0',
        info: {
          version: '1.0.0',
          title: '`paths`-level extensions',
        },
        servers: [{ url: 'http://httpbin.org' }],
        paths: {
          '/post': {},
          'x-extension-name': 'buster',
        },
      });

      expect(oas.getPaths()).toStrictEqual({
        '/post': {},
      });
    });

    it('should be able to handle OpenAPI 3.1 `pathItem` reference objects without dereferencing', () => {
      const oas = Oas.init(structuredClone(pathItemsComponentSpec));

      const paths = oas.getPaths();

      expect(Object.keys(paths)).toHaveLength(1);
      expect(paths['/pet/:id']).toStrictEqual({
        put: expect.any(Operation),
        get: expect.any(Operation),
      });
    });

    it('should not inline Path Item `$ref`s on the live definition', () => {
      const oas = Oas.init(structuredClone(pathItemsComponentSpec));

      oas.getPaths();
      oas.getTags();
      oas.getOperationById('unused');

      expect(oas.getDefinition().paths?.['/pet/:id']).toStrictEqual({
        $ref: '#/components/pathItems/singlePet',
      });
    });

    it('should include OpenAPI 3.2 `additionalOperations` alongside fixed methods', () => {
      const operations = openapi32Features.getPaths()['/anything/files/{id}'];

      expect(operations).toStrictEqual({
        get: expect.any(Operation),
        COPY: expect.any(Operation),
        LOCK: expect.any(Operation),
      });
      expect(operations.LOCK.method).toBe('LOCK');
      expect(operations.LOCK.getOperationId()).toBe('lockFile');
    });

    it('should ignore `additionalOperations` keys that repeat a fixed method', () => {
      const oas = Oas.init({
        openapi: '3.2.0',
        info: { version: '1.0.0', title: 'Invalid `additionalOperations`' },
        paths: {
          '/files': {
            additionalOperations: {
              GET: { operationId: 'getFile', responses: { 200: { description: 'OK' } } },
              COPY: { operationId: 'copyFile', responses: { 201: { description: 'Created' } } },
            },
          },
        },
      } as OpenAPIDocument);

      expect(oas.getPaths()).toStrictEqual({
        '/files': {
          COPY: expect.any(Operation),
        },
      });
    });

    it('should not modify `Object.prototype` when a path or method is `__proto__`', () => {
      // `__proto__` in an object literal sets the prototype rather than creating a key so, like a
      // user-supplied document would, this has to come in through `JSON.parse()`.
      const oas = Oas.init(
        JSON.parse(`{
          "openapi": "3.2.0",
          "info": { "version": "1.0.0", "title": "Hostile paths" },
          "paths": {
            "__proto__": {
              "additionalOperations": {
                "__proto__": { "operationId": "copy", "responses": { "201": { "description": "Created" } } }
              }
            }
          }
        }`),
      );

      const paths = oas.getPaths();
      const operations = Object.getOwnPropertyDescriptor(paths, '__proto__')?.value;
      const operation = Object.getOwnPropertyDescriptor(operations, '__proto__')?.value;

      expect(Object.hasOwn(paths, '__proto__')).toBe(true);
      expect(Object.getPrototypeOf(paths)).toBe(Object.prototype);
      expect(Object.hasOwn(operations, '__proto__')).toBe(true);
      expect(Object.getPrototypeOf(operations)).toBe(Object.prototype);
      expect(operation.getOperationId()).toBe('copy');
      expect({}).not.toHaveProperty('copy');
      expect(oas.getTags(true)).toStrictEqual(['__proto__']);
    });

    it('should ignore `additionalOperations` on definitions that are not OpenAPI 3.2', () => {
      const oas = Oas.init({
        openapi: '3.1.0',
        info: { version: '1.0.0', title: '`additionalOperations` in OpenAPI 3.1' },
        paths: {
          '/files': {
            additionalOperations: {
              COPY: { operationId: 'copyFile', responses: { 201: { description: 'Created' } } },
            },
          },
        },
      } as OpenAPIDocument);

      expect(oas.getPaths()).toStrictEqual({
        '/files': {},
      });
    });

    it('should skip `x-` path extensions and keep webhook names that start with `x-`', () => {
      const oas = Oas.init({
        openapi: '3.2.0',
        info: { version: '1.0.0', title: 'x- names' },
        paths: {
          'x-internal': {
            additionalOperations: {
              COPY: { operationId: 'copyInternal', responses: { 201: { description: 'Created' } } },
            },
          },
        },
        webhooks: {
          'x-fileCopied': {
            additionalOperations: {
              NOTIFY: { operationId: 'fileCopiedNotification', responses: { 200: { description: 'OK' } } },
            },
          },
        },
      });

      expect(oas.getPaths()).toStrictEqual({});
      expect(oas.getWebhooks()).toStrictEqual({
        'x-fileCopied': {
          NOTIFY: expect.any(Webhook),
        },
      });
      expect(oas.getWebhooks()['x-fileCopied'].NOTIFY.getOperationId()).toBe('fileCopiedNotification');
    });
  });

  describe('.getWebhooks()', () => {
    it('should return all webhooks if webhooks are present', () => {
      const hooks = webhooks.getWebhooks();

      expect(Object.keys(hooks)).toHaveLength(1);
      expect(hooks).toStrictEqual({
        newPet: {
          post: expect.any(Webhook),
          delete: expect.any(Webhook),
        },
      });
    });

    it('should return all webhooks within an OpenAPI 3.2 definition', () => {
      expect(openapi32Features.getWebhooks()).toStrictEqual({
        fileCopied: {
          post: expect.any(Webhook),
        },
      });
    });

    it('should include OpenAPI 3.2 webhook `additionalOperations`', () => {
      const hooks = additionalOps.getWebhooks();

      expect(hooks).toStrictEqual({
        fileCopied: {
          NOTIFY: expect.any(Webhook),
        },
      });
      expect(hooks.fileCopied.NOTIFY.method).toBe('NOTIFY');
      expect(hooks.fileCopied.NOTIFY.getOperationId()).toBe('fileCopiedNotification');
    });

    it('should ignore webhook `additionalOperations` on definitions that are not OpenAPI 3.2', () => {
      const oas = Oas.init({
        openapi: '3.1.0',
        info: { version: '1.0.0', title: '`additionalOperations` in OpenAPI 3.1' },
        webhooks: {
          fileCopied: {
            additionalOperations: {
              NOTIFY: { operationId: 'fileCopiedNotification', responses: { 200: { description: 'OK' } } },
            },
          },
        },
      } as OpenAPIDocument);

      expect(oas.getWebhooks()).toStrictEqual({
        fileCopied: {},
      });
    });

    it('should return an empty object if no webhooks are present', () => {
      expect(petstore.getWebhooks()).toStrictEqual({});
    });
  });

  describe('.removePath()', () => {
    it('should remove a path and all of its operations', () => {
      expect(petstore.removePath('/pet/{petId}')).toBe(true);

      expect(petstore.getDefinition().paths).not.toHaveProperty('/pet/{petId}');
      expect(Object.keys(petstore.getPaths())).toStrictEqual([
        '/pet',
        '/pet/findByStatus',
        '/pet/findByTags',
        '/pet/{petId}/uploadImage',
        '/store/inventory',
        '/store/order',
        '/store/order/{orderId}',
        '/user',
        '/user/createWithArray',
        '/user/createWithList',
        '/user/login',
        '/user/logout',
        '/user/{username}',
      ]);
    });

    it('should remove a path that only has OpenAPI 3.2 `additionalOperations`', () => {
      expect(additionalOps.removePath('/documents')).toBe(true);
      expect(Object.keys(additionalOps.getPaths())).toStrictEqual(['/files/{id}']);
    });

    it('should return false if the path does not exist', () => {
      expect(petstore.removePath('/unknown')).toBe(false);
      expect(petstore.removePath('/PET')).toBe(false);
      expect(petstore.getDefinition()).toStrictEqual(petstoreSpec);
    });

    it('should return false if the definition has no paths', () => {
      expect(webhooks.removePath('/pet')).toBe(false);
      expect(Oas.init(undefined as unknown as OpenAPIDocument).removePath('/pet')).toBe(false);
    });

    it('should remove a Path Item `$ref` without modifying the Path Item it points to', () => {
      const oas = Oas.init(structuredClone(pathItemsComponentSpec));

      expect(oas.removePath('/pet/:id')).toBe(true);
      expect(oas.getDefinition().paths).toStrictEqual({});
      expect(oas.getDefinition().components).toStrictEqual(pathItemsComponentSpec.components);
    });

    it('should not remove an extension set at the `paths` level', () => {
      const oas = Oas.init({
        openapi: '3.0.0',
        info: { version: '1.0.0', title: '`paths`-level extensions' },
        paths: {
          'x-extension': { get: { responses: { 200: { description: 'OK' } } } },
        },
      });

      expect(oas.removePath('x-extension')).toBe(false);
      expect(oas.getDefinition().paths).toHaveProperty('x-extension');
    });

    it('should not treat an inherited object property as a path', () => {
      expect(petstore.removePath('constructor')).toBe(false);
      expect(petstore.removePath('__proto__')).toBe(false);
      expect(petstore.getDefinition()).toStrictEqual(petstoreSpec);
    });

    it('should remove a path that is keyed as `__proto__`', () => {
      // `__proto__` in an object literal sets the prototype rather than creating a key so, like a
      // user-supplied document would, this has to come in through `JSON.parse()`.
      const oas = Oas.init(
        JSON.parse(`{
          "openapi": "3.0.0",
          "info": { "version": "1.0.0", "title": "Hostile paths" },
          "paths": {
            "__proto__": { "get": { "responses": { "200": { "description": "OK" } } } },
            "/pet": { "get": { "responses": { "200": { "description": "OK" } } } }
          }
        }`),
      );

      expect(oas.removePath('__proto__')).toBe(true);

      const paths = oas.getDefinition().paths as object;

      expect(Object.keys(paths)).toStrictEqual(['/pet']);
      expect(Object.getPrototypeOf(paths)).toBe(Object.prototype);
    });

    it('should not update a `$ref` that points into the removed path', () => {
      const schemaPointer = '#/paths/~1pet/get/responses/200/content/application~1json/schema';
      const oas = Oas.init({
        openapi: '3.1.0',
        info: { version: '1.0.0', title: '`$ref` into a path' },
        paths: {
          '/pet': {
            get: {
              responses: {
                200: { description: 'OK', content: { 'application/json': { schema: { type: 'object' } } } },
              },
            },
          },
          '/pets': {
            get: {
              responses: {
                200: { description: 'OK', content: { 'application/json': { schema: { $ref: schemaPointer } } } },
              },
            },
          },
        },
      });

      expect(oas.removePath('/pet')).toBe(true);
      expect(oas.getDefinition().paths).toStrictEqual({
        '/pets': {
          get: {
            responses: {
              200: { description: 'OK', content: { 'application/json': { schema: { $ref: schemaPointer } } } },
            },
          },
        },
      });
    });
  });

  describe('.removeOperation()', () => {
    it('should remove a single operation and retain the others on the path', () => {
      expect(petstore.removeOperation('/pet/{petId}', 'post')).toBe(true);

      expect(Object.keys(petstore.getPaths()['/pet/{petId}'])).toStrictEqual(['get', 'delete']);
      expect(petstore.getDefinition().paths?.['/pet/{petId}']).toStrictEqual({
        get: petstoreSpec.paths['/pet/{petId}'].get,
        delete: petstoreSpec.paths['/pet/{petId}'].delete,
      });
    });

    it('should be lenient with the casing of the method', () => {
      expect(petstore.removeOperation('/pet', 'PUT')).toBe(true);
      expect(Object.keys(petstore.getPaths()['/pet'])).toStrictEqual(['post']);
    });

    it('should remove an operation under the OpenAPI 3.2 `query` field', () => {
      expect(openapi32Features.removeOperation('/anything/documents', 'query')).toBe(true);
      expect(openapi32Features.getPaths()['/anything/documents']).toStrictEqual({});
    });

    it('should leave the path in place when its last operation is removed', () => {
      expect(petstore.removeOperation('/pet/findByStatus', 'get')).toBe(true);

      expect(petstore.getDefinition().paths?.['/pet/findByStatus']).toStrictEqual({});
      expect(petstore.getPaths()['/pet/findByStatus']).toStrictEqual({});
    });

    it('should return false if the path does not exist', () => {
      expect(petstore.removeOperation('/unknown', 'get')).toBe(false);
      expect(petstore.removeOperation('constructor', 'get')).toBe(false);
      expect(petstore.getDefinition()).toStrictEqual(petstoreSpec);
    });

    it('should return false if the path does not have the method', () => {
      expect(petstore.removeOperation('/pet', 'get')).toBe(false);
      expect(petstore.removeOperation('/pet', 'COPY')).toBe(false);
      expect(petstore.getDefinition()).toStrictEqual(petstoreSpec);
    });

    it('should return false if the definition has no paths', () => {
      expect(webhooks.removeOperation('/pet', 'get')).toBe(false);
      expect(Oas.init(undefined as unknown as OpenAPIDocument).removeOperation('/pet', 'get')).toBe(false);
    });

    it('should return false if a method is not supplied', () => {
      expect(petstore.removeOperation('/pet', undefined as unknown as string)).toBe(false);
      expect(petstore.removeOperation('/pet', null as unknown as string)).toBe(false);
      expect(petstore.getDefinition()).toStrictEqual(petstoreSpec);
    });

    it('should not update a `$ref` that points into the removed operation', () => {
      const schemaPointer = '#/paths/~1pet/get/responses/200/content/application~1json/schema';
      const post = {
        responses: {
          200: { description: 'OK', content: { 'application/json': { schema: { $ref: schemaPointer } } } },
        },
      };

      const oas = Oas.init({
        openapi: '3.1.0',
        info: { version: '1.0.0', title: '`$ref` into an operation' },
        paths: {
          '/pet': {
            get: {
              responses: {
                200: { description: 'OK', content: { 'application/json': { schema: { type: 'object' } } } },
              },
            },
            post: structuredClone(post),
          },
        },
      });

      expect(oas.removeOperation('/pet', 'get')).toBe(true);
      expect(oas.getDefinition().paths).toStrictEqual({ '/pet': { post } });
    });

    it('should not remove anything other than an operation from the Path Item', () => {
      expect(additionalOps.removeOperation('/files/{id}', 'parameters')).toBe(false);
      expect(additionalOps.removeOperation('/files/{id}', 'additionalOperations')).toBe(false);
      expect(additionalOps.getDefinition()).toStrictEqual(additionalOperationsSpec);
    });

    it('should not remove an operation from an extension set at the `paths` level', () => {
      const oas = Oas.init({
        openapi: '3.0.0',
        info: { version: '1.0.0', title: '`paths`-level extensions' },
        paths: {
          'x-extension': { get: { responses: { 200: { description: 'OK' } } } },
        },
      });

      expect(oas.removeOperation('x-extension', 'get')).toBe(false);
      expect(oas.getDefinition().paths).toHaveProperty(['x-extension', 'get']);
    });

    describe('given a path that is a Path Item `$ref`', () => {
      const singlePet = pathItemsComponentSpec.components.pathItems.singlePet;

      it('should remove the operation from the Path Item that the `$ref` points to', () => {
        const oas = Oas.init(structuredClone(pathItemsComponentSpec));

        expect(oas.removeOperation('/pet/:id', 'get')).toBe(true);

        expect(oas.getDefinition().paths).toStrictEqual(pathItemsComponentSpec.paths);
        expect(oas.getDefinition().components?.pathItems).toStrictEqual({ singlePet: { put: singlePet.put } });
        expect(Object.keys(oas.getPaths()['/pet/:id'])).toStrictEqual(['put']);
      });

      it('should remove the operation from every path that shares the Path Item', () => {
        const oas = Oas.init({
          ...structuredClone(pathItemsComponentSpec),
          paths: {
            '/pet/:id': { $ref: '#/components/pathItems/singlePet' },
            '/animal/:id': { $ref: '#/components/pathItems/singlePet' },
          },
        });

        expect(oas.removeOperation('/pet/:id', 'get')).toBe(true);

        expect(Object.keys(oas.getPaths()['/pet/:id'])).toStrictEqual(['put']);
        expect(Object.keys(oas.getPaths()['/animal/:id'])).toStrictEqual(['put']);
        expect(oas.removeOperation('/animal/:id', 'get')).toBe(false);
      });

      it('should follow a chain of `$ref`s', () => {
        const oas = Oas.init({
          ...structuredClone(pathItemsComponentSpec),
          paths: {
            '/pet/:id': { $ref: '#/components/pathItems/alias' },
          },
          components: {
            pathItems: {
              alias: { $ref: '#/components/pathItems/singlePet' },
              singlePet: structuredClone(singlePet),
            },
          },
        });

        expect(oas.removeOperation('/pet/:id', 'PUT')).toBe(true);
        expect(oas.getDefinition().components?.pathItems).toStrictEqual({
          alias: { $ref: '#/components/pathItems/singlePet' },
          singlePet: { get: singlePet.get },
        });
      });

      it('should remove the operation that `.operation()` and `.getPaths()` return', () => {
        const oas = Oas.init({
          ...structuredClone(pathItemsComponentSpec),
          paths: {
            '/pet/:id': {
              $ref: '#/components/pathItems/singlePet',
              get: { summary: 'Declared next to the `$ref`', responses: { 200: { description: 'OK' } } },
            },
          },
        });

        expect(oas.operation('/pet/:id', 'get').getSummary()).toBe('Find a pet');
        expect(oas.removeOperation('/pet/:id', 'get')).toBe(true);

        expect(oas.operation('/pet/:id', 'get').getSummary()).toBeUndefined();
        expect(Object.keys(oas.getPaths()['/pet/:id'])).toStrictEqual(['put']);
        expect(oas.getDefinition().components?.pathItems).toStrictEqual({ singlePet: { put: singlePet.put } });
      });

      it('should ignore an operation that is only declared next to a `$ref` that resolves', () => {
        const definition = {
          ...structuredClone(pathItemsComponentSpec),
          paths: {
            '/pet/:id': {
              $ref: '#/components/pathItems/singlePet',
              delete: { responses: { 204: { description: 'No Content' } } },
            },
          },
        };

        const oas = Oas.init(structuredClone(definition));

        expect(Object.keys(oas.getPaths()['/pet/:id'])).toStrictEqual(['put', 'get']);
        expect(oas.removeOperation('/pet/:id', 'delete')).toBe(false);
        expect(oas.getDefinition()).toStrictEqual(definition);
      });

      it.each([
        ['does not exist', '#/components/pathItems/unknown'],
        ['is external', './path-items.json#/singlePet'],
        ['is empty', ''],
        ['is only whitespace', '   '],
        ['points back to itself', '#/paths/~1pet~1:id'],
        ['points at an object prototype', '#/__proto__'],
        ['points at something that is not an object', '#/info/title'],
      ])('should not remove an operation declared next to a `$ref` that %s', (_, $ref) => {
        const definition = {
          ...structuredClone(pathItemsComponentSpec),
          paths: {
            '/pet/:id': {
              $ref,
              get: { summary: 'Declared next to the `$ref`', responses: { 200: { description: 'OK' } } },
            },
          },
        };

        const oas = Oas.init(structuredClone(definition));

        expect(oas.getPaths()['/pet/:id']).toStrictEqual({});
        expect(oas.removeOperation('/pet/:id', 'get')).toBe(false);
        expect(oas.getDefinition()).toStrictEqual(definition);
      });

      it('should not remove an operation declared next to a `$ref` within a chain that does not resolve', () => {
        const definition = {
          ...structuredClone(pathItemsComponentSpec),
          paths: {
            '/pet/:id': { $ref: '#/components/pathItems/alias' },
          },
          components: {
            pathItems: {
              alias: {
                $ref: '#/components/pathItems/unknown',
                get: { summary: 'Declared next to the `$ref`', responses: { 200: { description: 'OK' } } },
              },
            },
          },
        };

        const oas = Oas.init(structuredClone(definition));

        expect(oas.getPaths()['/pet/:id']).toStrictEqual({});
        expect(oas.removeOperation('/pet/:id', 'get')).toBe(false);
        expect(oas.getDefinition()).toStrictEqual(definition);
      });

      it('should remove the operation from another path that the `$ref` points to', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { version: '1.0.0', title: 'Path Item `$ref` to another path' },
          paths: {
            '/pet/:id': { $ref: '#/paths/~1animal~1:id' },
            '/animal/:id': structuredClone(singlePet),
          },
        });

        expect(oas.removeOperation('/pet/:id', 'get')).toBe(true);
        expect(oas.getDefinition().paths).toStrictEqual({
          '/pet/:id': { $ref: '#/paths/~1animal~1:id' },
          '/animal/:id': { put: singlePet.put },
        });
      });

      it('should follow a `$ref` that is percent-encoded and has escaped JSON pointer tokens', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { version: '1.0.0', title: 'Encoded Path Item `$ref`' },
          paths: {
            '/pet/:id': { $ref: '#/components/pathItems/single%20pet~1by~0id' },
          },
          components: {
            pathItems: {
              'single pet/by~id': structuredClone(singlePet),
            },
          },
        });

        expect(oas.removeOperation('/pet/:id', 'get')).toBe(true);
        expect(oas.getDefinition().components?.pathItems).toStrictEqual({
          'single pet/by~id': { put: singlePet.put },
        });
      });

      it('should not follow a `$ref` onto an object prototype', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { version: '1.0.0', title: 'Hostile Path Item `$ref`' },
          paths: {
            '/pet/:id': { $ref: '#/__proto__' },
            '/animal/:id': { $ref: '#/paths/constructor/prototype' },
          },
        });

        // `trace` is a fixed method, so if a `$ref` could reach `Object.prototype` this would be
        // found there as an operation and deleted. It is only in place for the removal calls.
        // oxlint-disable-next-line no-extend-native -- This is what a polluted prototype looks like.
        Object.defineProperty(Object.prototype, 'trace', { value: {}, configurable: true, enumerable: true });

        let removed: boolean[];
        let isStillDefined: boolean;
        try {
          removed = [oas.removeOperation('/pet/:id', 'trace'), oas.removeOperation('/animal/:id', 'trace')];
          isStillDefined = Object.hasOwn(Object.prototype, 'trace');
        } finally {
          delete (Object.prototype as { trace?: unknown }).trace;
        }

        expect(removed).toStrictEqual([false, false]);
        expect(isStillDefined).toBe(true);
      });

      it('should remove an OpenAPI 3.2 `additionalOperations` entry from the Path Item that the `$ref` points to', () => {
        const oas = Oas.init({
          openapi: '3.2.0',
          info: { version: '1.0.0', title: '`additionalOperations` behind a Path Item `$ref`' },
          paths: {
            '/files': { $ref: '#/components/pathItems/files' },
          },
          components: {
            pathItems: {
              files: {
                get: { responses: { 200: { description: 'OK' } } },
                additionalOperations: {
                  COPY: { responses: { 201: { description: 'Created' } } },
                },
              },
            },
          },
        });

        expect(oas.removeOperation('/files', 'copy')).toBe(true);
        expect(oas.getDefinition().components?.pathItems).toStrictEqual({
          files: {
            get: { responses: { 200: { description: 'OK' } } },
          },
        });
      });

      it.each([
        ['does not exist', { '/pet/:id': { $ref: '#/components/pathItems/unknown' } }],
        ['is external', { '/pet/:id': { $ref: './path-items.json#/singlePet' } }],
        ['is empty', { '/pet/:id': { $ref: '' } }],
        ['points back to itself', { '/pet/:id': { $ref: '#/paths/~1pet~1:id' } }],
        [
          'is circular',
          { '/pet/:id': { $ref: '#/paths/~1animal~1:id' }, '/animal/:id': { $ref: '#/paths/~1pet~1:id' } },
        ],
      ])('should return false if the `$ref` %s', (_, paths) => {
        const definition = { ...structuredClone(pathItemsComponentSpec), paths };
        const oas = Oas.init(structuredClone(definition));

        expect(oas.removeOperation('/pet/:id', 'get')).toBe(false);
        expect(oas.getDefinition()).toStrictEqual(definition);
      });
    });

    describe('OpenAPI 3.2 `additionalOperations`', () => {
      it('should remove an operation defined within `additionalOperations`', () => {
        expect(additionalOps.removeOperation('/files/{id}', 'COPY')).toBe(true);

        expect(Object.keys(additionalOps.getPaths()['/files/{id}'])).toStrictEqual(['get', 'LOCK']);
        expect(additionalOps.getDefinition().paths?.['/files/{id}']).toStrictEqual({
          parameters: additionalOperationsSpec.paths['/files/{id}'].parameters,
          get: additionalOperationsSpec.paths['/files/{id}'].get,
          additionalOperations: {
            LOCK: additionalOperationsSpec.paths['/files/{id}'].additionalOperations.LOCK,
          },
        });
      });

      it('should be lenient with the casing of the method', () => {
        expect(additionalOps.removeOperation('/files/{id}', 'lock')).toBe(true);
        expect(Object.keys(additionalOps.getPaths()['/files/{id}'])).toStrictEqual(['get', 'COPY']);
      });

      it('should remove a fixed method without touching `additionalOperations`', () => {
        expect(additionalOps.removeOperation('/files/{id}', 'get')).toBe(true);
        expect(Object.keys(additionalOps.getPaths()['/files/{id}'])).toStrictEqual(['COPY', 'LOCK']);
      });

      it('should remove the `additionalOperations` map along with its last operation', () => {
        expect(additionalOps.removeOperation('/files/{id}', 'COPY')).toBe(true);
        expect(additionalOps.removeOperation('/files/{id}', 'LOCK')).toBe(true);

        expect(additionalOps.getDefinition().paths?.['/files/{id}']).toStrictEqual({
          parameters: additionalOperationsSpec.paths['/files/{id}'].parameters,
          get: additionalOperationsSpec.paths['/files/{id}'].get,
        });

        expect(additionalOps.removeOperation('/documents', 'COPY')).toBe(true);
        expect(additionalOps.getDefinition().paths?.['/documents']).toStrictEqual({});
      });

      it('should remove an operation that is keyed as `__proto__`', () => {
        // `__proto__` in an object literal sets the prototype rather than creating a key so, like
        // a user-supplied document would, this has to come in through `JSON.parse()`.
        const oas = Oas.init(
          JSON.parse(`{
            "openapi": "3.2.0",
            "info": { "version": "1.0.0", "title": "Hostile methods" },
            "paths": {
              "/files": {
                "additionalOperations": {
                  "__proto__": { "responses": { "200": { "description": "OK" } } },
                  "COPY": { "responses": { "200": { "description": "OK" } } }
                }
              }
            }
          }`),
        );

        expect(oas.removeOperation('/files', '__proto__')).toBe(true);

        const additionalOperations = oas.getDefinition().paths?.['/files']?.additionalOperations as object;

        expect(Object.keys(additionalOperations)).toStrictEqual(['COPY']);
        expect(Object.getPrototypeOf(additionalOperations)).toBe(Object.prototype);
      });

      it('should not remove an `additionalOperations` key that repeats a fixed method', () => {
        const paths = {
          '/files': {
            additionalOperations: {
              GET: { responses: { 200: { description: 'OK' } } },
            },
          },
        };

        const oas = Oas.init({
          openapi: '3.2.0',
          info: { version: '1.0.0', title: 'Invalid `additionalOperations`' },
          paths: structuredClone(paths),
        });

        expect(oas.removeOperation('/files', 'GET')).toBe(false);
        expect(oas.getDefinition().paths).toStrictEqual(paths);
      });

      it('should not consult `additionalOperations` for a non-OpenAPI 3.2 definition', () => {
        const paths = {
          '/files': {
            additionalOperations: {
              COPY: { responses: { 200: { description: 'OK' } } },
            },
          },
        };

        const oas = Oas.init({
          openapi: '3.1.0',
          info: { version: '1.0.0', title: '`additionalOperations` in OpenAPI 3.1' },
          paths: structuredClone(paths),
        });

        expect(oas.removeOperation('/files', 'COPY')).toBe(false);
        expect(oas.getDefinition().paths).toStrictEqual(paths);
      });
    });
  });

  describe('.removeWebhook()', () => {
    it('should remove a webhook and all of its operations', () => {
      expect(webhooks.removeWebhook('newPet')).toBe(true);

      expect(webhooks.getDefinition()).toHaveProperty('webhooks', {});
      expect(webhooks.getWebhooks()).toStrictEqual({});
    });

    it('should remove a webhook that only has OpenAPI 3.2 `additionalOperations`', () => {
      expect(additionalOps.removeWebhook('fileCopied')).toBe(true);
      expect(additionalOps.getWebhooks()).toStrictEqual({});
    });

    it('should return false if the webhook does not exist', () => {
      expect(webhooks.removeWebhook('unknown')).toBe(false);
      expect(webhooks.removeWebhook('NEWPET')).toBe(false);
      expect(webhooks.removeWebhook('constructor')).toBe(false);
      expect(webhooks.getDefinition()).toStrictEqual(webhooksSpec);
    });

    it('should return false if the definition has no webhooks', () => {
      expect(petstore.removeWebhook('newPet')).toBe(false);
      expect(petstore.removeWebhook('newPet', 'post')).toBe(false);
      expect(petstore.getDefinition()).toStrictEqual(petstoreSpec);
    });

    it('should not remove a path with the same name', () => {
      expect(petstore.removeWebhook('/pet')).toBe(false);
      expect(petstore.getDefinition()).toStrictEqual(petstoreSpec);
    });

    it('should remove a webhook with a name that starts with `x-`', () => {
      const oas = Oas.init({
        openapi: '3.1.0',
        info: { version: '1.0.0', title: 'Webhook names that start with `x-`' },
        webhooks: {
          'x-newPet': { post: { responses: { 200: { description: 'OK' } } } },
        },
      });

      expect(oas.removeWebhook('x-newPet')).toBe(true);
      expect(oas.getDefinition()).toHaveProperty('webhooks', {});
    });

    it('should remove the whole webhook if the method is `undefined`', () => {
      const method: string | undefined = undefined;

      expect(webhooks.removeWebhook('newPet', method)).toBe(true);
      expect(webhooks.getDefinition()).toHaveProperty('webhooks', {});
    });

    describe('given a method', () => {
      it('should remove a single operation and retain the others on the webhook', () => {
        expect(webhooks.removeWebhook('newPet', 'post')).toBe(true);

        expect(webhooks.getWebhooks()).toStrictEqual({
          newPet: {
            delete: expect.any(Webhook),
          },
        });
      });

      it('should be lenient with the casing of the method', () => {
        expect(webhooks.removeWebhook('newPet', 'DELETE')).toBe(true);
        expect(Object.keys(webhooks.getWebhooks().newPet)).toStrictEqual(['post']);
      });

      it('should leave the webhook in place when its last operation is removed', () => {
        expect(webhooks.removeWebhook('newPet', 'post')).toBe(true);
        expect(webhooks.removeWebhook('newPet', 'delete')).toBe(true);

        expect(webhooks.getDefinition()).toHaveProperty('webhooks', { newPet: {} });
      });

      it('should remove an operation defined within OpenAPI 3.2 `additionalOperations`', () => {
        expect(additionalOps.removeWebhook('fileCopied', 'notify')).toBe(true);

        expect(additionalOps.getDefinition()).toHaveProperty('webhooks', { fileCopied: {} });
        expect(additionalOps.getWebhooks()).toStrictEqual({ fileCopied: {} });
      });

      it('should remove the operation from the Path Item that a webhook `$ref` points to', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { version: '1.0.0', title: 'Webhook behind a Path Item `$ref`' },
          webhooks: {
            newPet: { $ref: '#/components/pathItems/newPet' },
          },
          components: {
            pathItems: {
              newPet: {
                post: { responses: { 200: { description: 'OK' } } },
                delete: { responses: { 204: { description: 'No Content' } } },
              },
            },
          },
        });

        expect(oas.removeWebhook('newPet', 'post')).toBe(true);

        expect(oas.getDefinition()).toHaveProperty('webhooks', { newPet: { $ref: '#/components/pathItems/newPet' } });
        expect(oas.getDefinition().components?.pathItems).toStrictEqual({
          newPet: {
            delete: { responses: { 204: { description: 'No Content' } } },
          },
        });
        expect(Object.keys(oas.getWebhooks().newPet)).toStrictEqual(['delete']);
      });

      it('should remove the operation from a path that a webhook `$ref` points to', () => {
        const oas = Oas.init({
          openapi: '3.1.0',
          info: { version: '1.0.0', title: 'Webhook `$ref` to a path' },
          paths: {
            '/pet': {
              post: { responses: { 200: { description: 'OK' } } },
              put: { responses: { 200: { description: 'OK' } } },
            },
          },
          webhooks: {
            newPet: { $ref: '#/paths/~1pet' },
          },
        });

        expect(oas.removeWebhook('newPet', 'post')).toBe(true);
        expect(oas.getDefinition().paths).toStrictEqual({
          '/pet': {
            put: { responses: { 200: { description: 'OK' } } },
          },
        });
      });

      describe('given a webhook `$ref` that has operations declared next to it', () => {
        const newPet = {
          post: { summary: 'New pet', responses: { 200: { description: 'OK' } } },
          delete: { responses: { 204: { description: 'No Content' } } },
        };

        const besideRef = {
          post: { summary: 'Declared next to the `$ref`', responses: { 200: { description: 'OK' } } },
          put: { responses: { 200: { description: 'OK' } } },
        };

        const createDefinition = ($ref: string) => ({
          openapi: '3.1.0',
          info: { version: '1.0.0', title: 'Webhook `$ref` with operations next to it' },
          webhooks: {
            newPet: { $ref, ...structuredClone(besideRef) },
          },
          components: {
            pathItems: {
              newPet: structuredClone(newPet),
            },
          },
        });

        it('should remove the operation that `.operation()` and `.getWebhooks()` return', () => {
          const definition = createDefinition('#/components/pathItems/newPet');
          const oas = Oas.init(structuredClone(definition));

          expect(oas.operation('newPet', 'post', { isWebhook: true }).getSummary()).toBe('New pet');
          expect(oas.removeWebhook('newPet', 'post')).toBe(true);

          expect(Object.keys(oas.getWebhooks().newPet)).toStrictEqual(['delete']);
          expect(oas.getDefinition()).toStrictEqual({
            ...definition,
            components: { pathItems: { newPet: { delete: newPet.delete } } },
          });
        });

        it('should ignore an operation that is only declared next to a `$ref` that resolves', () => {
          const definition = createDefinition('#/components/pathItems/newPet');
          const oas = Oas.init(structuredClone(definition));

          expect(Object.keys(oas.getWebhooks().newPet)).toStrictEqual(['post', 'delete']);
          expect(oas.removeWebhook('newPet', 'put')).toBe(false);
          expect(oas.getDefinition()).toStrictEqual(definition);
        });

        it.each([
          ['does not exist', '#/components/pathItems/unknown'],
          ['is external', './path-items.json#/newPet'],
          ['is empty', ''],
          ['points back to itself', '#/webhooks/newPet'],
        ])('should not remove an operation declared next to a `$ref` that %s', (_, $ref) => {
          const definition = createDefinition($ref);
          const oas = Oas.init(structuredClone(definition));

          expect(oas.getWebhooks().newPet).toStrictEqual({});
          expect(oas.removeWebhook('newPet', 'post')).toBe(false);
          expect(oas.getDefinition()).toStrictEqual(definition);
        });
      });

      it('should return false if the webhook does not exist', () => {
        expect(webhooks.removeWebhook('unknown', 'post')).toBe(false);
        expect(webhooks.getDefinition()).toStrictEqual(webhooksSpec);
      });

      it('should return false if the method is `null`', () => {
        expect(webhooks.removeWebhook('newPet', null as unknown as string)).toBe(false);
        expect(webhooks.getDefinition()).toStrictEqual(webhooksSpec);
      });

      it('should return false if the webhook does not have the method', () => {
        expect(webhooks.removeWebhook('newPet', 'get')).toBe(false);
        expect(additionalOps.removeWebhook('fileCopied', 'COPY')).toBe(false);
        expect(webhooks.getDefinition()).toStrictEqual(webhooksSpec);
        expect(additionalOps.getDefinition()).toStrictEqual(additionalOperationsSpec);
      });
    });
  });

  describe('.getTags()', () => {
    it('should return all tags that are present in a definition', () => {
      expect(petstore.getTags()).toStrictEqual(['pet', 'store', 'user']);
      expect(webhooks.getTags()).toStrictEqual(['Webhooks']);
    });

    it('should include tags from OpenAPI 3.2 `additionalOperations` and webhooks', () => {
      expect(openapi32Features.getTags()).toStrictEqual(['Files', 'Documents', 'Events', 'Webhooks']);
    });

    it('should include tags from webhooks defined within OpenAPI 3.2 `additionalOperations`', () => {
      expect(additionalOps.getTags()).toStrictEqual(['Files', 'WebDAV', 'Documents', 'Webhooks']);
    });

    it('should respect `tags` array ordering', () => {
      expect(orderedTags.getTags()).toStrictEqual(['user', 'store', 'pet', 'endpoint']);
    });

    it('should acknowledge `disable-tag-sorting` extension', () => {
      orderedTags.api['x-readme'] = { 'disable-tag-sorting': true };

      expect(orderedTags.getTags()).toStrictEqual(['pet', 'endpoint', 'store', 'user']);
    });

    describe('setIfMissing option', () => {
      it('should return no tags if none are present', () => {
        expect(serverVariables.getTags()).toHaveLength(0);
      });

      it('should ensure that operations without a tag still have a tag set as the path name if `setIfMissing` is true', () => {
        expect(serverVariables.getTags(true)).toStrictEqual(['/post', '/tables/{tableId}/rows/{rowId}']);
      });
    });
  });

  describe('.hasExtension()', () => {
    it('should return true if the extension exists', () => {
      const oas = Oas.init({
        ...petstoreSpec,
        'x-samples-languages': false,
      });

      expect(oas.hasExtension('x-samples-languages')).toBe(true);
    });

    it("should return false if the extension doesn't exist", () => {
      expect(petstore.hasExtension('x-readme')).toBe(false);
    });

    it('should not fail if the Oas instance has no API definition', () => {
      // @ts-expect-error -- mistyping test case
      const oas = Oas.init();

      expect(oas.hasExtension('x-readme')).toBe(false);
    });
  });
});
