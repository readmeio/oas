import type { Options } from './lib/types.js';
import type {
  APIDocument,
  OpenAPIDocument,
  ParserOptions,
  SwaggerDocument,
  ValidationResult,
} from '@readme/openapi-parser';

import fs from 'node:fs';
import path from 'node:path';

import { parse, bundle, compileErrors, dereference, validate, ResolverError } from '@readme/openapi-parser';
import postmanToOpenAPI from '@readme/postman-to-openapi';
import converter from 'swagger2openapi';

import { ValidationError } from './lib/errors.js';
import { assertPathsRoot, readEntryInsideRoot } from './lib/file-root.js';
import {
  getAPIDefinitionType,
  getType,
  isOpenAPI,
  isPostman,
  isSwagger,
  prepareURL,
  stringToJSON,
} from './lib/utils.js';

export default class OASNormalize {
  cache: {
    bundle?: APIDocument | false;
    convert?: APIDocument | false;
    deref?: APIDocument | false;
    load?: Record<string, unknown> | false;
  };

  file: any;

  opts: Options;

  /**
   * Absolute path of a filesystem entry file, captured at construction so a later `chdir` does not
   * move relative `$ref` resolution.
   */
  private entryPath?: string;

  /**
   * `entryPath` with symlinks resolved, looked up on first use. Relative `$ref`s and the default
   * root follow the entry file's target, the same way the parser treats a symlinked source.
   */
  private entryRealPath?: Promise<string>;

  /**
   * Absolute path of `pathsRoot`, captured at construction so a later `chdir` does not move it.
   * It is checked on the first `load()`, not here, so construction never touches the filesystem.
   */
  private pathsRootPath?: string;

  type: ReturnType<typeof getType>;

  constructor(file: any, opts?: Options) {
    this.file = file;
    this.opts = {
      colorizeErrors: false,
      enablePaths: false,
      parser: {},
      ...opts,
    };

    if (!this.opts.parser) this.opts.parser = {};
    if (!this.opts.parser.resolve) this.opts.parser.resolve = {};
    OASNormalize.assertNoParserFileRoot(this.opts.parser);
    this.opts.parser.resolve = {
      ...this.opts.parser.resolve,
      file: Boolean(this.opts.enablePaths),
    };

    this.type = getType(this.file);

    if (this.opts.pathsRoot) {
      this.pathsRootPath = path.resolve(this.opts.pathsRoot);
    }

    if (this.type === 'path' && typeof this.file === 'string') {
      this.entryPath = path.resolve(this.file);
    }

    this.cache = {
      load: false,
      bundle: false,
      deref: false,
    };
  }

  /**
   * Load and return the API definition that `oas-normalize` was initialized with.
   *
   */
  async load(): Promise<Record<string, unknown>> {
    if (this.cache.load) return this.cache.load;

    // A missing `pathsRoot` is reported here rather than from the constructor, and only when it
    // could be used.
    if (this.opts.enablePaths && this.pathsRootPath) {
      assertPathsRoot(this.pathsRootPath);
    }

    const resolve = (obj: Parameters<typeof stringToJSON>[0]) => {
      const ret = stringToJSON(obj);
      if (!ret) {
        throw new Error(`Unable to retrieve API definition, it does not appear to be valid JSON.`);
      }

      this.cache.load = ret;
      return ret;
    };

    switch (this.type) {
      case 'json':
      case 'string-json':
      case 'string-yaml':
        return resolve(this.file);

      case 'buffer':
        return resolve(this.file.toString());

      case 'url': {
        const { url, options } = prepareURL(this.file);
        const parserOptions = this.opts.parser || {};

        const headers = new Headers(parserOptions.resolve?.http?.headers ?? undefined);
        if (options.headers) {
          new Headers(options.headers).forEach((value, key) => {
            headers.set(key, value);
          });
        }

        const resp = await parse(url, {
          ...parserOptions,
          resolve: {
            ...parserOptions.resolve,
            file: false,
            http: {
              ...(typeof parserOptions.resolve?.http === 'object' ? parserOptions.resolve.http : undefined),
              headers,
            },
          },
        }).catch(err => {
          if (err instanceof ResolverError && err?.message?.match(/unsafe URL blocked/i)) {
            // The error message coming out of `@apidevtools/json-schema-ref-parser` when a URL is
            // blocked isn't very friendly and gives away too much about the library internals;
            // it's best if we sanitize it down to the bare minimum needed to inform them that
            // their URL isn't accessible.
            throw new ResolverError(new Error(`"${err.source}" is unable to be downloaded`), err.source);
          }

          throw err;
        });

        // Force casting this to a generic record because we don't yet know if we have a real API
        // definition or not
        return resolve(resp as Record<string, unknown>);
      }

      case 'path': {
        // Load a local file. `entryPath` was resolved in the constructor, so a later `chdir`
        // cannot point this read at a different file than the jail was built for.
        if (!this.opts.enablePaths) {
          throw new Error('Use `opts.enablePaths` to enable accessing local files.');
        }

        const entry = this.entryPath;
        if (!entry) {
          throw new Error('Could not load this file.');
        }

        const contents = this.pathsRootPath
          ? await readEntryInsideRoot(entry, this.pathsRootPath)
          : fs.readFileSync(entry).toString();
        if (!contents.trim()) {
          throw new Error('No file contents found.');
        }
        return resolve(contents);
      }

      default:
        throw new Error('Could not load this file.');
    }
  }

