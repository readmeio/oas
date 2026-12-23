# @readme/oas-to-har

## 40.2.5

### Patch Changes

- 92ba306: Do not percent-encode schema-based header parameters, and omit empty objects, empty array items, and `undefined` object members from `simple` header serialization. URI percent-encoding was never intended for headers.

## 40.2.3

### Patch Changes

- ea605e9: Fix `multipart/form-data` objects losing their field name when their `encoding` has a JSON `contentType`. A `metadata` object encoded as `application/json` was sent as one form field per property (`title=...`) instead of a single `metadata` field containing JSON.
- 2c0e702: Fix the schema `default` of a required parameter being ignored when the parameter has an explicit `style`. `style: form` is already the default for query parameters, but writing it out in the API definition removed the parameter from the request.
- Updated dependencies [d137449]
- Updated dependencies [888f91c]
- Updated dependencies [cb89314]
- Updated dependencies [0f3e19e]
- Updated dependencies [e9fd4d4]
  - oas@40.2.3

## 40.2.2

### Patch Changes

- 7c26c0c: chore(deps): bump the minor-production-deps group with 2 updates
- Updated dependencies [677a312]
  - oas@40.2.2

## 40.2.0

### Minor Changes

- 4eeef19: Add `matchesMimeType.jsonSequence()` for OpenAPI 3.2 sequential JSON media types: `application/jsonl`, `application/x-ndjson`, `application/json-seq`, and the `+jsonl` and `+json-seq` suffixes. Parameters such as `; charset=utf-8` are ignored, and the comparison is case-insensitive. These types stay out of `matchesMimeType.json()`, because a sequence has to be split into records before each one is parsed.

### Patch Changes

- 7f9cefe: Fix serialization of object query parameters when `style` and `explode` are omitted. Each object property now becomes its own query parameter, matching OpenAPI's default `form` style with `explode: true`.
- Updated dependencies [4eeef19]
  - oas@40.2.0

## 40.1.0

### Minor Changes

- 3d9ed3f: Support OpenAPI 3.2 `querystring` parameters. `querystring` in OpenAPI 3.0 and 3.1 is still ignored. Adds `findQuerystringParameter()` to `oas/utils`.
  
  For `application/x-www-form-urlencoded` content, `getParametersAsJSONSchema()` uses the content schema as the query object. HAR generation writes each property of the supplied query values as its own query parameter, following the media type's `encoding` map: `style`, `explode`, and `allowReserved` serialize a property like a query parameter, and otherwise objects (including object items in arrays) and properties with a JSON `contentType` are JSON-encoded and arrays repeat their key. Required properties fall back to their schema `default`, and a closed query object drops keys it does not declare.
  
  For any other media type, the whole query string is one value with no name. `getParametersAsJSONSchema()` treats it as a single query parameter named after the `querystring` parameter, and HAR generation serializes that value for its media type, percent-encodes it, and appends it to the request `url` (`?%7B%22a%22%3A1%7D`), because a HAR `queryString` entry needs a name.
  
  `getParametersAsJSONSchema({ mergeIntoBodyAndMetadata: true })` now includes the components that parameter schemas reference, so a `$ref` in a merged `metadata` schema resolves.
  
  `matchesMimeType.json()` now compares the media type without its parameters, so types that only start like a JSON one, such as `application/jsonpath` and `application/json-seq`, are no longer treated as JSON.

### Patch Changes

- db4de6a: chore(deps): bump @readme/data-urls from 4.0.4 to 4.1.0
- 8cca1b5: Use `0` and `false` schema defaults for required parameters
- 021109b: Published signatures now refer to OpenAPI definitions as `OpenAPIDocument`.
- Updated dependencies [cffcdb1]
- Updated dependencies [3d9ed3f]
- Updated dependencies [021109b]
  - oas@40.1.0

## 40.0.1

### Patch Changes

- 20623af: Path parameter array values no longer drop falsy items like `0`, `false` or `''`; only `undefined` items are removed.

## 40.0.0

### Major Changes

- 33d54d0: Replace `openapi-types` with `@scalar/openapi-types`, adding support for OpenAPI 3.2 typings in the process.
- 5e4d36b: Dropping support for Node 20.

### Patch Changes

- 4185f15: chore(deps): bump the minor-production-deps group with 5 updates
- 46297f7: Schema-based header parameters with array or object values and no explicit `style` are now serialized with the default `simple` style into a single header instead of being split into one header per key or array item.
- fb57576: chore(deps): bump qs from 6.16.0 to 6.17.1
- efe80cb: Moving TS compilation from `tsup` to `tsdown`.
- b0c81cb: chore(deps-dev): upgrade oxlint, oxfmt, and vitest
- Updated dependencies [2c564b3]
- Updated dependencies [016054a]
- Updated dependencies [e134e74]
- Updated dependencies [4185f15]
- Updated dependencies [33d54d0]
- Updated dependencies [efe80cb]
- Updated dependencies [b0c81cb]
- Updated dependencies [5e4d36b]
  - oas@40.0.0

