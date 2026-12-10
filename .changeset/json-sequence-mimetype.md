---
"oas": minor
"@readme/oas-to-har": minor
"@readme/oas-to-snippet": minor
---

Add `matchesMimeType.jsonSequence()` for OpenAPI 3.2 sequential JSON media types: `application/jsonl`, `application/x-ndjson`, `application/json-seq`, and the `+jsonl` and `+json-seq` suffixes. Parameters such as `; charset=utf-8` are ignored, and the comparison is case-insensitive. These types stay out of `matchesMimeType.json()`, because a sequence has to be split into records before each one is parsed.
