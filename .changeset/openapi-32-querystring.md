---
"oas": minor
"@readme/oas-to-har": minor
"@readme/oas-to-snippet": minor
---

Support OpenAPI 3.2 `querystring` parameters. `querystring` in OpenAPI 3.0 and 3.1 is still ignored. Adds `findQuerystringParameter()` to `oas/utils`.

For `application/x-www-form-urlencoded` content, `getParametersAsJSONSchema()` uses the content schema as the query object. HAR generation writes each property of the supplied query values as its own query parameter, following the media type's `encoding` map: `style`, `explode`, and `allowReserved` serialize a property like a query parameter, and otherwise objects (including object items in arrays) and properties with a JSON `contentType` are JSON-encoded and arrays repeat their key. Required properties fall back to their schema `default`, and a closed query object drops keys it does not declare.

For any other media type, the whole query string is one value with no name. `getParametersAsJSONSchema()` treats it as a single query parameter named after the `querystring` parameter, and HAR generation serializes that value for its media type, percent-encodes it, and writes it as a `queryString` entry with an empty `name` (`?%7B%22a%22%3A1%7D`). Code snippets leave that entry out for now, because `@readme/httpsnippet` can only write `name=value` query parameters.

`getParametersAsJSONSchema({ mergeIntoBodyAndMetadata: true })` now includes the components that parameter schemas reference, so a `$ref` in a merged `metadata` schema resolves.

`matchesMimeType.json()` now compares the media type without its parameters, so types that only start like a JSON one, such as `application/jsonpath` and `application/json-seq`, are no longer treated as JSON.
