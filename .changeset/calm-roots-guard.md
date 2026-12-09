---
"@readme/openapi-parser": major
"oas-normalize": major
---

Filesystem `$ref`s are now limited to a root directory. Previously `resolve.file: true` (and `enablePaths: true` in `oas-normalize`) let a `$ref` read any file on disk.

- Set the root with `resolve.fileRoot`, or with the new `pathsRoot` option in `oas-normalize`. If the API definition is a local file and no root is set, the file's directory is used.
- An inline definition, string, buffer or URL can't read local files until a root is set. For an inline definition, `resolve.fileBase` sets the file that relative `$ref`s resolve from. It requires `resolve.fileRoot` and has to be inside it.
- A `$ref` that points outside the root is rejected. That includes absolute paths, `file://` URLs, `../` and symlinks. A symlink whose target is inside the root still works.
- If the path to the API definition file goes through a symlink, the file is read from its target and relative `$ref`s resolve from the target's directory. `$ref` error messages show the target's path too: a missing `./pet.json` next to `link/api.json` is now reported as `real/pet.json`, not `link/pet.json`.
- A rejected `$ref` throws a `ResolverError` with `ioErrorCode` set to `'EOUTSIDEROOT'`.
- `readFileInsideRoot()` and `OUTSIDE_ROOT_ERROR_CODE` are exported from `@readme/openapi-parser/lib/files`.
- `oas-normalize` throws if `parser.resolve.fileRoot` or `parser.resolve.fileBase` is passed to its constructor; use `pathsRoot` instead. `validate({ parser })` rejects them with the same error.
- `oas-normalize` now requires Node 22.19 or newer.

The root protects against untrusted `$ref`s in an API definition. It doesn't protect against another process changing files inside the root while they're being read, so don't use a directory that untrusted users can write to.
