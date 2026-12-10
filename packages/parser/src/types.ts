import type { Document as SwaggerDocument } from '@scalar/openapi-types/2.0';
import type { Document as OpenAPI30Document } from '@scalar/openapi-types/3.0';
import type { Document as OpenAPI31Document } from '@scalar/openapi-types/3.1';
import type { Document as OpenAPI32Document } from '@scalar/openapi-types/3.2';
import type { JSONSchema4Object, JSONSchema6Object, JSONSchema7Object } from 'json-schema';

export type { SwaggerDocument, OpenAPI30Document, OpenAPI31Document, OpenAPI32Document };

export type OpenAPIDocument = OpenAPI30Document | OpenAPI31Document | OpenAPI32Document;

export type APIDocument = SwaggerDocument | OpenAPIDocument;

type JSONSchemaObject = JSONSchema4Object | JSONSchema6Object | JSONSchema7Object;

export interface ErrorDetails {
  message: string;
}

export interface WarningDetails {
  message: string;
}

export type ValidationResult =
  | {
      valid: false;
      errors: ErrorDetails[];
      warnings: WarningDetails[];
      additionalErrors: number;
      specification: 'OpenAPI' | 'Swagger' | null;
    }
  | {
      valid: true;
      warnings: WarningDetails[];
      specification: 'OpenAPI' | 'Swagger' | null;
    };

export interface ParserRulesOpenAPI extends Record<string, 'error' | 'warning'> {
  /**
   * Schemas that are defined as `type: array` must also have an `items` schema. The default
   * is `error`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#json-schema-keywords}
   */
  'array-without-items': 'error' | 'warning';

  /**
   * Parameters must be unique. The default is `error`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#operation-parameters}
   */
  'duplicate-non-request-body-parameters': 'error' | 'warning';

  /**
   * The `operationId` definition in a path object must be unique. The default is `error`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#operation-id}
   */
  'duplicate-operation-id': 'error' | 'warning';

  /**
   * Security schemes must only contain properties valid for their declared `type`. Catches
   * common mistakes like an `http` scheme having a `name` (which belongs to `apiKey`) before
   * AJV has a chance to surface confusing `oneOf` noise. The default is `error`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#security-scheme-object}
   */
  'invalid-security-scheme-properties': 'error' | 'warning';

  /**
   * Parameters that are defined within the path URI must be specified as being `required`. The
   * default is `error`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#operation-parameters}
   */
  'non-optional-path-parameters': 'error' | 'warning';

  /**
   * Path parameters defined in a path URI path template must also be specified as part of that
   * paths `parameters`. The default is `error`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-templating}
   */
  'path-parameters-not-in-parameters': 'error' | 'warning';

  /**
   * Path parameters defined in `parameters` must also be specified in the path URI with
   * path templating. The default is `error`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#parameter-name}
   */
  'path-parameters-not-in-path': 'error' | 'warning';
}

export interface ParserRulesSwagger extends Record<string, 'error' | 'warning'> {
  /**
   * Schemas that are defined as `type: array` must also have an `items` schema. The default
   * is `error`.
   *
   * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/main/versions/2.0.md#schema-object}
   */
  'array-without-items': 'error' | 'warning';

  /**
   * Parameters must be unique. The default is `error`.
   *
   * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/main/versions/2.0.md#user-content-operationparameters}
   */
  'duplicate-non-request-body-parameters': 'error' | 'warning';

  /**
   * The `operationId` definition in a path object must be unique. The default is `error`.
   *
   * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/main/versions/2.0.md#user-content-operationid}
   */
  'duplicate-operation-id': 'error' | 'warning';

  /**
   * Security definitions must only contain properties valid for their declared `type`. Catches
   * common mistakes like an `apiKey` definition with `in: cookie` (which is OAS 3.0+ only)
   * before AJV has a chance to surface confusing `oneOf` noise. The default is `error`.
   *
   * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/main/versions/2.0.md#security-scheme-object}
   */
  'invalid-security-scheme-properties': 'error' | 'warning';

  /**
   * Parameters that are defined within the path URI must be specified as being `required`. The
   * default is `error`.
   *
   * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/main/versions/2.0.md#user-content-parameterrequired}
   */
  'non-optional-path-parameters': 'error' | 'warning';

  /**
   * Path parameters defined in a path URI path template must also be specified as part of that
   * paths `parameters`. The default is `error`.
   *
   * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/main/versions/2.0.md#parameter-object}
   */
  'path-parameters-not-in-parameters': 'error' | 'warning';

