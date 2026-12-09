---
"@readme/openapi-parser": minor
---

Upgrade `@apidevtools/json-schema-ref-parser` to 16.1.1.

Bundling keeps sibling keywords (`description`, `nullable`, and similar) on the `$ref` that declared them when several references share a target, instead of rewriting one extended `$ref` so it points at another. A `$ref` into a property that an extended `$ref` overrides stays aimed at the original target.

`$ref`s nested inside those sibling properties resolve from the document that contains them, so a bundle still points at the caller's files after it is moved or uploaded.

A local file `$ref` is checked against the document that refers to it before a file already loaded for a different document is reused.
