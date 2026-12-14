---
"oas": patch
---

Fixes `oas/pruner` and `oas/reducer` removing the security schemes and tags that are used by the operations within a callback. This covers a callback that is written inline on an operation that remains and one in `components.callbacks` that remains, including the callbacks of the operations within them.