  /**
   * `oas-normalize` sets the parser's `resolve.fileRoot` and `resolve.fileBase` itself, from
   * `pathsRoot` and the entry file. Refuse them here instead of dropping them without a word.
   */
  private static assertNoParserFileRoot(parser: ParserOptions): void {
    for (const key of ['fileRoot', 'fileBase'] as const) {
      if (parser.resolve?.[key] !== undefined) {
        throw new Error(
          `\`parser.resolve.${key}\` is not supported by oas-normalize. Use the \`pathsRoot\` option to choose the directory filesystem $refs resolve inside.`,
        );
      }
    }
  }

  /**
   * Real path of the entry file, or `entryPath` itself when it cannot be resolved (the read then
   * reports the problem).
   */
  private async realEntryPath(): Promise<string | undefined> {
    const entry = this.entryPath;
    if (!entry) {
      return;
    }

    // Only a successful lookup is kept: an entry file that is missing now may exist (or become a
    // symlink) by the next call.
    this.entryRealPath ??= fs.promises.realpath(entry).catch(() => {
      this.entryRealPath = undefined;
      return entry;
    });
    return this.entryRealPath;
  }

  private static async convertPostmanToOpenAPI(schema: Record<string, unknown>) {
    return postmanToOpenAPI(JSON.stringify(schema), undefined, {
      outputFormat: 'json',
      replaceVars: true,
    }).then(JSON.parse);
  }

  /**
   * Build parser options for bundle/dereference/validate.
   *
   */
  private async getParserOptions(overrides?: ParserOptions): Promise<ParserOptions> {
    const entry = this.opts.enablePaths ? await this.realEntryPath() : undefined;
    const base = this.opts.parser || {};
    const resolve: NonNullable<ParserOptions['resolve']> = {
      ...base.resolve,
      ...overrides?.resolve,
      file: false,
    };

    if (this.opts.enablePaths) {
      const fileRoot = this.pathsRootPath ?? (entry ? path.dirname(entry) : undefined);
      resolve.file = true;

      if (fileRoot) {
        resolve.fileRoot = fileRoot;
      } else {
        delete resolve.fileRoot;
      }

      if (entry) {
        resolve.fileBase = entry;
      } else {
        delete resolve.fileBase;
      }
    } else {
      delete resolve.fileRoot;
      delete resolve.fileBase;
    }

    return {
      ...base,
      ...overrides,
      resolve,
    };
  }

  /**
   * Bundle up the given API definition, resolving any external `$ref` pointers in the process.
   *
   */
  async bundle(): Promise<APIDocument> {
    if (this.cache.bundle) return this.cache.bundle;
    const parserOptions = await this.getParserOptions();

    return this.load()
      .then(schema => {
        // Though Postman collections don't support `$ref` pointers for us to bundle we'll still
        // upconvert it to an OpenAPI definition file so our returned dataset is always one of
        // those for a Postman dataset.
        if (isPostman(schema)) {
          return OASNormalize.convertPostmanToOpenAPI(schema);
        }

        return schema;
      })
      .then(schema => bundle(schema, parserOptions))
      .then(bundled => {
        this.cache.bundle = bundled;
        return bundled;
      });
  }

  /**
   * Dereference the given API definition.
   *
   */
  async dereference(): Promise<APIDocument> {
    if (this.cache.deref) return this.cache.deref;
    const parserOptions = await this.getParserOptions();

    return this.load()
      .then(schema => {
        // Though Postman collections don't support `$ref` pointers for us to dereference we'll
        // still upconvert it to an OpenAPI definition file so our returned dataset is always one
        // of those for a Postman dataset.
        if (isPostman(schema)) {
          return OASNormalize.convertPostmanToOpenAPI(schema);
        }

        return schema;
      })
      .then(schema => dereference(schema, parserOptions))
      .then(dereferenced => {
        this.cache.deref = dereferenced;
        return dereferenced;
      });
  }

  /**
   * Dereference the given API definition.
   *
   * This method is deprecated in favor of `dereference`. It will be removed in a future release.
   *
   * @deprecated
   */
  async deref(): Promise<APIDocument> {
    return this.dereference();
  }

