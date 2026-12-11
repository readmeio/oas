---
"oas": minor
---

Add `Oas.removePath()`, `Oas.removeOperation()`, and `Oas.removeWebhook()` for removing a path, an operation, or a webhook from an API definition. `removeWebhook()` removes a single webhook operation when it is given an HTTP method. Operations in an OpenAPI 3.2 `additionalOperations` map can be removed by their method (`COPY`), and removing the last one also removes the map.

When a path or webhook is a Path Item `$ref`, an operation is removed from the Path Item it references, so it is removed everywhere that Path Item is used. Operations declared next to a `$ref` are never removed.

Each method modifies the definition in place and returns whether anything was removed. `Oas.getDefinition()` returns the modified definition. Components and tags that are no longer used are left in place; `oas/pruner` removes those. A `$ref` or link elsewhere in the definition that points at what was removed is not updated and will no longer resolve.
