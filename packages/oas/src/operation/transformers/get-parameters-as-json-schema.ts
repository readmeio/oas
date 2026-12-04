import type { toJSONSchemaOptions } from '../../lib/openapi-to-json-schema.js';
import type { ExampleObject, OpenAPIDocument, ParameterObject, SchemaObject, SchemaWrapper } from '../../types.js';
import type { Operation } from '../index.js';

import { getExtension, PARAMETER_ORDERING } from '../../extensions.js';
import { applyDiscriminatorOneOfToUsedSchemas } from '../../lib/build-discriminator-one-of.js';
import { cloneObject } from '../../lib/clone-object.js';
import { exampleValue } from '../../lib/example-value.js';
import { getParameterContentType } from '../../lib/get-parameter-content-type.js';
import { isPrimitive } from '../../lib/helpers.js';
import { mediaTypeSchema, resolveMediaType } from '../../lib/media-type.js';
import { getSchemaVersionString, toJSONSchema } from '../../lib/openapi-to-json-schema.js';
import {
  collectRefsInSchema,
  dereferenceRef,
  filterRequiredRefsToReferenced,
  mergeReferencedSchemasIntoRoot,
} from '../../lib/refs.js';
import { isRef, schemaObject } from '../../types.js';

import { assertQuerystringParameters, findQuerystringParameter } from './querystring.js';

// `Accept` and `Content-Type` are always reserved: ReadMe computes them from the operation's
// response media types and request body, so rendering them as editable header params is redundant
// and can interfere with request body serialization.
const RESERVED_HEADER_PARAMETERS = new Set(['accept', 'content-type']);

/**
 * `Authorization` is also reserved by the OpenAPI spec, but unlike `Accept`/`Content-Type` nothing
 * auto-computes it — it's only ever supplied when the operation has a security scheme. So we only
 * treat a custom `Authorization` header param as reserved when the operation actually has security
 * requirements; otherwise stripping it would remove the only affordance to authenticate the
 * request, silently breaking docs that model auth this way (CX-3611).
 */
function isReservedHeaderParameter(param: ParameterObject, hasSecurity: boolean) {
  if (param.in !== 'header') return false;

  const name = param.name.toLowerCase();
  if (RESERVED_HEADER_PARAMETERS.has(name)) return true;

  return hasSecurity && name === 'authorization';
}

/**
 * The order of this object determines how they will be sorted in the compiled JSON Schema
 * representation.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#parameter-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#parameter-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#parameter-object}
 */
export const types: Record<string, string> = {
  path: 'Path Params',
  query: 'Query Params',
  body: 'Body Params',
  cookie: 'Cookie Params',
  formData: 'Form Data',
  header: 'Headers',
  metadata: 'Metadata', // This a special type reserved for https://npm.im/api
};

export interface getParametersAsJSONSchemaOptions {
  /**
   * If provided, the request body schema will be derived from this specific content type
   * rather than the default preferred one (first JSON-like, then first available).
   */
  contentType?: string;

  /**
   * Contains an object of user defined schema defaults.
   */
  globalDefaults?: Record<string, unknown>;

  /**
   * If you wish to hide properties that are marked as being `readOnly`.
   */
  hideReadOnlyProperties?: boolean;

  /**
   * If you wish to hide properties that are marked as being `writeOnly`.
   */
  hideWriteOnlyProperties?: boolean;

  /**
   * If you wish to include discriminator mapping `$ref` components alongside your
   * `discriminator` in schemas. Defaults to `true`.
   */
  includeDiscriminatorMappingRefs?: boolean;

  /**
   * If you want the output to be two objects: body (contains `body` and `formData` JSON
   * Schema) and metadata (contains `path`, `query`, `cookie`, and `header`).
   */
  mergeIntoBodyAndMetadata?: boolean;
}

