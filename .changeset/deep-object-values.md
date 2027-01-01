---
"@readme/oas-to-har": patch
---

Fix empty strings in `deepObject` parameters and nested multipart objects being sent as `null`, and `deepObject` values being cut off at `&` or `=` when they are already encoded or the parameter has `allowReserved`.
