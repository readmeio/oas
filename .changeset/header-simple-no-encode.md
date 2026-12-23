---
"@readme/oas-to-har": patch
---

Do not percent-encode schema-based header parameters, and omit empty objects, empty array items, and `undefined` object members from `simple` header serialization. URI percent-encoding was never intended for headers.
