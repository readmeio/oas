---
"@readme/openapi-parser": major
"oas-normalize": major
---

Confine filesystem `$ref` resolution to a root directory.

`resolve.file: true` and `oas-normalize`'s `enablePaths: true` no longer grant access to the whole filesystem. Absolute paths, `file://` URLs, relative paths, and symlinks that leave the root are rejected. A symlink whose target stays inside the root is followed. Pass `resolve.fileRoot` or `pathsRoot` to choose the directory. When the API source is a local file and no root is given, the file's directory is the root. Inline schemas must set a root before any filesystem `$ref` is read. `validate({ parser })` cannot widen `oas-normalize`'s root, and `oas-normalize` throws when `parser.resolve.fileRoot` or `parser.resolve.fileBase` is passed to its constructor. An API source that is itself a symlink is read from its target, and the target's directory becomes the default root. `oas-normalize` now requires Node 22.19 or newer, matching `@readme/openapi-parser`.
