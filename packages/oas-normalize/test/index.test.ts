// oxlint-disable jest/no-conditional-expect
import type { ParserOptions, OpenAPIDocument } from '@readme/openapi-parser';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import petstoreSwagger from '@readme/oas-examples/2.0/json/petstore.json' with { type: 'json' };
import circular from '@readme/oas-examples/3.0/json/circular.json' with { type: 'json' };
import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import webhooks from '@readme/oas-examples/3.1/json/webhooks.json' with { type: 'json' };
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import OASNormalize from '../src/index.js';

import postman from './__fixtures__/postman/petstore.collection.json' with { type: 'json' };

const { dnsLookup } = vi.hoisted(() => ({
  dnsLookup: vi.fn<() => Promise<{ address: string; family: number }[]>>(() =>
    Promise.resolve([{ address: '93.184.216.34', family: 4 }]),
  ),
}));

// `@apidevtools/json-schema-ref-parser` imports `lookup` as a named export from
// `node:dns/promises` when determining URL safety.
vi.mock(import('node:dns/promises'), async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    lookup: dnsLookup as unknown as typeof actual.lookup,
    default: {
      ...actual.default,
      lookup: dnsLookup as unknown as typeof actual.lookup,
    },
  };
});

// `HTTPResolver` pins connections via a separate `undici` `fetch` + `Agent` dispatcher.
// That dispatcher bypasses `nock` and will attempt a real TCP connect to whatever DNS
// returned (here, our mocked public IP), hanging until the resolver's 60s timeout.
//
// Route those requests through the global `fetch` (no dispatcher) so `nock` can intercept.
// `vitest.config.mts` also aliases `undici` to the repo-root install so this mock can't
// accidentally patch a package-local copy while ref-parser keeps using a different one.
vi.mock(import('undici'), async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetch: ((input: unknown, init?: RequestInit & { dispatcher?: unknown }) => {
      if (init && 'dispatcher' in init) {
        const { dispatcher: _dispatcher, ...rest } = init;
        return globalThis.fetch(input as RequestInfo | URL, rest);
      }

      return globalThis.fetch(input as RequestInfo | URL, init);
    }) as unknown as typeof actual.fetch,
  };
});

type ValidateOptions = Required<Parameters<OASNormalize['validate']>[0]>;

const __dirname = import.meta.dirname;

function specWithRef(ref: string) {
  return {
    openapi: '3.1.0',
    info: { title: 'File root', version: '1.0.0' },
    paths: {
      '/pets': {
        get: {
          responses: {
            '200': {
              description: 'ok',
              content: {
                'application/json': {
                  schema: { $ref: ref },
                },
              },
            },
          },
        },
      },
    },
  };
}

