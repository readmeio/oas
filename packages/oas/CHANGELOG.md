# oas

## 40.2.4

### Patch Changes

- f8dab46: Add the JSON Schema draft-04 `definitions` keyword to the `SchemaObject` type in `oas/types`.

## 40.2.3

### Patch Changes

- d137449: Fix `oas/pruner` and `oas/reducer` removing the security schemes and tags that are used by the operations within a callback. This covers a callback that is written inline on an operation that remains and one in `components.callbacks` that remains, including the callbacks of the operations within them.
- 888f91c: Fix `oas/pruner` and `oas/reducer` removing the security schemes and tags that are used by operations behind a Path Item `$ref`. When a path, webhook, or callback was a `$ref` to a Path Item, such as `#/components/pathItems/pets`, the operations on that Path Item were retained but the security schemes that they require and the tags that they have were removed as unused.
  
  A security scheme that is a `$ref` to another security scheme also keeps its target when the operation that requires it is behind a Path Item `$ref`, or is only retained by the reducer because it is referenced.
- cb89314: Preserve `x-*` extensions directly under `components` and `paths` when reducing or pruning an OpenAPI definition.
- 0f3e19e: Fix `oas/pruner` and `oas/reducer` removing things that are still in use, or failing, on some OpenAPI definitions:
  
  - A tag that an OpenAPI 3.2 tag still in use names as its `parent` is retained.
  - A security scheme that an OpenAPI 3.2 security requirement identifies by URI, such as `#/components/securitySchemes/petAuth`, is retained.
  - A schema that a discriminator names in `mapping`, or in an OpenAPI 3.2 `defaultMapping`, is retained.
  - A `$ref` that addresses the definition through its OpenAPI 3.2 `$self` URI is treated like a local `$ref`.
  - A `$ref` to another document, or to a `$anchor`, no longer throws `Invalid JSON pointer`. It is left as it is.
  - Removing every webhook from a definition that has no `paths` leaves an empty `webhooks` object, rather than a definition with neither `paths` nor `webhooks`.
- e9fd4d4: Fix two cases where `oas/pruner` and `oas/reducer` could return a definition with a `$ref` that no longer resolves:
  
  - Percent-encoded `$ref` pointers, such as `#/paths/~1pets~1%7Bid%7D/get`, were not recognized. A path, webhook, or component that was only referenced through one could be removed. The pruner now refuses those removals as it does for any other `$ref`, and both retain the components.
  - Components and tags used by an operation declared next to a Path Item `$ref` were removed when a filter selected that operation, even though the operation itself is never removed because a referenced Path Item is retained intact.
- Updated dependencies [cb89314]
  - @readme/openapi-parser@12.0.3

## 40.2.2

### Patch Changes

- 677a312: Upgrade `path-to-regexp` to 9.0.1. The package is now ESM-only, so it is bundled into the CJS build instead of being left as an external `require()`.
- Updated dependencies [83c4d3d]
  - @readme/openapi-parser@12.0.2

## 40.2.1

### Patch Changes

- 217c4f9: Fix `oas/reducer` removing the components that are used by an operation it retains only because a selected operation references it. Reducing to an operation that has a `$ref` into `POST /pets` kept `POST /pets` but removed, for example, the schema that its request body references. Everything that those operations use is now retained, including when they reference further operations in turn.
- Updated dependencies [3ee8c09]
  - @readme/openapi-parser@12.0.1

## 40.2.0

### Minor Changes

- 4eeef19: Add `matchesMimeType.jsonSequence()` for OpenAPI 3.2 sequential JSON media types: `application/jsonl`, `application/x-ndjson`, `application/json-seq`, and the `+jsonl` and `+json-seq` suffixes. Parameters such as `; charset=utf-8` are ignored, and the comparison is case-insensitive. These types stay out of `matchesMimeType.json()`, because a sequence has to be split into records before each one is parsed.

## 40.1.0

### Minor Changes

