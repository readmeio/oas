import type { MediaTypeObject, OpenAPIDocument } from '../../types.js';
import type { ExampleObject as OpenAPI32ExampleObject } from '@scalar/openapi-types/3.2';

import { exampleValue } from '../../lib/example-value.js';
import matchesMimeType from '../../lib/matches-mimetype.js';
import { mediaTypeSchema } from '../../lib/media-type.js';
import { collectRefsInSchema, dereferenceRef, dereferenceRefDeep } from '../../lib/refs.js';
import sampleFromSchema from '../../samples/index.js';
import { isRef, schemaObject } from '../../types.js';

/**
 * Narrow an Example Object to the OpenAPI 3.2 shape, which declares `value`, `dataValue`, and
 * `serializedValue`. 3.0 and 3.1 examples are the same object with the 3.2 fields absent.
 *
 */
function isExampleObject(example: object): example is OpenAPI32ExampleObject {
  return 'value' in example || 'dataValue' in example || 'serializedValue' in example;
}

export interface MediaTypeExample {
  description?: string;
  summary?: string;
  title?: string;
  value: unknown;
}

/**
 * Extracts a collection of examples from an OpenAPI Media Type Object. The example will either
 * come from the `example` property, the first item in an `examples` array, or if none of those are
 * present it will generate an example based off its schema.
 *
 * Within an `examples` entry the OpenAPI 3.2 `dataValue` and `serializedValue` fields are
 * supported alongside `value`, with `value` taking precedence over `dataValue`, which in turn
 * takes precedence over `serializedValue`. `serializedValue` is returned as the string that it
 * was defined as.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#media-type-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#media-type-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#media-type-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#example-object}
 * @param mediaType The media type that we're looking for examples for.
 * @param mediaTypeObject The media type object that we're looking for examples for.
 */
export function getMediaTypeExamples(
  mediaType: string,
  mediaTypeObject: MediaTypeObject,
  definition: OpenAPIDocument,
  opts: {
    /**
     * If you wish to include data that's flagged as `readOnly`.
     */
    includeReadOnly?: boolean;

    /**
     * If you wish to include data that's flatted as `writeOnly`.
     */
    includeWriteOnly?: boolean;
  } = {},
): MediaTypeExample[] {
  if (mediaTypeObject.example) {
    mediaTypeObject.example = dereferenceRefDeep(mediaTypeObject.example, definition);

    // If there is no example or if it contains any `$ref` pointers that we couldn't resolve then
    // we shouldn't return anything because to the user it'll look like we generated an invalid
    // example.
    if (mediaTypeObject.example === undefined || collectRefsInSchema(mediaTypeObject.example).size > 0) {
      return [];
    }

    return [
      {
        value: mediaTypeObject.example,
      },
    ];
  } else if (mediaTypeObject.examples) {
    const { examples } = mediaTypeObject;
    const multipleExamples = Object.keys(examples)
      .map(key => {
        let summary: string | undefined = key;
        let description: string | undefined;

        let example = examples[key];
        let value: unknown = example;
        if (example !== null && typeof example === 'object') {
          if (isRef(example)) {
            example = dereferenceRef(example, definition);
            if (!example || isRef(example)) {
              return false;
            }

            value = example;
          }

          if ('summary' in example) {
            summary = example.summary;
          }

          if ('description' in example) {
            description = example.description;
          }

          if (isExampleObject(example)) {
            if ('value' in example) {
              example.value = dereferenceRefDeep(example.value, definition);
            } else if ('dataValue' in example) {
              example.dataValue = dereferenceRefDeep(example.dataValue, definition);
            }

            value = exampleValue(example);

            // If there is no example value or if it contains any `$ref` pointers that we couldn't
            // resolve then we shouldn't return anything because to the user it'll look like we
            // generated an invalid example. `serializedValue` is already a string, so this only
            // applies to `value` and `dataValue`.
            if (
              ('value' in example || 'dataValue' in example) &&
              (value === undefined || collectRefsInSchema(value).size > 0)
            ) {
              return false;
            }
          }
        }

        const ret: MediaTypeExample = { summary, title: key, value };
        if (description) {
          ret.description = description;
        }

        return ret;
      })
      .filter((item): item is MediaTypeExample => item !== false);

    // If we were able to grab examples from the `examples` property return them (`examples` can
    // sometimes be an empty object), otherwise we should try to generate some instead.
    if (multipleExamples.length) {
      return multipleExamples;
    }
  }

  // `schema` describes the whole payload. OpenAPI 3.2 sequential media types describe each item
  // with `itemSchema` when `schema` is absent. A boolean `schema` of `false` is present, so it
  // does not fall through to `itemSchema`.
  const schema = mediaTypeSchema(mediaTypeObject);
  if (schema !== undefined) {
    // We do not fully support XML so we shouldn't generate XML samples for XML schemas.
    if (schema !== false && !matchesMimeType.xml(mediaType)) {
      return [
        {
          value: sampleFromSchema(typeof schema === 'object' ? schemaObject(schema) : {}, {
            ...opts,
            definition,
          }),
        },
      ];
    }
  }

  return [];
}