describe('OASNormalize', () => {
  describe('.load()', () => {
    describe.each([
      ['Swagger 2.0', '2.0'],
      ['OpenAPI 3.0', '3.0'],
      ['OpenAPI 3.1', '3.1'],
      ['OpenAPI 3.2', '3.2'],
    ])('%s support', (_, version) => {
      let json: Record<string, unknown>;
      let yaml: string;

      beforeEach(() => {
        json = JSON.parse(
          fs.readFileSync(require.resolve(`@readme/oas-examples/${version}/json/petstore.json`), 'utf8'),
        );
        yaml = require.resolve(`@readme/oas-examples/${version}/yaml/petstore.yaml`);
      });

      it('should reject if unrecognized file supplied', async () => {
        await expect(new OASNormalize(undefined).load()).rejects.toThrow('Could not load this file.');
      });

      it('should support JSON objects', async () => {
        const o = new OASNormalize(structuredClone(json));

        await expect(o.load()).resolves.toStrictEqual(json);
      });

      it('should support stringified JSON objects', async () => {
        const def = JSON.stringify(structuredClone(json));
        const o = new OASNormalize(def);

        await expect(o.load()).resolves.toStrictEqual(json);
      });

      it('should support YAML', async () => {
        const o = new OASNormalize(fs.readFileSync(yaml, 'utf8'));

        await expect(o.load()).resolves.toStrictEqual(json);
      });

      it('should support buffers', async () => {
        const o = new OASNormalize(fs.readFileSync(yaml));

        await expect(o.load()).resolves.toStrictEqual(json);
      });

      describe('urls', () => {
        it('should support URLs', async () => {
          nock('http://example.com').get(`/api-${version}.json`).reply(200, json);

          const o = new OASNormalize(`http://example.com/api-${version}.json`);

          await expect(o.load()).resolves.toStrictEqual(json);
        });

        it('should support HTTPS URLs', async () => {
          nock('https://example.com').get(`/api-${version}.json`).reply(200, json);

          const o = new OASNormalize(`https://example.com/api-${version}.json`);

          await expect(o.load()).resolves.toStrictEqual(json);
        });

        it('should not support private IPs', async () => {
          nock('http://10.0.0.1').get(`/api-${version}.json`).reply(200, json);

          const o = new OASNormalize(`http://10.0.0.1/api-${version}.json`);

          await expect(o.load()).rejects.toThrow(
            `Unable to resolve $ref pointer "http://10.0.0.1/api-${version}.json"`,
          );
        });

        it('should not support IPv4-mapped IMDS addresses', async () => {
          const o = new OASNormalize('http://[::ffff:169.254.169.254]/latest/meta-data/iam/security-credentials/role');

          // `prepareURL` / `URL` canonicalizes the IPv4-mapped literal to hex form.
          await expect(o.load()).rejects.toThrow(
            'Unable to resolve $ref pointer "http://[::ffff:a9fe:a9fe]/latest/meta-data/iam/security-credentials/role"',
          );
        });

        it('should not follow redirects onto private IPs', async () => {
          nock('http://example.com').get(`/api-${version}.json`).reply(302, undefined, {
            Location: 'http://169.254.169.254/latest/meta-data/',
          });
          nock('http://169.254.169.254').get('/latest/meta-data/').reply(200, 'SECRET');

          const o = new OASNormalize(`http://example.com/api-${version}.json`);

          await expect(o.load()).rejects.toThrow(
            '"http://169.254.169.254/latest/meta-data/" is unable to be downloaded',
          );
        });

        it('should follow redirects onto public addresses', async () => {
          nock('https://example.com')
            .get(`/api-${version}.json`)
            .reply(302, undefined, {
              Location: `https://example.com/cdn/api-${version}.json`,
            })
            .get(`/cdn/api-${version}.json`)
            .reply(200, json);

          const o = new OASNormalize(`https://example.com/api-${version}.json`);

          await expect(o.load()).resolves.toStrictEqual(json);
        });

        it('should throw on a URL returning a non-200 status', async () => {
          nock('https://example.com').get(`/404.json`).reply(404);

          const o = new OASNormalize(`https://example.com/404.json`);

          await expect(o.validate()).rejects.toThrow('Error downloading https://example.com/404.json: HTTP ERROR 404');
        });

        it('should throw on a URL returning an invalid API definition', async () => {
          nock('https://example.com').get(`/invalid-json.json`).reply(200);

          const o = new OASNormalize(`https://example.com/invalid-json.json`);

          await expect(o.validate()).rejects.toThrow(
            '"https://example.com/invalid-json.json" is not a valid JSON Schema',
          );
        });

        it('should support URLs with basic auth', async () => {
          nock('https://example.com', {
            reqheaders: {
              Authorization: `Basic ${btoa('username:password')}`,
            },
          })
            .get(`/api-${version}.json`)
            .reply(200, json);

          const o = new OASNormalize(`https://username:password@example.com/api-${version}.json`);

          await expect(o.load()).resolves.toStrictEqual(json);
        });

        it('should convert GitHub repo URLs to raw URLs', async () => {
          nock('https://raw.githubusercontent.com')
            .get('/readmeio/oas-examples/main/3.0/json/petstore.json')
            .reply(200, json);

          const o = new OASNormalize('https://github.com/readmeio/oas-examples/blob/main/3.0/json/petstore.json');

          await expect(o.load()).resolves.toStrictEqual(json);
        });
      });

      describe('paths', () => {
        it('should support paths', async () => {
          const o = new OASNormalize(yaml, { enablePaths: true });

          await expect(o.load()).resolves.toStrictEqual(json);
        });

        it('should reject if `enablePaths` is not set', async () => {
          // Nothing is resolved against the working directory until local files are allowed.
          const resolve = vi.spyOn(path, 'resolve');
          const o = new OASNormalize(yaml, { pathsRoot: './specs' });

          expect(resolve).not.toHaveBeenCalled();

          resolve.mockRestore();

          await expect(o.load()).rejects.toThrow('Use `opts.enablePaths` to enable accessing local files.');
        });

        it('should not allow you to `$ref` files from the filesystem if `enablePaths` is disabled', async () => {
          const spec = {
            openapi: '3.1.0',
            info: {
              version: '1.0.0',
              title: 'Swagger Petstore',
            },
            paths: {
              '/': {
                post: {
                  parameters: [
                    {
                      in: 'query',
                      name: 'filter',
                      schema: {
                        $ref: '/etc/passwd',
                      },
                    },
                  ],
                },
              },
            },
          };

          const o = new OASNormalize(spec, { enablePaths: false });

          await expect(o.validate()).rejects.toThrow('Unable to resolve $ref pointer "/etc/passwd"');
        });

        describe('with a `file://` `$ref` pointer', () => {
          const spec = {
            openapi: '3.1.0',
            info: {
              version: '1.0.0',
              title: 'Swagger Petstore',
            },
            paths: {
              '/': {
                post: {
                  parameters: [
                    {
                      in: 'query',
                      name: 'filter',
                      schema: {
                        $ref: 'file:///etc/passwd',
                      },
                    },
                  ],
                },
              },
            },
          };

          it('should not allow `file://` `$ref`s when `enablePaths` is disabled', async () => {
            const o = new OASNormalize(spec, { enablePaths: false });

            await expect(o.validate()).rejects.toThrow('Unable to resolve $ref pointer "file:///etc/passwd"');
          });

          it('should not allow `validate({ parser })` to re-enable filesystem `$ref`s when `enablePaths` is disabled', async () => {
            const o = new OASNormalize(spec, { enablePaths: false });

            await expect(o.validate({ parser: {} })).rejects.toThrow(
              'Unable to resolve $ref pointer "file:///etc/passwd"',
            );
            await expect(o.validate({ parser: { resolve: { http: { timeout: 10 } } } })).rejects.toThrow(
              'Unable to resolve $ref pointer "file:///etc/passwd"',
            );
          });

          it('should not allow `pathsRoot` to re-enable filesystem `$ref`s when `enablePaths` is disabled', async () => {
            const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oas-normalize-root-'));

            try {
              const o = new OASNormalize(spec, { enablePaths: false, pathsRoot: root });

              await expect(o.validate()).rejects.toThrow('Unable to resolve $ref pointer "file:///etc/passwd"');
            } finally {
              fs.rmSync(root, { recursive: true, force: true });
            }
          });
        });
      });
    });

    describe('Postman support', () => {
      it('should be able to load a Postman collection', async () => {
        const o = new OASNormalize(structuredClone(postman));

        await expect(o.load()).resolves.toStrictEqual(
          expect.objectContaining({
            info: expect.objectContaining({
              _postman_id: '0b2e8577-2899-4229-bb1c-4cb031108c2f',
            }),
          }),
        );
      });
    });

    describe('quirks', () => {
      it('should not convert date strings in YAML files into Date objects', async () => {
        const yaml = require.resolve('./__fixtures__/quirks/yaml-date.yaml');
        const o = new OASNormalize(fs.readFileSync(yaml, 'utf8'));

        const s = (await o.load()) as unknown as OpenAPIDocument;

        expect(s.info.version).toStrictEqual(expect.any(String));
      });
    });
  });

  describe('.bundle()', () => {
    describe('external schema', () => {
      it('should bundle an external schema in', async () => {
        const contents = require.resolve('./__fixtures__/bundle/definition.json');
        const o = new OASNormalize(contents, { enablePaths: true });
        const bundled = (await o.bundle()) as OpenAPIDocument;

        expect(bundled.components?.requestBodies?.Pet).toStrictEqual({
          description: 'Pet object that needs to be added to the store',
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/requestBodies/Pet/content/application~1xml/schema',
              },
            },
            'application/xml': {
              schema: expect.objectContaining({
                type: 'object',
                required: ['name', 'photoUrls'],
                properties: expect.objectContaining({
                  id: {
                    type: 'integer',
                    format: 'int64',
                    readOnly: true,
                  },
                }),
              }),
            },
          },
        });
      });
    });

    describe('Postman support', () => {
      it('should convert a Postman collection if supplied', async () => {
        const o = new OASNormalize(structuredClone(postman));
        const bundled = (await o.bundle()) as OpenAPIDocument;

        // There's nothing to bundle in a Postman collection so we're really just testing here if it
        // was properly converted to an OpenAPI definition.
        expect(bundled.components).toStrictEqual({
          securitySchemes: {
            apikeyAuth: { type: 'http', scheme: 'apikey' },
            oauth2Auth: { type: 'http', scheme: 'oauth2' },
          },
        });
      });
    });
  });

  describe('.convert()', () => {
    describe.each([
      ['Swagger 2.0', '2.0'],
      ['OpenAPI 3.0', '3.0'],
      ['OpenAPI 3.1', '3.1'],
      ['OpenAPI 3.2', '3.2'],
    ])('%s support', (_, version) => {
      it.runIf(version === '3.1' || version === '3.2')(
        'should not attempt to upconvert an OpenAPI definition if we dont need to',
        async () => {
          const json = JSON.parse(
            fs.readFileSync(require.resolve(`@readme/oas-examples/${version}/json/webhooks.json`), 'utf8'),
          );
          const o = new OASNormalize(structuredClone(json));

          await expect(o.convert()).resolves.toStrictEqual(json);
        },
      );

      it('should validate a URL hosting JSON as expected', async () => {
        const json = JSON.parse(
          fs.readFileSync(require.resolve(`@readme/oas-examples/${version}/json/petstore.json`), 'utf8'),
        );

        nock('http://example.com').get(`/api-${version}.json`).reply(200, structuredClone(json));
        const o = new OASNormalize(`http://example.com/api-${version}.json`);

        await expect(o.convert()).resolves.toMatchSnapshot();
      });

      it('should validate a JSON path as expected', async () => {
        const o = new OASNormalize(require.resolve(`@readme/oas-examples/${version}/json/petstore.json`), {
          enablePaths: true,
        });

        await expect(o.convert()).resolves.toMatchSnapshot();
      });

      it('should validate a URL hosting YAML as expected', async () => {
        const yaml = fs.readFileSync(require.resolve(`@readme/oas-examples/${version}/yaml/petstore.yaml`), 'utf8');
        nock('http://example.com').get(`/api-${version}.yaml`).reply(200, yaml);
        const o = new OASNormalize(`http://example.com/api-${version}.yaml`);

        await expect(o.convert()).resolves.toMatchSnapshot();
      });

      it('should validate a YAML path as expected', async () => {
        const o = new OASNormalize(require.resolve(`@readme/oas-examples/${version}/yaml/petstore.yaml`), {
          enablePaths: true,
        });

        await expect(o.convert()).resolves.toMatchSnapshot();
      });
    });

    describe('Postman support', () => {
      it('should support converting a Postman collection to OpenAPI (validating it in the process)', async () => {
        const o = new OASNormalize(require.resolve('./__fixtures__/postman/petstore.collection.json'), {
          enablePaths: true,
        });

        await expect(o.convert()).resolves.toMatchSnapshot();
      });
    });
  });

  describe('.dereference()', () => {
    it('should dereference a definition', async () => {
      expect(petstore.paths['/pet'].post.requestBody).toStrictEqual({
        $ref: '#/components/requestBodies/Pet',
      });

      const o = new OASNormalize(structuredClone(petstore));
      const dereferenced = (await o.dereference()) as OpenAPIDocument;

      expect(dereferenced?.paths?.['/pet']?.post?.requestBody).toStrictEqual({
        description: 'Pet object that needs to be added to the store',
        required: true,
        content: {
          'application/json': expect.any(Object),
          'application/xml': expect.any(Object),
        },
      });
    });

    describe('Postman support', () => {
      it('should convert a Postman collection if supplied', async () => {
        const o = new OASNormalize(structuredClone(postman));
        const dereferenced = (await o.dereference()) as OpenAPIDocument;

        expect(dereferenced?.paths?.['/v2/pet']?.post?.requestBody).toStrictEqual({
          content: {
            'application/json': {
              schema: {
                type: 'object',
                example: expect.objectContaining({
                  name: 'doggie',
                }),
              },
            },
          },
        });
      });
    });

    describe('parser options', () => {
      describe('given a circular API definition', () => {
        describe('and we want to ignore circular refs', () => {
          it('should support supplying options down to the parser', async () => {
            expect(circular?.components?.schemas?.ErrorMessage).toMatchObject({
              properties: expect.objectContaining({
                inner: { $ref: '#/components/schemas/ErrorMessage' },
              }),
            });

            const o = new OASNormalize(structuredClone(circular), {
              parser: {
                dereference: {
                  circular: 'ignore',
                },
              },
            });

            const dereferenced = (await o.dereference()) as OpenAPIDocument;

            expect(dereferenced?.components?.schemas?.ErrorMessage).toMatchObject({
              properties: expect.objectContaining({
                inner: { $ref: '#/components/schemas/ErrorMessage' },
              }),
            });
          });
        });

        describe('and we want to prevent circular refs', () => {
          it('should support supplying options down to the parser', async () => {
            const o = new OASNormalize(structuredClone(circular), {
              parser: {
                dereference: {
                  circular: false,
                },
              },
            });

            await expect(o.dereference()).rejects.toThrow(
              /Circular \$ref pointer found at \/(.*)\/components\/schemas\/ErrorMessage\/properties\/inner/,
            );
          });
        });
      });
    });

    describe('#deref alias', () => {
      it('should dereference a definition', async () => {
        expect(petstore.paths['/pet'].post.requestBody).toStrictEqual({
          $ref: '#/components/requestBodies/Pet',
        });

        const o = new OASNormalize(structuredClone(petstore));
        const dereferenced = (await o.deref()) as OpenAPIDocument;

        expect(dereferenced?.paths?.['/pet']?.post?.requestBody).toStrictEqual({
          description: 'Pet object that needs to be added to the store',
          required: true,
          content: {
            'application/json': expect.any(Object),
            'application/xml': expect.any(Object),
          },
        });
      });
    });
  });

  describe('.validate()', () => {
    it("should not convert a Swagger definition to OpenAPI if we don't want to", async () => {
      const o = new OASNormalize(structuredClone(petstoreSwagger));

      await expect(o.validate()).resolves.toStrictEqual({
        specification: 'Swagger',
        valid: true,
        warnings: [],
      });
    });

    it('should not attempt to upconvert an OpenAPI definition if we dont need to', async () => {
      const o = new OASNormalize(structuredClone(webhooks));

      await expect(o.validate()).resolves.toStrictEqual({
        specification: 'OpenAPI',
        valid: true,
        warnings: [],
      });
    });

    describe('and we have an invalid definition', () => {
      describe('and there is a missing component', () => {
        it.each([
          ['throw an error by default'],
          ['return a result object if `shouldThrowIfInvalid` is false', { shouldThrowIfInvalid: false }],
        ] as [string, ValidateOptions][])('should %s', async (_, opts) => {
          const contents = path.join(__dirname, '__fixtures__', 'invalid', 'swagger.json');
          const o = new OASNormalize(contents, { enablePaths: true });

          if (opts && 'shouldThrowIfInvalid' in opts) {
            await expect(o.validate(opts)).resolves.toMatchSnapshot();
          } else {
            await expect(o.validate(opts)).rejects.toMatchSnapshot();
          }
        });
      });

      describe('and there is a missing schema', () => {
        it.each([
          ['throw an error by default'],
          ['return a result object if `shouldThrowIfInvalid` is false', { shouldThrowIfInvalid: false }],
        ] as [string, ValidateOptions][])('should %s', async (_, opts) => {
          const contents = path.join(__dirname, '__fixtures__', 'invalid', 'openapi.json');
          const o = new OASNormalize(contents, { enablePaths: true });

          if (opts && 'shouldThrowIfInvalid' in opts) {
            await expect(o.validate(opts)).resolves.toMatchSnapshot();
          } else {
            await expect(o.validate(opts)).rejects.toMatchSnapshot();
          }
        });
      });

      describe("and it doesn't match the spec", () => {
        it.each([
          ['throw an error by default'],
          ['return a result object if `shouldThrowIfInvalid` is false', { shouldThrowIfInvalid: false }],
        ] as [string, ValidateOptions][])('should %s', async (_, opts) => {
          // This definition is missing `paths` which should incur a failed validation check.
          const o = new OASNormalize({
            openapi: '3.0.3',
            info: {
              title: 'Example OpenAPI base file for `oas`.',
              version: '1.0',
            },
          });

          if (opts && 'shouldThrowIfInvalid' in opts) {
            await expect(o.validate(opts)).resolves.toMatchSnapshot();
          } else {
            await expect(o.validate(opts)).rejects.toMatchSnapshot();
          }
        });
      });

      describe("and it doesn't match the schema", () => {
        it.each([
          ['throw an error by default'],
          ['return a result object if `shouldThrowIfInvalid` is false', { shouldThrowIfInvalid: false }],
        ] as [string, ValidateOptions][])('should %s', async (_, opts) => {
          const o = new OASNormalize(require.resolve('./__fixtures__/invalid/openapi-3.1.json'), { enablePaths: true });

          if (opts && 'shouldThrowIfInvalid' in opts) {
            await expect(o.validate(opts)).resolves.toMatchSnapshot();
          } else {
            await expect(o.validate(opts)).rejects.toMatchSnapshot();
          }
        });
      });

      describe('and it contains lots of problems', () => {
        it.each([
          ['throw an error by default with all errors'],
          [
            'return a result object with all errors if `shouldThrowIfInvalid` is false',
            { shouldThrowIfInvalid: false },
          ],
        ] as [string, ValidateOptions][])('should %s', async (_, opts) => {
          const o = new OASNormalize(require.resolve('./__fixtures__/invalid/openapi-very-invalid.json'), {
            enablePaths: true,
          });

          if (opts && 'shouldThrowIfInvalid' in opts) {
            await expect(o.validate(opts)).resolves.toMatchSnapshot();
          } else {
            await expect(o.validate(opts)).rejects.toMatchSnapshot();
          }
        });
      });

      describe('and it also contains errors that can be classified as warnings', () => {
        it.each([
          ['throw an error by default'],
          ['return a result object if `shouldThrowIfInvalid` is false', { shouldThrowIfInvalid: false }],
        ] as [string, ValidateOptions][])('should %s', async (_, opts) => {
          const yaml = require.resolve('./__fixtures__/quirks/duplicate-operation-params.yaml');
          const o = new OASNormalize(fs.readFileSync(yaml, 'utf8'));

          const parserOptions: ParserOptions = {
            validate: {
              rules: {
                openapi: {
                  'duplicate-non-request-body-parameters': 'warning',
                },
              },
            },
          };

          if (opts && 'shouldThrowIfInvalid' in opts) {
            await expect(o.validate({ ...opts, parser: parserOptions })).resolves.toMatchSnapshot();
          } else {
            await expect(o.validate({ parser: parserOptions })).rejects.toMatchSnapshot();
          }
        });
      });

      it('should error out for empty file', async () => {
        const o = new OASNormalize(require.resolve('./__fixtures__/invalid/empty.json'), {
          enablePaths: true,
        });

        await expect(o.validate()).rejects.toStrictEqual(new Error('No file contents found.'));
        // This should still throw an exception because we couldn't load the file to validate.
        await expect(o.validate({ shouldThrowIfInvalid: false })).rejects.toStrictEqual(
          new Error('No file contents found.'),
        );
      });

      describe('and `opts.colorizeErrors` is present', () => {
        it('should colorize errors', async () => {
          const o = new OASNormalize(require.resolve('./__fixtures__/invalid/openapi-3.1.json'), {
            colorizeErrors: true,
            enablePaths: true,
          });

          await expect(o.validate()).rejects.toMatchSnapshot();
        });
      });
    });

    describe('and we have a definition with errors that can be classified as warnings', () => {
      it('should return a result object always with the warnings', async () => {
        const yaml = require.resolve('./__fixtures__/quirks/duplicate-header-params.yaml');
        const o = new OASNormalize(fs.readFileSync(yaml, 'utf8'));

        await expect(
          o.validate({
            parser: {
              validate: {
                rules: {
                  openapi: {
                    'duplicate-non-request-body-parameters': 'warning',
                  },
                },
              },
            },
          }),
        ).resolves.toMatchSnapshot();
      });
    });

    describe.each([
      ['Swagger 2.0', 'Swagger', '2.0'],
      ['OpenAPI 3.0', 'OpenAPI', '3.0'],
      ['OpenAPI 3.1', 'OpenAPI', '3.1'],
      ['OpenAPI 3.2', 'OpenAPI', '3.2'],
    ])('%s support', (_, specification, version) => {
      it('should validate a URL hosting JSON as expected', async () => {
        const json = JSON.parse(
          fs.readFileSync(require.resolve(`@readme/oas-examples/${version}/json/petstore.json`), 'utf8'),
        );

        nock('http://example.com').get(`/api-${version}.json`).reply(200, structuredClone(json));
        const o = new OASNormalize(`http://example.com/api-${version}.json`);

        await expect(o.validate()).resolves.toStrictEqual({ valid: true, warnings: [], specification });
      });

      it('should validate a JSON path as expected', async () => {
        const o = new OASNormalize(require.resolve(`@readme/oas-examples/${version}/json/petstore.json`), {
          enablePaths: true,
        });

        await expect(o.validate()).resolves.toStrictEqual({ valid: true, warnings: [], specification });
      });

      it('should validate a URL hosting YAML as expected', async () => {
        const yaml = fs.readFileSync(require.resolve(`@readme/oas-examples/${version}/yaml/petstore.yaml`), 'utf8');
        nock('http://example.com').get(`/api-${version}.yaml`).reply(200, yaml);
        const o = new OASNormalize(`http://example.com/api-${version}.yaml`);

        await expect(o.validate()).resolves.toStrictEqual({ valid: true, warnings: [], specification });
      });

      it('should validate a YAML path as expected', async () => {
        const o = new OASNormalize(require.resolve(`@readme/oas-examples/${version}/yaml/petstore.yaml`), {
          enablePaths: true,
        });

        await expect(o.validate()).resolves.toStrictEqual({ valid: true, warnings: [], specification });
      });
    });

    describe('Postman support', () => {
      it('should support converting a Postman collection to OpenAPI (validating it in the process)', async () => {
        const o = new OASNormalize(require.resolve('./__fixtures__/postman/petstore.collection.json'), {
          enablePaths: true,
        });

        await expect(o.validate()).resolves.toStrictEqual({
          valid: true,
          warnings: [],
          specification: 'OpenAPI',
        });
      });
    });
  });

  describe('.version()', () => {
    it('should detect an OpenAPI definition', async () => {
      await expect(
        new OASNormalize(require.resolve('@readme/oas-examples/3.0/json/petstore.json'), {
          enablePaths: true,
        }).version(),
      ).resolves.toStrictEqual({
        specification: 'openapi',
        version: '3.0.0',
      });

      await expect(
        new OASNormalize(require.resolve('@readme/oas-examples/3.1/json/petstore.json'), {
          enablePaths: true,
        }).version(),
      ).resolves.toStrictEqual({
        specification: 'openapi',
        version: '3.1.0',
      });

      await expect(
        new OASNormalize(require.resolve('@readme/oas-examples/3.2/json/petstore.json'), {
          enablePaths: true,
        }).version(),
      ).resolves.toStrictEqual({
        specification: 'openapi',
        version: '3.2.0',
      });
    });

    it('should detect a Postman collection', async () => {
      await expect(
        new OASNormalize(require.resolve('./__fixtures__/postman/petstore.collection.json'), {
          enablePaths: true,
        }).version(),
      ).resolves.toStrictEqual({
        specification: 'postman',
        version: '2.1.0',
      });
    });

    it('should detect a Swagger definition', async () => {
      await expect(
        new OASNormalize(require.resolve('@readme/oas-examples/2.0/json/petstore.json'), {
          enablePaths: true,
        }).version(),
      ).resolves.toStrictEqual({
        specification: 'swagger',
        version: '2.0',
      });
    });
  });

  describe('filesystem `$ref` root', () => {
    const secretContents = 'SECRET_CONTENT_12345';
    const directories: string[] = [];

    function makeDir(): string {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oas-normalize-root-'));
      directories.push(dir);
      return dir;
    }

    afterEach(() => {
      for (const dir of directories) {
        fs.rmSync(dir, { recursive: true, force: true });
      }

      directories.length = 0;
    });

    it('should refuse filesystem `$ref`s from an inline definition when `pathsRoot` is omitted', async () => {
      const o = new OASNormalize(specWithRef('/etc/passwd'), { enablePaths: true });

      await expect(o.dereference()).rejects.toThrow(/filesystem references require a root directory/i);
    });

    it('should resolve a relative `$ref` from an inline definition against `pathsRoot`', async () => {
      const root = makeDir();
      const pet = { type: 'object', title: 'Pet' };
      fs.writeFileSync(path.join(root, 'pet.json'), JSON.stringify(pet));

      const dereferenced = await new OASNormalize(specWithRef('./pet.json'), {
        enablePaths: true,
        pathsRoot: root,
      }).dereference();

      expect(dereferenced).toMatchObject({
        paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
      });
    });

    it('should keep the entry file and `pathsRoot` after the working directory changes', async () => {
      const root = makeDir();
      const pet = { type: 'object', title: 'Pet' };
      fs.writeFileSync(path.join(root, 'pet.json'), JSON.stringify(pet));
      fs.writeFileSync(path.join(root, 'openapi.json'), JSON.stringify(specWithRef('./pet.json')));

      const elsewhere = makeDir();
      fs.writeFileSync(path.join(elsewhere, 'openapi.json'), JSON.stringify(specWithRef('/etc/passwd')));
      fs.writeFileSync(path.join(elsewhere, 'pet.json'), JSON.stringify({ title: secretContents }));

      const previous = process.cwd();
      try {
        process.chdir(root);
        const o = new OASNormalize('openapi.json', { enablePaths: true, pathsRoot: '.' });
        process.chdir(elsewhere);

        const dereferenced = await o.dereference();

        expect(dereferenced).toMatchObject({
          paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
        });
        expect(JSON.stringify(dereferenced)).not.toContain(secretContents);
      } finally {
        process.chdir(previous);
      }
    });

    it('should load a spec whose directory name contains a hash or a percent escape', async () => {
      const parent = makeDir();

      for (const name of ['specs#v1', '%2e%2e']) {
        const dir = path.join(parent, name);
        fs.mkdirSync(dir);
        const pet = { type: 'object', title: name };
        fs.writeFileSync(path.join(dir, 'pet.json'), JSON.stringify(pet));
        const spec = path.join(dir, 'openapi.json');
        fs.writeFileSync(spec, JSON.stringify(specWithRef('./pet.json')));

        // oxlint-disable-next-line no-await-in-loop -- each directory name is a separate case
        const dereferenced = await new OASNormalize(spec, { enablePaths: true }).dereference();

        expect(dereferenced).toMatchObject({
          paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
        });
      }
    });

    it('should read a sibling `$ref` inside the entry file directory', async () => {
      const root = makeDir();
      const pet = { type: 'object', title: 'Pet' };
      fs.writeFileSync(path.join(root, 'pet.json'), JSON.stringify(pet));
      const spec = path.join(root, 'openapi.json');
      fs.writeFileSync(spec, JSON.stringify(specWithRef('./pet.json')));

      const dereferenced = await new OASNormalize(spec, { enablePaths: true }).dereference();

      expect(dereferenced).toMatchObject({
        paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
      });
    });

    it('should refuse absolute paths, file URLs, and relatives that leave `pathsRoot`', async () => {
      const root = makeDir();
      const outside = makeDir();
      fs.writeFileSync(path.join(outside, 'secret.json'), JSON.stringify(secretContents));
      fs.writeFileSync(path.join(root, 'pet.json'), JSON.stringify({ type: 'string', title: 'Pet' }));

      const refs = [
        '/etc/passwd',
        'file:///etc/passwd',
        path.join(outside, 'secret.json'),
        `../${path.basename(outside)}/secret.json`,
      ];

      await Promise.all(
        refs.map(ref =>
          expect(new OASNormalize(specWithRef(ref), { enablePaths: true, pathsRoot: root }).bundle()).rejects.toThrow(
            /outside the allowed directory/i,
          ),
        ),
      );
    });

    it('should refuse `fileRoot` and `fileBase` passed to `validate({ parser })`', async () => {
      const root = makeDir();
      const o = new OASNormalize(specWithRef('./pet.json'), { enablePaths: true, pathsRoot: root });

      await expect(o.validate({ parser: { resolve: { fileRoot: '/' } } })).rejects.toThrow(
        /`parser.resolve.fileRoot` is not supported.*`pathsRoot`/,
      );
      // @ts-expect-error -- the types require `fileRoot` with `fileBase`; this checks the runtime guard.
      await expect(o.validate({ parser: { resolve: { fileBase: '/api.json' } } })).rejects.toThrow(
        /`parser.resolve.fileBase` is not supported/,
      );
    });

    it('should allow a `$ref` above the entry file when `pathsRoot` contains it', async () => {
      const root = makeDir();
      const nested = path.join(root, 'specs');
      fs.mkdirSync(nested);
      const shared = { type: 'string', title: 'Shared' };
      fs.writeFileSync(path.join(root, 'shared.json'), JSON.stringify(shared));
      const spec = path.join(nested, 'openapi.json');
      fs.writeFileSync(spec, JSON.stringify(specWithRef('../shared.json')));

      await expect(new OASNormalize(spec, { enablePaths: true }).dereference()).rejects.toThrow(
        /outside the allowed directory/i,
      );

      const dereferenced = await new OASNormalize(spec, { enablePaths: true, pathsRoot: root }).dereference();

      expect(dereferenced).toMatchObject({
        paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: shared } } } } } } },
      });
    });

    it('should reject an entry file outside `pathsRoot` before reading it', async () => {
      const root = makeDir();
      const outside = makeDir();
      const secret = path.join(outside, 'secret.json');
      fs.writeFileSync(secret, JSON.stringify({ openapi: '3.1.0', info: { title: secretContents, version: '1' } }));

      const o = new OASNormalize(secret, { enablePaths: true, pathsRoot: root });

      await expect(o.load()).rejects.toThrow(`File "${secret}" is outside the allowed directory.`);
      await expect(o.load()).rejects.not.toThrow(secretContents);
    });

    it('should reject a symlink entry that realpaths outside `pathsRoot`', async () => {
      const root = makeDir();
      const outside = makeDir();
      const secret = path.join(outside, 'secret.json');
      fs.writeFileSync(secret, JSON.stringify(secretContents));
      const link = path.join(root, 'openapi.json');
      fs.symlinkSync(secret, link);

      const o = new OASNormalize(link, { enablePaths: true, pathsRoot: root });

      await expect(o.load()).rejects.toThrow(/outside the allowed directory/i);
    });

    it('should read a symlink entry whose target stays inside `pathsRoot`', async () => {
      const root = makeDir();
      fs.mkdirSync(path.join(root, 'v2'));
      const target = path.join(root, 'v2', 'openapi.json');
      fs.writeFileSync(
        target,
        JSON.stringify({ openapi: '3.0.3', info: { title: 'Linked', version: '1.0.0' }, paths: {} }),
      );
      const link = path.join(root, 'openapi.json');
      fs.symlinkSync(target, link);

      const o = new OASNormalize(link, { enablePaths: true, pathsRoot: root });

      await expect(o.load()).resolves.toMatchObject({ info: { title: 'Linked' } });
    });

    it('should resolve `$ref`s next to the target of a symlinked entry', async () => {
      const root = makeDir();
      fs.mkdirSync(path.join(root, 'v2'));
      const target = path.join(root, 'v2', 'openapi.json');
      fs.writeFileSync(
        target,
        JSON.stringify({
          openapi: '3.0.3',
          info: { title: 'Linked', version: '1.0.0' },
          paths: {},
          components: { schemas: { Pet: { $ref: './pet.json' } } },
        }),
      );
      fs.writeFileSync(path.join(root, 'v2', 'pet.json'), JSON.stringify({ type: 'object', title: 'v2 pet' }));
      const link = path.join(root, 'openapi.json');
      fs.symlinkSync(target, link);

      await expect(new OASNormalize(link, { enablePaths: true, pathsRoot: root }).dereference()).resolves.toMatchObject(
        {
          components: { schemas: { Pet: { title: 'v2 pet' } } },
        },
      );

      await expect(new OASNormalize(link, { enablePaths: true }).dereference()).resolves.toMatchObject({
        components: { schemas: { Pet: { title: 'v2 pet' } } },
      });
    });

    it('should bundle a symlinked entry outside `pathsRoot` whose target is inside it', async () => {
      const root = makeDir();
      const elsewhere = makeDir();
      const target = path.join(root, 'openapi.json');
      fs.writeFileSync(
        target,
        JSON.stringify({
          openapi: '3.0.3',
          info: { title: 'Linked', version: '1.0.0' },
          paths: {},
          components: { schemas: { Pet: { $ref: './pet.json' } } },
        }),
      );
      fs.writeFileSync(path.join(root, 'pet.json'), JSON.stringify({ type: 'object', title: 'root pet' }));
      const link = path.join(elsewhere, 'openapi.json');
      fs.symlinkSync(target, link);

      const o = new OASNormalize(link, { enablePaths: true, pathsRoot: root });

      await expect(o.load()).resolves.toMatchObject({ info: { title: 'Linked' } });
      await expect(o.bundle()).resolves.toMatchObject({ info: { title: 'Linked' } });
      await expect(o.validate()).resolves.toMatchObject({ valid: true });
    });

    it('should pick up a symlinked entry that appears after a failed first call', async () => {
      const root = makeDir();
      const link = path.join(root, 'openapi.json');
      const o = new OASNormalize(link, { enablePaths: true });

      await expect(o.bundle()).rejects.toThrow(/ENOENT|no such file/i);

      fs.mkdirSync(path.join(root, 'v2'));
      const target = path.join(root, 'v2', 'openapi.json');
      fs.writeFileSync(
        target,
        JSON.stringify({
          openapi: '3.0.3',
          info: { title: 'Linked', version: '1.0.0' },
          paths: {},
          components: { schemas: { Pet: { $ref: './pet.json' } } },
        }),
      );
      fs.writeFileSync(path.join(root, 'v2', 'pet.json'), JSON.stringify({ type: 'object', title: 'v2 pet' }));
      fs.symlinkSync(target, link);

      await expect(o.dereference()).resolves.toMatchObject({
        components: { schemas: { Pet: { title: 'v2 pet' } } },
      });
    });

    it('should refuse `parser.resolve.fileRoot` and `parser.resolve.fileBase` in favor of `pathsRoot`', () => {
      expect(() => new OASNormalize({}, { enablePaths: true, parser: { resolve: { fileRoot: '/specs' } } })).toThrow(
        /`parser.resolve.fileRoot` is not supported.*`pathsRoot`/,
      );
      expect(
        // @ts-expect-error -- the types require `fileRoot` with `fileBase`; this checks the runtime guard.
        () => new OASNormalize({}, { enablePaths: true, parser: { resolve: { fileBase: '/specs/api.json' } } }),
      ).toThrow(/`parser.resolve.fileBase` is not supported/);
    });

    it('should refuse an empty `pathsRoot` instead of treating it as unset', () => {
      expect(() => new OASNormalize({}, { enablePaths: true, pathsRoot: '' })).toThrow(
        '`pathsRoot` cannot be an empty string. Use `.` for the working directory.',
      );
    });

    it('should reject from `load()`, not the constructor, when `pathsRoot` is missing or is not a directory', async () => {
      const missing = path.join(os.tmpdir(), 'oas-normalize-missing-root');

      expect(() => new OASNormalize('{}', { enablePaths: true, pathsRoot: missing })).not.toThrow();
      await expect(new OASNormalize('{}', { enablePaths: true, pathsRoot: missing }).load()).rejects.toThrow(
        /not accessible/i,
      );

      const file = path.join(makeDir(), 'not-a-directory');
      fs.writeFileSync(file, 'x');

      await expect(new OASNormalize('{}', { enablePaths: true, pathsRoot: file }).load()).rejects.toThrow(
        /not a directory/i,
      );
    });

    it('should ignore a missing `pathsRoot` when `enablePaths` is off', async () => {
      const o = new OASNormalize('{}', { pathsRoot: path.join(os.tmpdir(), 'oas-normalize-missing-root') });

      await expect(o.load()).resolves.toStrictEqual({});
    });
  });
});
