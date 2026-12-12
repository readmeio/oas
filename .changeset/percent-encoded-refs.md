---
"oas": patch
---

Fix `oas/pruner` and `oas/reducer` not recognizing percent-encoded `$ref` pointers, such as `#/paths/~1pets~1%7Bid%7D/get`. A path, webhook, or component that was only referenced through one could be removed, leaving the `$ref` unresolvable. The pruner now refuses those removals as it does for any other `$ref`, and both retain the components.
