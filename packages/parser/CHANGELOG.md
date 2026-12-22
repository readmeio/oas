# @readme/openapi-parser

## 12.0.3

### Patch Changes

- cb89314: Allow `x-*` extensions under `paths` without validating their contents as Path Items.

## 12.0.2

### Patch Changes

- 83c4d3d: Upgrade `@apidevtools/json-schema-ref-parser` to 16.1.8. In-memory schemas no longer throw `Buffer is not defined` in browsers. Circular self-`$ref`s keep their original target instead of being rewritten to the first inlined path.

## 12.0.1

### Patch Changes

- 3ee8c09: Allow `@readme/openapi-parser` to be bundled for browsers without extra configuration. Node builtins pulled in by `@apidevtools/json-schema-ref-parser` (`fs`, `http`, `https`, `stream`, `stream/promises`, `zlib`, `dns/promises`) are now marked as browser stubs.

## 12.0.0

### Major Changes

- 3449a0f: Filesystem `$ref`s are now limited to a root directory. Previously `resolve.file: true` (and `enablePaths: true` in `oas-normalize`) let a `$ref` read any file on disk.
  
  - Set the root with `resolve.fileRoot`, or with the new `pathsRoot` option in `oas-normalize`. If the API definition is a local file and no root is set, the file's directory is used.
  - An inline definition, string, buffer or URL can't read local files until a root is set. For an inline definition, `resolve.fileBase` sets the file that relative `$ref`s resolve from. It requires `resolve.fileRoot` and has to be inside it.
  - A `$ref` that points outside the root is rejected. That includes absolute paths, `file://` URLs, `../` and symlinks. A symlink whose target is inside the root still works.
  - If the path to the API definition file goes through a symlink, the file is read from its target and relative `$ref`s resolve from the target's directory. `$ref` error messages show the target's path too: a missing `./pet.json` next to `link/api.json` is now reported as `real/pet.json`, not `link/pet.json`.
  - A rejected `$ref` throws a `ResolverError` with `ioErrorCode` set to `'EOUTSIDEROOT'`.
  - `readFileInsideRoot()` and `OUTSIDE_ROOT_ERROR_CODE` are exported from `@readme/openapi-parser/lib/files`.
  - `oas-normalize` throws if `parser.resolve.fileRoot` or `parser.resolve.fileBase` is passed to its constructor; use `pathsRoot` instead. `validate({ parser })` rejects them with the same error.
  - `oas-normalize` now requires Node 22.19 or newer.
  
  The root protects against untrusted `$ref`s in an API definition. It doesn't protect against another process changing files inside the root while they're being read, so don't use a directory that untrusted users can write to.

### Minor Changes

- 9a76070: Upgrade `@apidevtools/json-schema-ref-parser` to 16.1.1.

## 11.0.0

### Major Changes

- 2c564b3: Add support for parsing and validating OpenAPI 3.2 API definitions.

  `getPaths()` and `getWebhooks()` include operations declared in an `additionalOperations` map.

  Alongside schema validation against the OpenAPI 3.2 JSON Schema this adds specification checks for `additionalOperations` (keys must not duplicate a fixed HTTP method field), `querystring` parameters (only one per operation, and not alongside `query` parameters -- including those inherited from the path item), the `deviceAuthorization` OAuth 2 flow, `oauth2MetadataUrl`, and the relaxed `paths` / `webhooks` / `components` requirement. `isOpenAPI32()` identifies these definitions. OpenAPI 3.2 TypeScript types come from `@scalar/openapi-types`.

- 33d54d0: Replace `openapi-types` with `@scalar/openapi-types`, adding support for OpenAPI 3.2 typings in the process.
- 5e4d36b: Dropping support for Node 20.

### Minor Changes

- a397858: Upgrade `@apidevtools/json-schema-ref-parser` to 16.0.8. When bundling, a `$ref` that repeats inside an external file with its own `$id` no longer points at the local path of the root file, so the bundle resolves after it is moved or uploaded. Node.js 22.19.0 or newer is now required.

### Patch Changes

- 4185f15: chore(deps): bump the minor-production-deps group with 5 updates
- efe80cb: Moving TS compilation from `tsup` to `tsdown`.
- b0c81cb: chore(deps-dev): upgrade oxlint, oxfmt, and vitest
- Updated dependencies [efe80cb]
- Updated dependencies [b0c81cb]
- Updated dependencies [5e4d36b]
  - @readme/openapi-schemas@5.0.0

## 10.0.0

### Major Changes