- cffcdb1: Add a `customGenerator` option to `getOperationId()` so operation IDs can be generated with your own rules when one is not present in the schema.
- 3d9ed3f: Support OpenAPI 3.2 `querystring` parameters. `querystring` in OpenAPI 3.0 and 3.1 is still ignored. Adds `findQuerystringParameter()` to `oas/utils`.
  
  For `application/x-www-form-urlencoded` content, `getParametersAsJSONSchema()` uses the content schema as the query object. HAR generation writes each property of the supplied query values as its own query parameter, following the media type's `encoding` map: `style`, `explode`, and `allowReserved` serialize a property like a query parameter, and otherwise objects (including object items in arrays) and properties with a JSON `contentType` are JSON-encoded and arrays repeat their key. Required properties fall back to their schema `default`, and a closed query object drops keys it does not declare.
  
  For any other media type, the whole query string is one value with no name. `getParametersAsJSONSchema()` treats it as a single query parameter named after the `querystring` parameter, and HAR generation serializes that value for its media type, percent-encodes it, and appends it to the request `url` (`?%7B%22a%22%3A1%7D`), because a HAR `queryString` entry needs a name.
  
  `getParametersAsJSONSchema({ mergeIntoBodyAndMetadata: true })` now includes the components that parameter schemas reference, so a `$ref` in a merged `metadata` schema resolves.
  
  `matchesMimeType.json()` now compares the media type without its parameters, so types that only start like a JSON one, such as `application/jsonpath` and `application/json-seq`, are no longer treated as JSON.

### Patch Changes

- 021109b: Published signatures now refer to OpenAPI definitions as `OpenAPIDocument`.
- Updated dependencies [3449a0f]
- Updated dependencies [9a76070]
  - @readme/openapi-parser@12.0.0

## 40.0.0

### Major Changes

- 2c564b3: Add support for parsing and validating OpenAPI 3.2 API definitions.

  `getPaths()` and `getWebhooks()` include operations declared in an `additionalOperations` map.

  Alongside schema validation against the OpenAPI 3.2 JSON Schema this adds specification checks for `additionalOperations` (keys must not duplicate a fixed HTTP method field), `querystring` parameters (only one per operation, and not alongside `query` parameters -- including those inherited from the path item), the `deviceAuthorization` OAuth 2 flow, `oauth2MetadataUrl`, and the relaxed `paths` / `webhooks` / `components` requirement. `isOpenAPI32()` identifies these definitions. OpenAPI 3.2 TypeScript types come from `@scalar/openapi-types`.

- 33d54d0: Replace `openapi-types` with `@scalar/openapi-types`, adding support for OpenAPI 3.2 typings in the process.
- 5e4d36b: Dropping support for Node 20.

### Patch Changes

- 016054a: parse JSON-encoded string examples into arrays and objects when the schema declares that type
- e134e74: Preserve property-level annotations and formats alongside schema references when merging `allOf` in OpenAPI 3.1 and later.
- 4185f15: chore(deps): bump the minor-production-deps group with 5 updates
- efe80cb: Moving TS compilation from `tsup` to `tsdown`.
- b0c81cb: chore(deps-dev): upgrade oxlint, oxfmt, and vitest
- Updated dependencies [a397858]
- Updated dependencies [2c564b3]
- Updated dependencies [4185f15]
- Updated dependencies [33d54d0]
- Updated dependencies [efe80cb]
- Updated dependencies [b0c81cb]
- Updated dependencies [5e4d36b]
  - @readme/openapi-parser@11.0.0

## 39.0.1

### Patch Changes

- 2272363: Match HTTP security scheme names case-insensitively, so `scheme: Bearer` and `scheme: Basic` get the same auth handling as `bearer` and `basic`.

## 39.0.0

### Major Changes

- 189a03d: Reject malformed OpenAPI server URLs, including square brackets used as hostname placeholders, while preserving server variables, relative URLs, and IPv6 hosts.

  Defer URL validation for undeclared server variables that can be supplied by user data at runtime.

  Expose shared URL normalization and server-variable substitution from `@readme/openapi-parser/lib/urls` and reuse them in `oas` so validation and request generation follow the same matching and normalization rules. Preserve OAS user-specific variable overrides and the existing `oas/utils` regex export.

### Patch Changes

