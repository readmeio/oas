---
"oas": patch
---

Fix two cases where `oas/pruner` and `oas/reducer` could return a definition with a `$ref` that no longer resolves:

- Percent-encoded `$ref` pointers, such as `#/paths/~1pets~1%7Bid%7D/get`, were not recognized. A path, webhook, or component that was only referenced through one could be removed. The pruner now refuses those removals as it does for any other `$ref`, and both retain the components.
- Components and tags used by an operation declared next to a Path Item `$ref` were removed when a filter selected that operation, even though the operation itself is never removed because a referenced Path Item is retained intact.
