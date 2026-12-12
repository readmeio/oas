---
"oas": patch
---

Fix `oas/pruner` and `oas/reducer` removing components that are still in use by an operation declared next to a Path Item `$ref`. Those operations are never removed, because a referenced Path Item is retained intact, but when a filter selected one of them the components and tags it uses were removed.
