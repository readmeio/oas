/**
 * Media type without parameters (`application/json; charset=utf-8` becomes `application/json`),
 * trimmed and lowercased.
 */
function mediaTypeEssence(contentType: string): string {
  return contentType.split(';')[0].trim().toLowerCase();
}

function matchesMediaType(types: string[], mediaType: string): boolean {
  return types.some(type => {
    return mediaType.includes(type);
  });
}

export default {
  formUrlEncoded: (mimeType: string): boolean => {
    return matchesMediaType(['application/x-www-form-urlencoded'], mimeType);
  },

  json: (contentType: string): boolean => {
    // Compare the media type without its parameters (`; charset=utf-8`) so a type that only starts
    // like a JSON one, such as `application/jsonpath` or `application/json-seq`, does not match.
    const essence = mediaTypeEssence(contentType);
    return (
      ['application/json', 'application/x-json', 'text/json', 'text/x-json'].includes(essence) ||
      essence.endsWith('+json')
    );
  },

  jsonSequence: (contentType: string): boolean => {
    // A sequence is a stream of JSON records, not one JSON document, so these types stay out of
    // `json()`. Each record has to be split out before it is parsed.
    // https://spec.openapis.org/oas/v3.2.0.html#sequential-media-types
    const essence = mediaTypeEssence(contentType);
    return (
      ['application/jsonl', 'application/x-ndjson', 'application/json-seq'].includes(essence) ||
      essence.endsWith('+jsonl') ||
      essence.endsWith('+json-seq')
    );
  },

  multipart: (contentType: string): boolean => {
    return matchesMediaType(
      ['multipart/mixed', 'multipart/related', 'multipart/form-data', 'multipart/alternative'],
      contentType,
    );
  },

  wildcard: (contentType: string): boolean => {
    return contentType === '*/*';
  },

  xml: (contentType: string): boolean => {
    return matchesMediaType(
      [
        'application/xml',
        'application/xml-external-parsed-entity',
        'application/xml-dtd',
        'text/xml',
        'text/xml-external-parsed-entity',
        '+xml',
      ],
      contentType,
    );
  },
};
