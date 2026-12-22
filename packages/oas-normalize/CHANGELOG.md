# oas-normalize

## 20.0.1

### Patch Changes

- 7c26c0c: chore(deps): bump the minor-production-deps group with 2 updates
- Updated dependencies [83c4d3d]
  - @readme/openapi-parser@12.0.2

## 20.0.0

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

### Patch Changes

- Updated dependencies [3449a0f]
- Updated dependencies [9a76070]
  - @readme/openapi-parser@12.0.0

## 19.0.0

### Major Changes

- 33d54d0: Replace `openapi-types` with `@scalar/openapi-types`, adding support for OpenAPI 3.2 typings in the process.
- 5e4d36b: Dropping support for Node 20.

### Patch Changes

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

## 18.0.3

### Patch Changes

- Updated dependencies [b35621f]
- Updated dependencies [189a03d]
  - @readme/openapi-parser@10.0.0

## 18.0.2

### Patch Changes

- @readme/openapi-parser@9.0.0

## 18.0.1

### Patch Changes

- 3a39803: chore(deps): bump js-yaml from 4.3.1 to 5.4.1
- Updated dependencies [21732a2]
- Updated dependencies [3f27c3e]
- Updated dependencies [e3f4494]
- Updated dependencies [fcfb099]
  - @readme/openapi-parser@8.0.2

## 18.0.0

### Major Changes

- 7c55763: Drop orphaned `$id` keywords when bundling, dereferencing, or validating. A `$id` carried onto an inlined external schema re-scoped its sibling `#/…` pointers and made bundling throw a spurious "Missing $ref pointer" error, so we now discard `$id`s that no `$ref` targets while leaving legitimate reference anchors untouched.

### Patch Changes

- Updated dependencies [7c55763]
  - @readme/openapi-parser@8.0.0

## 17.0.1

### Patch Changes

- 55e44a6: Disable filesystem `$ref` resolution (including `file://`) by default to prevent local file disclosure from untrusted specs. `resolve.file: true` now correctly opts back into the stock file resolver, and `oas-normalize` always re-asserts this policy from `enablePaths` so `validate({ parser })` cannot re-enable it.
- Updated dependencies [55e44a6]
  - @readme/openapi-parser@7.0.1

## 17.0.0

### Major Changes

- 99be27e: Address issues in OpenAPI URL retrievals where it private IPs could be incorrectly accessed if specified.

### Patch Changes

- Updated dependencies [99be27e]
- Updated dependencies [ff467c3]
  - @readme/openapi-parser@7.0.0

## 16.1.2

### Patch Changes

- 9a5b788: chore(deps): bump js-yaml from 4.2.0 to 4.3.0

## 16.1.1

### Patch Changes

- e7c6158: Improved handling for when a URL to retrieve an API definition returns a non-200 HTTP status code or invalid JSON.

## 16.1.0

### Minor Changes

- 3a72608: Resolve an oversight in `oas-normalize` where it did not use `@readme/openapi-parser`'s HTTP fetching mechanisms, had its own, and could load private URLs.

### Patch Changes

- Updated dependencies [3a72608]
  - @readme/openapi-parser@6.2.0

## 16.0.5

### Patch Changes

- 7193d10: chore(deps): bump the minor-production-deps group with 3 updates
- Updated dependencies [7193d10]
  - @readme/openapi-parser@6.1.3