- 189a03d: Reject malformed OpenAPI server URLs, including square brackets used as hostname placeholders, while preserving server variables, relative URLs, and IPv6 hosts.

  Defer URL validation for undeclared server variables that can be supplied by user data at runtime.

  Expose shared URL normalization and server-variable substitution from `@readme/openapi-parser/lib/urls` and reuse them in `oas` so validation and request generation follow the same matching and normalization rules. Preserve OAS user-specific variable overrides and the existing `oas/utils` regex export.

### Patch Changes

- b35621f: Stop `validate()` from throwing when an OAS 3.1 boolean JSON Schema (`true` / `false`) is inlined by dereference.

## 9.1.0

### Minor Changes

- afdf236: Validating a large API definition with schema errors no longer exhausts the heap: code frames are skipped for definitions of 5,000,000 characters or more (also when the definition exceeds the maximum string length), and the new `validate.errors.codeFrames` option disables them for any definition. Reducing Ajv errors is now linear instead of quadratic, and no longer drops errors of sibling paths that share a prefix (eg. `/parameters/1` and `/parameters/10`).

## 9.0.0

## 8.0.2

### Patch Changes

- 21732a2: chore(deps): bump @vitest/expect from 4.1.10 to 4.1.11 in the minor-production-deps group
- 3f27c3e: Keep `$id` keywords that scope local fragment `$ref`s (`#`, `#/$defs/…`) so recursive and `$defs` schemas are not re-aimed at the document root.
- e3f4494: Ignore document-root JSON Pointer `$ref`s when deciding whether an `$id` is a live target, so leftover `$id`s that collide with `#/components/…` or `#/paths/…` pointers are stripped instead of breaking resolution.
- fcfb099: Strip orphaned `$id` keywords before bundling, validating, and dereferencing file-path and URL sources, not only inline objects.

## 8.0.1

### Patch Changes

- 1f9e9c7: Fix relative `servers` on webhook path items and operations when an OpenAPI document is loaded from an HTTP(S) URL, and preserve a non-default source port when rewriting those URLs.

## 8.0.0

### Major Changes

- 7c55763: Drop orphaned `$id` keywords when bundling, dereferencing, or validating. A `$id` carried onto an inlined external schema re-scoped its sibling `#/…` pointers and made bundling throw a spurious "Missing $ref pointer" error, so we now discard `$id`s that no `$ref` targets while leaving legitimate reference anchors untouched.

## 7.0.1

### Patch Changes

- 55e44a6: Disable filesystem `$ref` resolution (including `file://`) by default to prevent local file disclosure from untrusted specs. `resolve.file: true` now correctly opts back into the stock file resolver, and `oas-normalize` always re-asserts this policy from `enablePaths` so `validate({ parser })` cannot re-enable it.

## 7.0.0

### Major Changes

- 99be27e: Address issues in OpenAPI URL retrievals where it private IPs could be incorrectly accessed if specified.

### Patch Changes

- ff467c3: `@readme/oas-to-snippet` gets support for generating "Agent Prompt" code snippets, and also a few minor dependencies were upgraded.

## 6.3.1

### Patch Changes

- 0baa509: Upgrade `@apidevtools/json-schema-ref-parser` to v15, which is now ESM-only (bundled into our CJS build via `tsup`'s `noExternal`). Also worked around two upstream `isUnsafeUrl()` regressions that misclassified relative paths (`./foo.json`, `../foo.json`) as unsafe and bare IPv6 literals (`http://fe80::1`) as safe.

  As part of this, `oas`'s circular reference analyzer (`analyzeCircularRefs()`) now reports circular `$ref`s more completely, since the upstream library's `onCircular` callback now fires for every occurrence of a circular reference instead of missing some.

## 6.3.0

## 6.2.1

### Patch Changes

- Updated dependencies [7c4b3e3]
  - @readme/openapi-schemas@4.0.0

## 6.2.0

### Minor Changes

- 3a72608: Resolve an oversight in `oas-normalize` where it did not use `@readme/openapi-parser`'s HTTP fetching mechanisms, had its own, and could load private URLs.

## 6.1.3

### Patch Changes

- 7193d10: chore(deps): bump the minor-production-deps group with 3 updates

## 6.1.2

### Patch Changes

- 94c4684: chore(deps): updating `fast-uri` to the latest release

## 6.1.1

### Patch Changes

- 6440d65: chore(deps): bump the minor-production-deps group with 3 updates

## 6.1.0

### Minor Changes

- 4a1f41c: Added pre-AJV validation for quirky security schemes. Surfaces clear, targeted errors (missing `type`, cross-type contamination, invalid `apiKey.in`, empty `oauth2.flows`, Swagger 2.0 ↔ OAS 3.x type confusion) instead of AJV's noisy `oneOf` failures, configurable via the new `invalid-security-scheme-properties` rule.