  /**
   * Convert a given API definition to OpenAPI if it is not already.
   *
   */
  async convert(): Promise<APIDocument> {
    if (this.cache.convert) return this.cache.convert;

    return this.load()
      .then(async schema => {
        // If we have a Postman collection we need to convert it to OpenAPI.
        return isPostman(schema) ? OASNormalize.convertPostmanToOpenAPI(schema) : schema;
      })
      .then(async schema => {
        if (!isSwagger(schema) && !isOpenAPI(schema)) {
          throw new Error('The supplied API definition is unsupported.');
        } else if (isOpenAPI(schema)) {
          return schema;
        }

        const baseVersion = parseInt(schema.swagger, 10);
        if (baseVersion === 1) {
          throw new Error('Swagger v1.2 is unsupported.');
        }

        return converter.convertObj(schema, { anchors: true }).then(options => {
          // `swagger2openapi` is still typed against `openapi-types`.
          return options.openapi as APIDocument;
        });
      });
  }

  /**
   * Validate a given API definition.
   *
   * If supplied a Postman collection it will be converted to OpenAPI first and then run through
   * standard OpenAPI validation.
   *
   */
  async validate(
    opts: {
      /**
       * Options to supply to our OpenAPI parser. See `@readme/openapi-parser` for documentation.
       * This option is deprecated in favor of the `parser` option on the constructor. It will be
       * removed in a future release.
       *
       * @see {@link https://npm.im/@readme/openapi-parser}
       * @deprecated
       */
      parser?: ParserOptions;

      /**
       * Determines if `.validate()` should throw a `ValidationError` if the API definition is
       * invalid.
       *
       * By default this will always happen however if you want to always instead receive a
       * `ValidationResult` object back, which will still allow you to determine if the supplied
       * API definition is valid or not, you can set this to `false`.
       */
      shouldThrowIfInvalid?: boolean;
    } = {},
  ): Promise<ValidationResult> {
    const shouldThrowIfInvalid = opts.shouldThrowIfInvalid ?? true;
    const parserOptions = await this.getParserOptions(opts.parser);
    if (!parserOptions.validate) parserOptions.validate = {};
    if (!parserOptions.validate.errors) parserOptions.validate.errors = {};

    parserOptions.validate.errors.colorize = this.opts.colorizeErrors;

    return this.load()
      .then(async schema => {
        // Because we don't have something akin to `openapi-parser` for Postman collections we just
        // always convert them to OpenAPI.
        return isPostman(schema) ? OASNormalize.convertPostmanToOpenAPI(schema) : schema;
      })
      .then(async schema => {
        if (!isSwagger(schema) && !isOpenAPI(schema)) {
          if (shouldThrowIfInvalid) {
            throw new ValidationError('The supplied API definition is unsupported.');
          }

          return {
            valid: false,
            errors: [{ message: 'The supplied API definition is unsupported.' }],
            warnings: [],
            additionalErrors: 0,
            specification: null,
          };
        } else if (isSwagger(schema)) {
          const baseVersion = parseInt(schema.swagger, 10);
          if (baseVersion === 1) {
            if (shouldThrowIfInvalid) {
              throw new ValidationError('Swagger v1.2 is unsupported.');
            }

            return {
              valid: false,
              errors: [{ message: 'Swagger v1.2 is unsupported.' }],
              warnings: [],
              additionalErrors: 0,
              specification: 'Swagger',
            };
          }
        }

        /**
         * `OpenAPIParser.validate()` dereferences schemas at the same time as validation, mutating
         * the supplied parameter in the process, and does not give us an option to disable this.
         * As we already have a dereferencing method on this library, and this method just needs to
         * tell us if the API definition is valid or not, we need to clone the schema before
         * supplying it to `openapi-parser`.
         */
        const clonedSchema = structuredClone(schema);

        const result = await validate(clonedSchema, parserOptions);
        if (!result.valid && shouldThrowIfInvalid) {
          throw new ValidationError(compileErrors(result), {
            errors: result.errors,
            warnings: result.warnings,
          });
        }

        // The API definition, whatever its format or specification, is valid.
        return result;
      });
  }

  /**
   * Retrieve OpenAPI, Swagger, or Postman version information about the supplied API definition.
   *
   */
  async version(): Promise<{
    specification: 'openapi' | 'postman' | 'swagger';
    version: string | 'unknown';
  }> {
    return this.load().then(schema => {
      switch (getAPIDefinitionType(schema)) {
        case 'openapi':
          return {
            specification: 'openapi',
            version: (schema as unknown as OpenAPIDocument).openapi,
          };

        case 'postman': {
          let version = 'unknown';
          if ((schema?.info as Record<string, string>)?.schema) {
            // Though `info.schema` is required by the Postman spec there's no strictness to its
            // contents so we'll do our best to extract a version out of this schema URL that they
            // seem to usually match. If not we'll fallback to treating it as an `unknown` version.
            // oxlint-disable-next-line no-unsafe-optional-chaining -- We've already narrowed `.schema` down to be present.
            const match = (schema?.info as Record<string, string>).schema.match(
              /http(s?):\/\/schema.getpostman.com\/json\/collection\/v([0-9.]+)\//,
            );

            if (match) {
              version = match[2];
            }
          }

          return {
            specification: 'postman',
            version,
          };
        }

        case 'swagger':
          return {
            specification: 'swagger',
            version: (schema as unknown as SwaggerDocument).swagger,
          };

        default:
          throw new Error('Unknown file detected.');
      }
    });
  }
}
