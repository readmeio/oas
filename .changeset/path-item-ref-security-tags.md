---
"oas": patch
---

Fix `oas/pruner` and `oas/reducer` removing the security schemes and tags that are used by operations behind a Path Item `$ref`. When a path, webhook, or callback was a `$ref` to a Path Item, such as `#/components/pathItems/pets`, the operations on that Path Item were retained but the security schemes that they require and the tags that they have were removed as unused.

A security scheme that is a `$ref` to another security scheme also keeps its target when the operation that requires it is behind a Path Item `$ref`, or is only retained by the reducer because it is referenced.
