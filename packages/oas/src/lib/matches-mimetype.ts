function matchesMediaType(types: string[], mediaType: string): boolean {
  return types.some(type => {
    return mediaType.indexOf(type) > -1;
  });
}

export default {
  formUrlEncoded: (mimeType: string): boolean => {
    return matchesMediaType(['application/x-www-form-urlencoded'], mimeType);
  },

  json: (contentType: string): boolean => {
    // Compare the media type without its parameters (`; charset=utf-8`) so a type that only starts
    // like a JSON one, such as `application/jsonpath` or `application/json-seq`, does not match.
    const essence = contentType.split(';')[0].trim().toLowerCase();
    return (
      ['application/json', 'application/x-json', 'text/json', 'text/x-json'].includes(essence) ||
      essence.endsWith('+json')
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
