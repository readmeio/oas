import type { OpenAPIDocument, OperationObject } from '../../types.js';
import type { MediaTypeExample } from './get-mediatype-examples.js';

import { resolveMediaType } from '../../lib/media-type.js';
import { dereferenceRef } from '../../lib/refs.js';
import { isRef } from '../../types.js';

import { getMediaTypeExamples } from './get-mediatype-examples.js';

export interface RequestBodyExample {
  examples: MediaTypeExample[];
  mediaType: string;
}

/**
 * Retrieve a collection of request body examples, keyed by their media type.
 *
 * @param operation Operation to retrieve requestBody examples for.
 */
export function getRequestBodyExamples(operation: OperationObject, definition: OpenAPIDocument): RequestBodyExample[] {
  let requestBody = operation.requestBody;
  if (!requestBody) {
    return [];
  } else if (isRef(requestBody)) {
    requestBody = dereferenceRef(requestBody, definition);
  }

  // If this request body still can't be resolved then we shouldn't return anything because it's
  // either an invalid schema or a circular reference.
  if (!requestBody || isRef(requestBody) || !requestBody.content) {
    return [];
  }

  const content = requestBody.content;

  return Object.keys(content)
    .map(mediaType => {
      const mediaTypeObject = resolveMediaType(content[mediaType], definition);
      if (!mediaTypeObject) {
        return false;
      }

      const examples = getMediaTypeExamples(mediaType, mediaTypeObject, definition, {
        includeReadOnly: false,
        includeWriteOnly: true,
      });

      if (!examples.length) {
        return false;
      }

      return {
        mediaType,
        examples,
      };
    })
    .filter((item): item is RequestBodyExample => item !== false);
}
