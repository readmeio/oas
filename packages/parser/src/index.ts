import type { APIDocument, ErrorDetails, ParserOptions, ValidationResult, WarningDetails } from './types.js';

import { $RefParser, dereferenceInternal, MissingPointerError } from '@apidevtools/json-schema-ref-parser';

import { isOpenAPI, isSwagger } from './lib/assertions.js';
import {
  absoluteFileOptions,
  assertSourceInsideRoot,
  hasNodeBuiltins,
  realSourcePath,
  resolveCallerBasePath,
} from './lib/file-root.js';
import { stripOrphanedIds } from './repair.js';
import { convertOptionsForParser, normalizeArguments, repairSchema } from './util.js';
import { validateSchema } from './validators/schema.js';
import { validateSpec, validateSpecPreSchema } from './validators/spec.js';

export { MissingPointerError };
export { ResolverError } from '@apidevtools/json-schema-ref-parser';
export type { ErrorDetails, ParserOptions, ValidationResult, WarningDetails };
export type { APIDocument, OpenAPIDocument, SwaggerDocument } from './types.js';

/**
 * Whether the API source is a local file. A browser has no filesystem, so every string source is a
 * URL there.
 */
function isFilesystemPathSource(api: unknown): api is string {
  return typeof api === 'string' && !/^https?:\/\//i.test(api) && hasNodeBuiltins();
}

/**
 * Options and base path shared by `parse`, `bundle`, `dereference`, and `validate`.
 *
 * A filesystem-path source keeps that path as its base, so sibling `$ref`s stay next to the file.
 * An inline schema uses `fileBase` or `fileRoot` instead of the process working directory.
 */
async function argumentsForParser<S extends APIDocument>(
  api: S | string,
  callerOptions?: ParserOptions,
): Promise<{
  path: string;
  schema: S | undefined;
  parserOptions: ReturnType<typeof convertOptionsForParser>;
}> {
  // `fileRoot` and `fileBase` are made absolute once, before anything awaits, so the jail and the
  // base URL cannot be resolved against different working directories.
  const options = absoluteFileOptions(callerOptions);

  // A source that is itself a symlink is read from its target, and its directory is the default
  // root. The caller chose that path, so the link is not treated like a `$ref` symlink.
  const sourcePath = isFilesystemPathSource(api) ? await realSourcePath(api) : undefined;
  if (sourcePath !== undefined) {
    await assertSourceInsideRoot(api as string, sourcePath, options);
  }

  const args = normalizeArguments<S>(sourcePath ?? api);
  const parserOptions = convertOptionsForParser(options, {
    allowFileResolution: sourcePath !== undefined,
    sourcePath,
  });
  const path = await resolveCallerBasePath(api, args.path, options);

  return { path, schema: args.schema, parserOptions };
}

/**
 * Load the API definition (from an object, file path, or URL) and drop orphaned `$id` keywords
 * before `$ref` resolution. Path and URL sources must be parsed first — stripping only inline
 * objects leaves those sources throwing a spurious "Missing $ref pointer" when an orphaned `$id`
 * re-scopes a document-root `#/…` pointer.
 *
 * A filesystem source is replaced with its absolute real path, so relative file `$ref`s resolve
 * next to the file it points to. A URL source is kept as given, so relative HTTP `$ref`s still
 * resolve against it.
 */
async function parseAndStripOrphanedIds<S extends APIDocument>(
  api: S | string,
  options?: ParserOptions,
): Promise<{
  path: string;
  schema: S;
  parserOptions: ReturnType<typeof convertOptionsForParser>;
}> {
  const prepared = await argumentsForParser(api, options);

  if (prepared.schema) {
    stripOrphanedIds(prepared.schema);
    return { path: prepared.path, schema: prepared.schema, parserOptions: prepared.parserOptions };
  }

  const parser = new $RefParser<S>();
  const schema = await parser.parse(prepared.path, prepared.schema, prepared.parserOptions);
  stripOrphanedIds(schema);

  return { path: prepared.path, schema, parserOptions: prepared.parserOptions };
}

/**
 * Parses the given API definition, in JSON or YAML format, and returns it as a JSON object. This
 * method **does not** resolve `$ref` pointers or dereference anything. It simply parses _one_ file
 * and returns it.
 *
 * @param api - A file path or URL to a JSON Schema object, or the JSON Schema object itself.
 * @param options
 */
export async function parse<S extends APIDocument = APIDocument>(api: S | string, options?: ParserOptions): Promise<S> {
  const prepared = await argumentsForParser(api, options);

  const parser = new $RefParser<S>();
  const schema = await parser.parse(prepared.path, prepared.schema, prepared.parserOptions);

  // If necessary, repair the schema of any anomalies and quirks.
  repairSchema(schema, typeof api === 'string' ? api : prepared.path);

  return schema;
}