  /**
   * Path parameters defined in `parameters` must also be specified in the path URI with
   * path templating. The default is `error`.
   *
   * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/main/versions/2.0.md#parameter-object}
   */
  'path-parameters-not-in-path': 'error' | 'warning';

  /**
   * Schema properties that are listed as being required but don't exist within the schema. The
   * default is `error`.
   *
   * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/main/versions/2.0.md#schema-object}
   */
  'unknown-required-schema-property': 'error' | 'warning';
}

/**
 * Filesystem `$ref` root options. `fileBase` can only be set together with `fileRoot`.
 */
type FileRootOptions =
  | {
      /**
       * Directory that every filesystem `$ref` must resolve inside. Absolute paths, `file://` URLs,
       * `..` segments, and symlinks are allowed only when the real path stays in this directory.
       *
       * When the API source is a filesystem path and this is omitted, the source file's directory
       * is used. An inline schema has no default: filesystem `$ref`s are rejected until this is set.
       *
       * Relative `$ref`s on an inline schema resolve against this directory, or against `fileBase`
       * when that is set.
       */
      fileRoot?: string;

      /**
       * File used as the base URL for relative `$ref`s when the schema is an inline object.
       * Requires `fileRoot`.
       */
      fileBase?: never;
    }
  | {
      /**
       * Directory that every filesystem `$ref` must resolve inside. Required when `fileBase` is set.
       */
      fileRoot: string;

      /**
       * File used as the base URL for relative `$ref`s when the schema is an inline object.
       * Ignored when the source is already a filesystem path or URL. Must stay inside `fileRoot`.
       */
      fileBase: string;
    };

export interface ParserOptions {
  dereference?: {
    /**
     * Determines whether circular `$ref` pointers are handled.
     *
     * If set to `false`, then a `ReferenceError` will be thrown if the schema contains any
     * circular references. If set to `ignore` then circular references will be ignored and their
     * `$ref` pointers will be left alone; if you use this in conjunction with `onCircular` you
     * will be able to see which paths in the schema contain circular references.
     *
     */
    circular?: boolean | 'ignore';

    /**
     * Callback invoked during circular reference detection.
     *
     * @param path - The path that is circular (ie. the `$ref` string)
     */
    onCircular?(path: string): void;

    /**
     * Callback invoked during dereferencing.
     *
     * @param path - The path being dereferenced (ie. the `$ref` string).
     * @param value - The JSON Schema that the `$ref` resolved to.
     * @param parent - The parent of the dereferenced object.
     * @param parentPropName - The prop name of the parent object whose value was dereferenced.
     */
    onDereference?(path: string, value: JSONSchemaObject, parent?: JSONSchemaObject, parentPropName?: string): void;
  };

  resolve?: FileRootOptions & {
    /**
     * Determines whether external $ref pointers will be resolved. If this option is disabled, then
     * external `$ref` pointers will simply be ignored.
     */
    external?: boolean;

    /**
     * Determines if local files (including `file://` URLs) are allowed to be resolved. Defaults to
     * `false` for security reasons.
     *
     * Set to `true` to resolve filesystem `$ref`s inside `fileRoot`. When the API source itself is
     * a filesystem path, file resolution is enabled automatically unless this option is explicitly
     * set to `false`, and the jail defaults to that file's directory.
     */
    file?: boolean;

    http?: {
      /**
       * Any headers that should should be sent when downloading files. For example, some servers
       * may require you to set the `Accept` or `Referrer` header.
       */
      headers?: RequestInit['headers'] | null;

      /**
       * The maximum number of HTTP redirects to follow per file. The default is 5. To disable
       * automatic following of redirects, set this to zero.
       */
      redirects?: number;

      /**
       * The amount of time (in milliseconds) to wait for a response from a server when downloading
       * an API definition. The default is 5 seconds.
       */
      timeout?: number;
    };
  };

  /**
   * The maximum amount of time (in milliseconds) that JSON Schema $Ref Parser will spend dereferencing a single schema.
   * It will throw a timeout error if the operation takes longer than this.
   */
  timeoutMs?: number;

  validate?: {
    errors?: {
      /**
       * Configures if you want validation errors that are thrown to be colorized. The default is
       * `false`.
       */
      colorize?: boolean;

      /**
       * Configures if validation errors include a code frame of the offending part of the API
       * definition. The default is `true`.
       *
       * Code frames are always disabled for large API definitions (5,000,000 characters or more
       * when stringified) because rendering them needs many times the size of the definition in
       * memory.
       */
      codeFrames?: boolean;
    };

    rules?: {
      openapi?: Partial<ParserRulesOpenAPI>;
      swagger?: Partial<ParserRulesSwagger>;
    };
  };
}