- b35621f: Resolve operation-level `$ref`s on webhooks and callbacks, and dereference `$ref` security schemes in HAR auth, so Try It no longer drops summaries, responses, or credentials.
- d46c10f: Exclude inline path-item and operation `servers` from root-server matching so `findOperation()` / `getOperation()` no longer bind those operations to the root host.
- a2a8fb7: test: cover query-method walks and $ref parameter defaults
- 4c28f57: Resolving quirks with some internal types not being publicly addressable.
- 8b1a83d: Keep Path Item `$ref`s on the live definition when enumerating paths or reading webhook summaries, and match percent-encoded URLs against OAS path keys so `findOperation()` / `getOperation()` no longer miss those operations.
- d138b0f: Response schemas now list a referenced enum's values when the `$ref` has its own `description`.
- Updated dependencies [b35621f]
- Updated dependencies [189a03d]
  - @readme/openapi-parser@10.0.0

## 38.7.0

### Minor Changes

- 6d30e86: Include operations under the OpenAPI 3.2 `query` field in `getPaths()` and the other path item walks.

## 38.6.1

### Patch Changes

- 8f313e5: resolve root-relative server URL matching in findOperation and splitVariables

## 38.6.0

### Minor Changes

- 42a653e: Add support for the `apply-endpoint-order` ReadMe extension (`x-readme.apply-endpoint-order`) for opting in to ordering API operation pages from their API definition.

### Patch Changes

- 8e9fb56: Preserve discriminator children discovered through `allOf` inheritance and their dependencies when reducing or pruning OpenAPI definitions.

## 38.5.3

### Patch Changes

- bb7a31d: Resolve property examples and defaults from the most specific JSON pointer first, so a nested property no longer picks up the value of a shallower property that shares its name.

## 38.5.2

### Patch Changes

- 4180d7c: Populate property examples from a schema-level `examples` array of objects
- 2a7dfeb: Retain Path Item `$ref` targets reached through `#/paths` and `#/webhooks` operation pointers, and keep security schemes whose names require JSON Pointer escaping, so reduce no longer emits dangling references.
  - @readme/openapi-parser@9.0.0

## 38.5.1

### Patch Changes

- f9c2553: Resolve Path Item `$ref`s when scoping `analyzeOperation()` / `analyzeWebhookOperation()` so `components.pathItems` operations no longer throw "operation not found".
- 9e0fe7d: Fix `analyzer()` gating the `webhooks` query on `xmlSchemas`, so requesting webhook analysis actually returns webhook results.
- 164d208: Resolve Path Item `$ref`s when matching URLs to operations and when collecting common parameters so `components.pathItems` and webhook Path Items no longer drop methods or parameters.
- b440535: Retain Path Items and webhooks targeted by `#/paths` and `#/webhooks` `$ref`s — including whole-item and path-level parameter pointers — so reduce/prune no longer emit dangling references. Field-level pointers also keep sibling container `$ref` targets.
- Updated dependencies [21732a2]
- Updated dependencies [3f27c3e]
- Updated dependencies [e3f4494]
- Updated dependencies [fcfb099]
  - @readme/openapi-parser@8.0.2

## 38.5.0

### Minor Changes

- a312286: Add support for the `apply-tag-changes` ReadMe extension (`x-readme.apply-tag-changes`) for opting in to moving existing API operation pages to match their tags within the current API category.

## 38.4.0

### Minor Changes

- 4b98e32: Add an `OpenAPIPruner` utility for removing selected tags, paths, operations, operation IDs, and webhooks while pruning unreachable components and tags. Add operation ID selection to `OpenAPIReducer`, including generated IDs for operations without an authored `operationId`. The shared transformer also retains operations discovered through cross-operation references and removes metadata from containers when all their operations are filtered.

### Patch Changes

- cab28e3: Escape regex metacharacters when matching incoming URLs against server URLs, and strip every hyphen from path parameter names so multi-hyphen parameters still match.
- Updated dependencies [1f9e9c7]
  - @readme/openapi-parser@8.0.1

## 38.3.1

### Patch Changes

- Updated dependencies [7c55763]
  - @readme/openapi-parser@8.0.0

## 38.3.0

### Minor Changes

- dc55d76: Honor a schema's own `description` when it's declared alongside an `allOf` `$ref`, rather than inheriting the referenced schema's description

