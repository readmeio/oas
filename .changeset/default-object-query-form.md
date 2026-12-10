---
"@readme/oas-to-har": patch
---

Fix serialization of object query parameters when `style` and `explode` are omitted. Each object property now becomes its own query parameter, matching OpenAPI's default `form` style with `explode: true`.
