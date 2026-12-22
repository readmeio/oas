---
"@readme/oas-to-har": patch
---

Fix `multipart/form-data` objects losing their field name when their `encoding` has a JSON `contentType`. A `metadata` object encoded as `application/json` was sent as one form field per property (`title=...`) instead of a single `metadata` field containing JSON.
