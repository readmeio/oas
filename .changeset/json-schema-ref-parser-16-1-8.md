---
"@readme/openapi-parser": patch
---

Upgrade `@apidevtools/json-schema-ref-parser` to 16.1.8. In-memory schemas no longer throw `Buffer is not defined` in browsers. Circular self-`$ref`s keep their original target instead of being rewritten to the first inlined path.