export function getParametersAsJSONSchema(
  operation: Operation,
  api: OpenAPIDocument,
  opts?: getParametersAsJSONSchemaOptions,
): SchemaWrapper[] | null {
  const seenRefs = new Set<string>();
  const refsByGroup = new Map<string, Set<string>>();
  const usedSchemasByGroup = new Map<string, Map<string, SchemaObject>>();

  function refLoggerForSchemaGroup(group: string) {
    let set = refsByGroup.get(group);
    if (!set) {
      set = new Set();
      refsByGroup.set(group, set);
    }

    return set;
  }

  function usedSchemasForSchemaGroup(group: string) {
    let map = usedSchemasByGroup.get(group);
    if (!map) {
      map = new Map<string, SchemaObject>();
      usedSchemasByGroup.set(group, map);
    }

    return map;
  }

  const baseSchemaOptions: toJSONSchemaOptions = {
    definition: api,
    globalDefaults: opts?.globalDefaults,
    hideReadOnlyProperties: opts?.hideReadOnlyProperties,
    hideWriteOnlyProperties: opts?.hideWriteOnlyProperties,
    seenRefs,
  };

  function transformRequestBody(): SchemaWrapper | null {
    const requestBody = operation.getRequestBody(opts?.contentType);

    if (!requestBody) return null;

    const { mediaType, mediaTypeObject, description } = requestBody;
    const type = mediaType === 'application/x-www-form-urlencoded' ? 'formData' : 'body';

    // If this schema is completely empty, don't bother processing it.
    if (
      !('schema' in mediaTypeObject) ||
      !mediaTypeObject.schema ||
      typeof mediaTypeObject.schema !== 'object' ||
      !Object.keys(mediaTypeObject.schema).length
    ) {
      return null;
    }

    const prevExampleSchemas: toJSONSchemaOptions['prevExampleSchemas'] = [];
    if ('example' in mediaTypeObject) {
      prevExampleSchemas.push({ example: mediaTypeObject.example });
    } else if ('examples' in mediaTypeObject) {
      prevExampleSchemas.push({
        examples: Object.values(mediaTypeObject.examples || {})
          .map(ex => {
            let example = ex;
            if (!example) return;
            if (isRef(example)) {
              example = dereferenceRef(example, operation.api);
              if (!example || isRef(example)) return;
            }

            return exampleValue(example);
          })
          .filter((item): item is ExampleObject => item !== undefined),
      });
    }

    // We're cloning the request schema because we've had issues with request schemas that were
    // dereferenced being processed multiple times because their component is also processed.
    const requestSchema = schemaObject(cloneObject(mediaTypeObject.schema));

    const cleanedSchema = toJSONSchema(requestSchema, {
      ...baseSchemaOptions,
      usedSchemas: usedSchemasForSchemaGroup(type),
      prevExampleSchemas,
      refLogger: ref => refLoggerForSchemaGroup(type).add(ref),
    });

    // If this schema is **still** empty, don't bother returning it.
    if (!Object.keys(cleanedSchema).length) {
      return null;
    }

    return {
      type,
      label: types[type],
      schema: isPrimitive(cleanedSchema)
        ? cleanedSchema
        : {
            ...cleanedSchema,
            $schema: getSchemaVersionString(cleanedSchema, api),
          },
      ...(description ? { description } : {}),
    };
  }

  /**
   * JSON Schema for one parameter. `location` is the JSON Pointer where defaults are read from.
   * A `querystring` parameter uses `''` because its content schema is the query object itself.
   */
  function readParameterSchema(current: ParameterObject, group: string, location: string): SchemaObject {
    let schema: SchemaObject = {};
    if (current.schema && typeof current.schema === 'object') {
      const currentSchema = schemaObject(cloneObject(current.schema));

      if (current.example !== undefined) {
        // `example` can be present outside of the `schema` block so if it's there we should
        // pull it in so it can be handled and returned if it's valid.
        currentSchema.example = current.example;
      } else if (current.examples) {
        // `examples` isn't actually supported here in OAS 3.0, but we might as well support
        // it because `examples` is JSON Schema and that's fully supported in OAS 3.1.
        currentSchema.examples = current.examples;
      }

      if (current.deprecated) currentSchema.deprecated = current.deprecated;

      const interimSchema = toJSONSchema(currentSchema, {
        ...baseSchemaOptions,
        usedSchemas: usedSchemasForSchemaGroup(group),
        currentLocation: location,
        refLogger: ref => refLoggerForSchemaGroup(group).add(ref),
      });

      schema = isPrimitive(interimSchema) ? interimSchema : { ...interimSchema };
    } else if (current.content) {
      const contentKeys = Object.keys(current.content);
      if (contentKeys.length) {
        const contentType = getParameterContentType(contentKeys);
        const mediaType = contentType ? resolveMediaType(current.content[contentType], operation.api) : undefined;
        const mediaSchema = mediaType && mediaTypeSchema(mediaType);
        if (mediaSchema && typeof mediaSchema === 'object') {
          const currentSchema = schemaObject(cloneObject(mediaSchema));

          if (current.example !== undefined) {
            // `example` can be present outside of the `schema` block so if it's there we
            // should pull it in so it can be handled and returned if it's valid.
            currentSchema.example = current.example;
          } else if (current.examples) {
            // `examples` isn't actually supported here in OAS 3.0, but we might as well
            // support it because `examples` is JSON Schema and that's fully supported in OAS
            // 3.1.
            currentSchema.examples = current.examples;
          }

          if (current.deprecated) currentSchema.deprecated = current.deprecated;

          const interimSchema = toJSONSchema(currentSchema, {
            ...baseSchemaOptions,
            usedSchemas: usedSchemasForSchemaGroup(group),
            currentLocation: location,
            refLogger: ref => refLoggerForSchemaGroup(group).add(ref),
          });

          schema = isPrimitive(interimSchema) ? interimSchema : { ...interimSchema };
        }
      }
    }

    // Parameter descriptions don't exist in `current.schema` so `constructSchema` will never
    // have access to it.
    if (current.description && !isPrimitive(schema)) {
      schema.description = current.description;
    }

    return schema;
  }

  function transformParameters(): SchemaWrapper[] {
    const operationParams = operation.getParameters();
    assertQuerystringParameters(operation, api, operationParams);
    const querystring = findQuerystringParameter(api, operationParams);
    const hasSecurity = operation.getSecurity().length > 0;

    const transformed = Object.keys(types)
      .map(type => {
        // An OpenAPI 3.2 `querystring` parameter is the query object. Its `name` is not a property.
        if (type === 'query' && querystring) {
          const cleaned = readParameterSchema(querystring, type, '');
          const schema = isPrimitive(cleaned)
            ? cleaned
            : {
                $schema: getSchemaVersionString(cleaned, api),
                ...cleaned,
              };

          return {
            type,
            label: types[type],
            schema,
          };
        }

        const required: string[] = [];

        const parameters = operationParams.filter(param => {
          return param.in === type && !isReservedHeaderParameter(param, hasSecurity);
        });
        if (parameters.length === 0) {
          return null;
        }

        const properties = parameters.reduce((prev: Record<string, SchemaObject>, current: ParameterObject) => {
          prev[current.name] = readParameterSchema(current, type, `/${current.name}`);

          if (current.required) {
            required.push(current.name);
          }

          return prev;
        }, {});

        const schema: SchemaObject = {
          $schema: getSchemaVersionString({}, api),
          type: 'object',
          properties: properties as SchemaObject['properties'],
          ...(required.length > 0 ? { required } : {}),
        };

        return {
          type,
          label: types[type],
          schema,
        };
      })
      .filter(item => item !== null);

    if (!opts?.mergeIntoBodyAndMetadata) {
      return transformed;
    } else if (!transformed.length) {
      return [];
    }

    // If we want to merge parameters into a single metadata entry then we need to pull all
    // available schemas under one roof.
    return [
      {
        type: 'metadata',
        label: types.metadata,
        schema: {
          allOf: transformed.map(r => r.schema),
        },
      },
    ];
  }

  // If this operation neither has any parameters or a request body then we should return `null`
  // because there won't be any JSON Schema.
  if (!operation.hasParameters() && !operation.hasRequestBody()) {
    return null;
  }

  // `metadata` is `api` SDK specific, is not a part of the `PARAMETER_ORDERING` extension, and
  // should always be sorted last. We also define `formData` as `form` in the extension because
  // we don't want folks to have to deal with casing issues so we need to rewrite it to `formData`.
  const typeKeys = (getExtension(PARAMETER_ORDERING, api, operation) as string[]).map(k => k.toLowerCase());
  typeKeys[typeKeys.indexOf('form')] = 'formData';
  typeKeys.push('metadata');

  const jsonSchema = [transformRequestBody()]
    .concat(...transformParameters())
    .filter((item): item is SchemaWrapper => item !== null);

  // For each group include only schemas that are referenced or otherwise used within that groups'
  // schema. This allows us to avoid having to include schemas or components that are not used,
  // which would otherwise add to the overall bloat and memory footprint of the generated JSON
  // Schema object.
  return jsonSchema
    .map(group => {
      if (group.schema && typeof group.schema === 'object') {
        const usedSchemas = usedSchemasByGroup.get(group.type) ?? new Map<string, SchemaObject>();

        // Apply discriminator `oneOf` arrays to used schemas.
        applyDiscriminatorOneOfToUsedSchemas(api, usedSchemas, (ref: string) => {
          if (usedSchemas.has(ref)) {
            return usedSchemas.get(ref);
          }

          try {
            const resolved = dereferenceRef({ $ref: ref }, api, seenRefs);
            if (isRef(resolved)) return;
            const converted = toJSONSchema(structuredClone(resolved) as SchemaObject, {
              ...baseSchemaOptions,
              usedSchemas,
              seenRefs,
            });

            usedSchemas.set(ref, converted);
            return converted;
          } catch {
            // no-op
          }
        });

        // Because the `refLogger` does not see every `$ref` that is present in the generated
        // schema (eg. nested refs inside an `anyOf` branch that was inlined from cache) we need to
        // collect everything else.
        const refsInOutput = collectRefsInSchema(group.schema);
        const refsInGroup = refsByGroup.get(group.type) ?? new Set();
        const referencedSchemas = filterRequiredRefsToReferenced(
          new Set([...refsInGroup, ...refsInOutput]),
          usedSchemas,
        );

        if (referencedSchemas.size > 0) {
          mergeReferencedSchemasIntoRoot(group.schema, referencedSchemas);
        }
      }

      return group;
    })
    .toSorted((a, b) => {
      return typeKeys.indexOf(a.type) - typeKeys.indexOf(b.type);
    });
}