## 38.2.0

### Patch Changes

- Updated dependencies [99be27e]
- Updated dependencies [ff467c3]
  - @readme/openapi-parser@7.0.0

## 38.1.2

### Patch Changes

- 0baa509: Upgrade `@apidevtools/json-schema-ref-parser` to v15, which is now ESM-only (bundled into our CJS build via `tsup`'s `noExternal`). Also worked around two upstream `isUnsafeUrl()` regressions that misclassified relative paths (`./foo.json`, `../foo.json`) as unsafe and bare IPv6 literals (`http://fe80::1`) as safe.

  As part of this, `oas`'s circular reference analyzer (`analyzeCircularRefs()`) now reports circular `$ref`s more completely, since the upstream library's `onCircular` callback now fires for every occurrence of a circular reference instead of missing some.

- Updated dependencies [0baa509]
  - @readme/openapi-parser@6.3.1

## 38.1.1

### Patch Changes

- 75c8c84: Preserve response schema descriptions on `allOf` enum references.
- f0592a5: Normalize server URLs after substituting server variable values.

## 38.1.0

### Minor Changes

- bdb4cfd: `findOperation()`, `findOperationWithoutMethod()`, `getOperation()` and `findOperationMatches()` now resolve URLs served by path-item and operation-level `servers`, following OpenAPI server precedence (operation, then path-item, then root). Paths without server overrides are matched against root servers exactly as before, and a cheap guard keeps lookups on root-only definitions fast.

### Patch Changes

- c3b6b30: Compiled `path-to-regexp` matchers for path templates are now cached across lookups, making repeated URL→operation resolution (`findOperation()`, `findOperationWithoutMethod()`, `getOperation()`) roughly 4-9x faster depending on definition size.
  - @readme/openapi-parser@6.3.0

## 38.0.1

### Patch Changes

- 676056e: Fix `validateExtension` rejecting `x-readme.status-url` as a boolean. The `status-url` extension was registered without a matching validator branch, so `validateExtensions()` fell through to the boolean check and threw `"x-readme.status-url" must be of type "Boolean"` for valid URL strings. It's now validated as a string.

## 38.0.0

### Major Changes

- c0a781d: Refactor `oas/analyzer` to support analyzing a single operation or webhook directly against a full API definition without needing to reduce it down first.

  Breaking changes:

  - `dereferencedFileSize` and `rawFileSize` are no longer supported.
  - `oas/analyzer` no longer exports individual query functions, instead you can supply your specific queries as an array of strings to the `analyzer` function.
  - The object that `oas/analyzer` returns has also been reshaped to no longer have a `general` and `openapi` top-level key, everything is now flattened out.

## 37.2.0

### Minor Changes

- fc54c1e: Add support for examples in $ref pointers

### Patch Changes

- @readme/openapi-parser@6.2.1

## 37.1.0

### Minor Changes

- 97a92d0: Add support for the `status-url` ReadMe extension (`x-readme.status-url`). This customer-declared health/status URL is surfaced to AI agents as the RFC 9727 `status` link relation in the project's `/.well-known/api-catalog`.

## 37.0.0

### Major Changes

- 47c78b3: Removing support for dereferencing from `oas` in a targeted effort to make the library build smaller in compiled browser environments. For folks who still need dereferencing capabilities we recommend using `@readme/openapi-parser`.

### Minor Changes

- 1f3cf1d: Add operation-aware server helpers that resolve OpenAPI servers from operation, path-item, and root-level definitions.

  Update HAR generation to construct request URLs from operation-aware servers.

### Patch Changes

- 1bca5ca: `getParametersAsJSONSchema()` no longer strips a custom `Authorization` header parameter when the operation has no applicable security scheme. `Accept` and `Content-Type` remain reserved (ReadMe computes them), but `Authorization` is only ignored when a security scheme already provides an auth affordance — otherwise dropping it silently removed the only way to authenticate the request (CX-3611).

## 36.0.3

### Patch Changes

- f814fae: Remove dependency on `memoizee`

## 36.0.2

### Patch Changes

- fc3e51d: Ignore reserved custom header parameters when generating JSON Schema for operations.

## 36.0.1

### Patch Changes

- bfac913: Support OAuth client credential defaults in `x-default` security schemes without treating them as access token defaults.

## 36.0.0

### Minor Changes

- bac9a76: Add support for `example` keyword with `$ref` pointers

## 34.1.0

### Minor Changes

- 2f9cae6: Add support for using `x-default` to prefill HTTP Basic auth credentials.

## 34.0.2

### Patch Changes

- 04497bc: Prefer schema-level examples before generating samples from composed schemas.
- cecc41f: chore(deps): bump remove-undefined-objects from 7.0.0 to 9.0.0
- Updated dependencies [7193d10]
  - @readme/openapi-parser@6.1.3

## 34.0.1

### Patch Changes

- 8e2c4f4: When an `allOf` merge throws on an irreconcilable nested conflict (eg. `properties.foo.type` being `array` in one branch and `object` in another), the previous fallback deleted the entire `allOf` and left the schema with no `type` or `properties` — leaving downstream renderers nothing to display. The fallback now does a best-effort shallow merge of each branch's `properties` (last branch wins on conflicting keys), unions `required`, and infers `type: object` when the result has properties, so consumers still see most of the schema's shape.

## 33.2.0

### Minor Changes

- b67d0ae: Adding support to `oas/analyzer` for detecting plain `$ref` pointer usage.

## 33.1.5

### Patch Changes

- f0efe36: Resolve nested `$ref` pointers in schema-level examples when generating response samples.

## 33.1.4

### Patch Changes

- 639c755: Fixed `hideReadOnlyProperties` and `hideWriteOnlyProperties` filtering for properties whose flag sits behind a bare `$ref` (a common OpenAPI 3.0 workaround, since the spec forbids those flags as siblings of `$ref`) or that are declared alongside an `allOf` on the same schema. In both cases the property's converted form became empty but was leaking through the merge as either a `$ref` pointer or an empty `{}` placeholder, fooling the deletion guard into preserving it.

## 33.1.3

### Patch Changes

- 4a2f23e: Isolate default lookup while traversing sibling schemas so inline object defaults from one property do not apply to siblings with matching nested property names.

## 33.0.0

### Major Changes

- 77182a7: getParameterAsJSONSchema returns based on content-type parameter

### Patch Changes

- b37f577: Preserve metadata siblings (e.g. `description`, `summary`) alongside `$ref` pointers on properties inside `allOf` branches so they survive merging instead of being silently dropped during inlining. Continues to strip the invalid `properties` sibling to keep the CX-3171 crash regression covered.
- 80a22cd: Deep-merge `allOf` branches when nested properties at the same path resolve through a chain of `$ref` schemas. Previously `inlinePropertyRefsForMerge` only inlined one ref level deep; if two branches reached the same property path through chained refs, the inner refs survived into `json-schema-merge-allof`, which silently kept only the first branch. Now `allOf` branches are scanned for conflicting property paths and refs along those paths are recursively inlined before merging. Non-conflicting refs are still preserved.
- Updated dependencies [4a1f41c]
  - @readme/openapi-parser@6.1.0

## 32.1.18

### Patch Changes

- 6867a30: Fixed `oneOf`/`anyOf` items being duplicated when a variant contains a deep `$ref` through an `allOf` path by inlining stale allOf-path refs before the `allOf` merge.

## 32.1.17

### Patch Changes

- 0008dcb: Fixed `allOf` merging silently dropping properties when two or more branches define the same nested property path with `$ref` leaf values by making `inlinePropertyRefsForMerge` recurse into nested object properties.

## 32.1.16

### Patch Changes

- bf07fe4: Fixed a crash when a schema contains a deep self-referencing `$ref` through an `allOf` (e.g. `#/components/schemas/Foo/allOf/1/properties/bar`) by sorting ref entries by path depth before merging into the root schema.

## 32.1.15

### Patch Changes

- c4e6015: Improved support for polymorphic schema payload matching during HAR generation.

## 32.1.13

### Patch Changes

- e67bb92: Fixing issues in JSON Schema generation where `$ref` pointers in subschemas weren't always preserved.