## 39.0.1

### Patch Changes

- 2272363: Match HTTP security scheme names case-insensitively, so `scheme: Bearer` and `scheme: Basic` get the same auth handling as `bearer` and `basic`.
- Updated dependencies [2272363]
  - oas@39.0.1

## 39.0.0

### Patch Changes

- b35621f: Resolve operation-level `$ref`s on webhooks and callbacks, and dereference `$ref` security schemes in HAR auth, so Try It no longer drops summaries, responses, or credentials.
- b35621f: Apply required parameter defaults from `$ref` schemas (including `content` schemas) so Try It / HAR no longer omit those headers and query params.
- a2a8fb7: test: cover query-method walks and $ref parameter defaults
- Updated dependencies [b35621f]
- Updated dependencies [d46c10f]
- Updated dependencies [a2a8fb7]
- Updated dependencies [4c28f57]
- Updated dependencies [8b1a83d]
- Updated dependencies [d138b0f]
- Updated dependencies [189a03d]
  - oas@39.0.0

## 38.5.1

### Patch Changes

- 24c79e3: chore(deps): bump qs from 6.15.3 to 6.16.0
- Updated dependencies [f9c2553]
- Updated dependencies [9e0fe7d]
- Updated dependencies [164d208]
- Updated dependencies [b440535]
  - oas@38.5.1

## 38.2.0

### Patch Changes

- ff467c3: `@readme/oas-to-snippet` gets support for generating "Agent Prompt" code snippets, and also a few minor dependencies were upgraded.
  - oas@38.2.0

## 38.0.0

### Patch Changes

- Updated dependencies [c0a781d]
  - oas@38.0.0

## 37.2.0

### Patch Changes

- bf29358: Fix header parameters not being matched against supplied values when the parameter name and the value's key differ only in casing (e.g. `X-Customer-Code` vs `x-customer-code`)
- Updated dependencies [fc54c1e]
  - oas@37.2.0

## 37.0.0

### Minor Changes

- 1f3cf1d: Add operation-aware server helpers that resolve OpenAPI servers from operation, path-item, and root-level definitions.

  Update HAR generation to construct request URLs from operation-aware servers.

### Patch Changes

- Updated dependencies [47c78b3]
- Updated dependencies [1bca5ca]
- Updated dependencies [1f3cf1d]
  - oas@37.0.0

## 36.0.0

### Patch Changes

- Updated dependencies [bac9a76]
  - oas@36.0.0

## 34.0.2

### Patch Changes

- 7193d10: chore(deps): bump the minor-production-deps group with 3 updates
- Updated dependencies [04497bc]
- Updated dependencies [cecc41f]
  - oas@34.0.2

## 34.0.1

### Patch Changes

- Updated dependencies [8e2c4f4]
  - oas@34.0.1

## 34.0.0

### Major Changes

- d424882: Preserve explicit empty objects in JSON request payloads while continuing to ignore empty object array items

## 33.1.7

### Patch Changes

- 7ae842b: chore(deps): bump qs from 6.15.1 to 6.15.2

## 33.1.6

### Patch Changes

- 93bddb2: Serialize request bodies according to the selected `content-type` header when operations define multiple request body media types.

## 33.1.2

### Patch Changes

- 74feed9: Default nested `multipart/form-data` object fields to bracket notation when no explicit encoding is supplied.
- 49eef87: Preserve numeric strings in JSON request body maps when `additionalProperties` defines string values.

## 33.1.1

### Patch Changes

- 6440d65: chore(deps): bump the minor-production-deps group with 3 updates
- 463031d: Preserve explicit empty arrays in JSON request payloads when generating HAR payloads.

## 33.1.0

### Minor Changes

- 2325b6f: HAR composition for requests including `formData` should respect the `content-type` header available.

## 33.0.0

### Major Changes

- 77182a7: getParameterAsJSONSchema returns based on content-type parameter

### Patch Changes

- Updated dependencies [b37f577]
- Updated dependencies [80a22cd]
- Updated dependencies [77182a7]
  - oas@33.0.0

## 32.1.15

### Patch Changes

- c4e6015: Improved support for polymorphic schema payload matching during HAR generation.
- Updated dependencies [c4e6015]
  - oas@32.1.15

## 32.1.13

### Patch Changes

- Updated dependencies [e67bb92]
  - oas@32.1.13

## 32.1.12

### Patch Changes

- 2fa29ac: Fix improper linking of `oas` package in published release.

## 31.0.15

### Patch Changes

- f930691: Resolved a bug where `allOf` schemas would be treated as JSON when their properties don't contain `format: json`.