/**
 * Bundles all referenced files and URLs into a single API definition that only has _internal_
 * `$ref` pointers. This lets you split up your definition however you want while you're building
 * it, but later combine all those files together when it's time to package or distribute the API
 * definition to other people. The resulting definition size will be small, since it will still
 * contain _internal_ JSON references rather than being fully-dereferenced.
 *
 * @param api - A file path or URL to a JSON Schema object, or the JSON Schema object itself.
 * @param options
 */
export async function bundle<S extends APIDocument = APIDocument>(
  api: S | string,
  options?: ParserOptions,
): Promise<S> {
  const { path, schema: preparedSchema, parserOptions } = await parseAndStripOrphanedIds(api, options);

  const parser = new $RefParser<S>();
  await parser.bundle(path, preparedSchema, parserOptions);

  // Our API definitions are always objects, never bare JSON Schema booleans.
  const schema = parser.schema as S;

  // If necessary, repair the schema of any anomalies and quirks.
  repairSchema(schema, path);

  return schema;
}

/**
 * Dereferences all `$ref` pointers in the supplied API definition, replacing each reference with
 * its resolved value. This results in an API definition that does not contain _any_ `$ref`
 * pointers. Instead, it's a normal JSON object tree that can easily be crawled and used just like
 * any other object. This is great for programmatic usage, especially when using tools that don't
 * understand JSON references.
 *
 * @param api - A file path or URL to a JSON Schema object, or the JSON Schema object itself.
 * @param options
 */
export async function dereference<S extends APIDocument = APIDocument>(
  api: S | string,
  options?: ParserOptions,
): Promise<S> {
  const { path, schema: preparedSchema, parserOptions } = await parseAndStripOrphanedIds(api, options);

  const parser = new $RefParser<S>();
  await parser.dereference(path, preparedSchema, parserOptions);

  // Our API definitions are always objects, never bare JSON Schema booleans.
  const schema = parser.schema as S;

  // If necessary, repair the schema of any anomalies and quirks.
  repairSchema(schema, path);

  return schema;
}

/**
 * Validates the API definition against the Swagger 2.0, OpenAPI 3.0, OpenAPI 3.1, or OpenAPI 3.2
 * specifications.
 *
 * In addition to validating the API definition against their respective specification schemas it
 * will also be validated against specific areas that aren't covered by the Swagger or OpenAPI
 * schemas, such as duplicate parameters, invalid component schema names, or duplicate
 * `operationId` values.
 *
 * If validation fails an error will be thrown with information about what, and where, the error
 * lies within the API definition.
 *
 * Internally this method invokes [`dereference()`](#dereference) so the returned object, whether
 * its a Swagger or OpenAPI definition, will be fully dereferenced.
 *
 * @see {@link https://github.com/OAI/OpenAPI-Specification/tree/main/schemas/v2.0}
 * @see {@link https://github.com/OAI/OpenAPI-Specification/tree/main/schemas/v3.0}
 * @see {@link https://github.com/OAI/OpenAPI-Specification/tree/main/schemas/v3.1}
 * @see {@link https://github.com/OAI/OpenAPI-Specification/tree/main/schemas/v3.2}
 * @param api - A file path or URL to a JSON Schema object, or the JSON Schema object itself.
 * @param options
 */
