---
"oas": patch
---

Fix `oas/pruner` and `oas/reducer` removing things that are still in use, or failing, on some OpenAPI definitions:

- A tag that an OpenAPI 3.2 tag still in use names as its `parent` is retained.
- A security scheme that an OpenAPI 3.2 security requirement identifies by URI, such as `#/components/securitySchemes/petAuth`, is retained.
- A schema that a discriminator names in `mapping`, or in an OpenAPI 3.2 `defaultMapping`, is retained.
- A `$ref` that addresses the definition through its OpenAPI 3.2 `$self` URI is treated like a local `$ref`.
- A `$ref` to another document, or to a `$anchor`, no longer throws `Invalid JSON pointer`. It is left as it is.
- Removing every webhook from a definition that has no `paths` leaves an empty `webhooks` object, rather than a definition with neither `paths` nor `webhooks`.
