# @readme/oas-to-snippet

## 40.2.0

### Minor Changes

- 4eeef19: Add `matchesMimeType.jsonSequence()` for OpenAPI 3.2 sequential JSON media types: `application/jsonl`, `application/x-ndjson`, `application/json-seq`, and the `+jsonl` and `+json-seq` suffixes. Parameters such as `; charset=utf-8` are ignored, and the comparison is case-insensitive. These types stay out of `matchesMimeType.json()`, because a sequence has to be split into records before each one is parsed.

### Patch Changes

- Updated dependencies [7f9cefe]
- Updated dependencies [4eeef19]
  - @readme/oas-to-har@40.2.0
  - oas@40.2.0

## 40.1.0

### Minor Changes

- 3d9ed3f: Support OpenAPI 3.2 `querystring` parameters. `querystring` in OpenAPI 3.0 and 3.1 is still ignored. Adds `findQuerystringParameter()` to `oas/utils`.
  
  For `application/x-www-form-urlencoded` content, `getParametersAsJSONSchema()` uses the content schema as the query object. HAR generation writes each property of the supplied query values as its own query parameter, following the media type's `encoding` map: `style`, `explode`, and `allowReserved` serialize a property like a query parameter, and otherwise objects (including object items in arrays) and properties with a JSON `contentType` are JSON-encoded and arrays repeat their key. Required properties fall back to their schema `default`, and a closed query object drops keys it does not declare.
  
  For any other media type, the whole query string is one value with no name. `getParametersAsJSONSchema()` treats it as a single query parameter named after the `querystring` parameter, and HAR generation serializes that value for its media type, percent-encodes it, and appends it to the request `url` (`?%7B%22a%22%3A1%7D`), because a HAR `queryString` entry needs a name.
  
  `getParametersAsJSONSchema({ mergeIntoBodyAndMetadata: true })` now includes the components that parameter schemas reference, so a `$ref` in a merged `metadata` schema resolves.
  
  `matchesMimeType.json()` now compares the media type without its parameters, so types that only start like a JSON one, such as `application/jsonpath` and `application/json-seq`, are no longer treated as JSON.

### Patch Changes

- Updated dependencies [cffcdb1]
- Updated dependencies [db4de6a]
- Updated dependencies [8cca1b5]
- Updated dependencies [3d9ed3f]
- Updated dependencies [021109b]
  - oas@40.1.0
  - @readme/oas-to-har@40.1.0

## 40.0.0

### Major Changes

- 33d54d0: Replace `openapi-types` with `@scalar/openapi-types`, adding support for OpenAPI 3.2 typings in the process.
- 5e4d36b: Dropping support for Node 20.

### Patch Changes

- 4185f15: chore(deps): bump the minor-production-deps group with 5 updates
- efe80cb: Moving TS compilation from `tsup` to `tsdown`.
- b0c81cb: chore(deps-dev): upgrade oxlint, oxfmt, and vitest
- Updated dependencies [2c564b3]
- Updated dependencies [016054a]
- Updated dependencies [e134e74]
- Updated dependencies [4185f15]
- Updated dependencies [46297f7]
- Updated dependencies [33d54d0]
- Updated dependencies [fb57576]
- Updated dependencies [efe80cb]
- Updated dependencies [b0c81cb]
- Updated dependencies [5e4d36b]
  - oas@40.0.0
  - @readme/oas-to-har@40.0.0

## 39.0.0

### Patch Changes

- Updated dependencies [b35621f]
- Updated dependencies [b35621f]
- Updated dependencies [a2a8fb7]
  - @readme/oas-to-har@39.0.0

## 38.2.0

### Minor Changes

- ff467c3: `@readme/oas-to-snippet` gets support for generating "Agent Prompt" code snippets, and also a few minor dependencies were upgraded.

### Patch Changes

- Updated dependencies [ff467c3]
  - @readme/oas-to-har@38.2.0

## 38.0.0

### Patch Changes

- @readme/oas-to-har@38.0.0

## 37.0.0

### Patch Changes

- Updated dependencies [1f3cf1d]
  - @readme/oas-to-har@37.0.0

## 36.0.0

### Major Changes

- 962cf6b: Add `rust` integration tests

### Patch Changes

- @readme/oas-to-har@36.0.0

## 35.0.0

### Major Changes

- 45f64d1: Add `rust` and `crystal` languages

## 34.1.0

### Patch Changes

- 8f1a7cf: Add `--globoff` to generated cURL snippets when raw URL glob characters are present.

## 34.0.0

### Patch Changes

- Updated dependencies [d424882]
  - @readme/oas-to-har@34.0.0

## 33.0.0

### Patch Changes

- Updated dependencies [77182a7]
  - @readme/oas-to-har@33.0.0

## 32.1.13

### Patch Changes

- @readme/oas-to-har@32.1.13

## 32.1.12

### Patch Changes

- Updated dependencies [2fa29ac]
  - @readme/oas-to-har@32.1.12