export async function validate<S extends APIDocument, Options extends ParserOptions>(
  api: S | string,
  options?: Options,
): Promise<ValidationResult> {
  const { path, schema: preparedSchema, parserOptions } = await parseAndStripOrphanedIds(api, options);

  let result: ValidationResult;

  // ZSchema doesn't support circular objects, so don't dereference circular $refs yet
  // (see https://github.com/zaggino/z-schema/issues/137)
  const circular$RefOption = parserOptions.dereference?.circular;
  if (parserOptions.dereference) {
    parserOptions.dereference.circular = 'ignore';
  } else {
    parserOptions.dereference = {
      circular: 'ignore',
    };
  }

  const parser = new $RefParser<S>();
  try {
    await parser.dereference(path, preparedSchema, parserOptions);
  } catch (err) {
    // `json-schema-ref-parser` will throw exceptions on things like `$ref` pointers that can't
    // be resolved so we need to capture and reformat those into our expected `ValidationResult`
    // format.
    if (err instanceof MissingPointerError) {
      return {
        valid: false,
        errors: [{ message: err.message }],
        warnings: [],
        additionalErrors: 0,
        specification: null,
      };
    }

    throw err;
  }

  if (!isSwagger(parser.schema) && !isOpenAPI(parser.schema)) {
    return {
      valid: false,
      errors: [{ message: 'Supplied schema is not a valid API definition.' }],
      warnings: [],
      additionalErrors: 0,
      specification: null,
    };
  }

  // Restore the original options, now that we're done dereferencing
  parserOptions.dereference.circular = circular$RefOption;

  const openapiRules = options?.validate?.rules?.openapi;
  const swaggerRules = options?.validate?.rules?.swagger;
  const rules = {
    openapi: {
      'array-without-items': openapiRules?.['array-without-items'] || 'error',
      'duplicate-non-request-body-parameters': openapiRules?.['duplicate-non-request-body-parameters'] || 'error',
      'duplicate-operation-id': openapiRules?.['duplicate-operation-id'] || 'error',
      'invalid-security-scheme-properties': openapiRules?.['invalid-security-scheme-properties'] || 'error',
      'non-optional-path-parameters': openapiRules?.['non-optional-path-parameters'] || 'error',
      'path-parameters-not-in-parameters': openapiRules?.['path-parameters-not-in-parameters'] || 'error',
      'path-parameters-not-in-path': openapiRules?.['path-parameters-not-in-path'] || 'error',
    },
    swagger: {
      'array-without-items': swaggerRules?.['array-without-items'] || 'error',
      'duplicate-non-request-body-parameters': swaggerRules?.['duplicate-non-request-body-parameters'] || 'error',
      'duplicate-operation-id': swaggerRules?.['duplicate-operation-id'] || 'error',
      'invalid-security-scheme-properties': swaggerRules?.['invalid-security-scheme-properties'] || 'error',
      'non-optional-path-parameters': swaggerRules?.['non-optional-path-parameters'] || 'error',
      'path-parameters-not-in-parameters': swaggerRules?.['path-parameters-not-in-parameters'] || 'error',
      'path-parameters-not-in-path': swaggerRules?.['path-parameters-not-in-path'] || 'error',
      'unknown-required-schema-property': swaggerRules?.['unknown-required-schema-property'] || 'error',
    },
  };

  // Run pre-schema spec validation (i.e. things that AJV does poorly), like security scheme
  // structural checks. If these fail, surface their errors directly instead of letting AJV
  // produce confusing `oneOf` noise.
  const { result: preSchemaResult, flaggedInstancePaths } = validateSpecPreSchema(parser.schema, rules);
  if (!preSchemaResult.valid) {
    return preSchemaResult;
  }

  // Validate the API against the OpenAPI or Swagger JSON schema definition. We pass the
  // pre-schema-flagged instance paths so that AJV errors against those paths are filtered out
  // (their issues have already been reported by the pre-schema validator).
  // NOTE: This is safe to do, because we haven't dereferenced circular $refs yet
  result = validateSchema(parser.schema, options, flaggedInstancePaths);
  if (!result.valid) {
    if (preSchemaResult.warnings.length) {
      result.warnings = [...preSchemaResult.warnings, ...result.warnings];
    }
    return result;
  }

  if (parser.$refs?.circular) {
    if (circular$RefOption === true) {
      // The API has circular reference so we need to do a second pass to fully dereference it.
      dereferenceInternal<S>(parser, parserOptions);
    } else if (circular$RefOption === false) {
      // The API has circular references but we're configured to not permit that.
      throw new ReferenceError(
        'The API contains circular references but the validator is configured to not permit them.',
      );
    }
  }

  // Validate the API against the OpenAPI or Swagger specification.
  result = validateSpec(parser.schema, rules);

  if (preSchemaResult.warnings.length) {
    result.warnings = [...preSchemaResult.warnings, ...result.warnings];
  }

  return result;
}

/**
 * A utility to transform the `ValidationResult` from a `validate()` call into a human-readable
 * string.
 *
 */
export function compileErrors(result: ValidationResult): string {
  const specName = result.specification || 'API definition';
  const status = !result.valid ? 'failed' : 'succeeded, but with warnings';

  const message: string[] = [`${specName} schema validation ${status}.`];

  if (result.valid === false) {
    if (result.errors.length) {
      message.push(...result.errors.map(err => err.message));
    }
  }

  if (result.warnings.length) {
    if (result.valid === false && result.errors.length) {
      message.push('We have also found some additional warnings:');
    }

    message.push(...result.warnings.map(warn => warn.message));
  }

  if (result.valid === false && result.additionalErrors > 0) {
    message.push(
      `Plus an additional ${result.additionalErrors} errors. Please resolve the above and re-run validation to see more.`,
    );
  }

  return message.join('\n\n');
}
