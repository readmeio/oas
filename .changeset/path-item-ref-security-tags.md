---
"oas": patch
---

Fix `oas/pruner` and `oas/reducer` removing the security schemes and tags that are used by operations behind a Path Item `$ref`. When a path, webhook, or callback was a `$ref` to a Path Item, such as `#/components/pathItems/pets`, the operations on that Path Item were retained but the security schemes that they require and the tags that they have were removed as unused.
