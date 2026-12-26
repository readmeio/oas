---
"@readme/oas-to-har": patch
---

Path parameters with array or object values and no explicit `style` are now serialized with the default `simple` style. Arrays had their commas percent-encoded, and objects became `[object Object]`. With JSON `content`, these values are now sent as JSON.
