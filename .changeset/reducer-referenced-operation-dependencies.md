---
"oas": patch
---

Fix `oas/reducer` removing the components that are used by an operation it retains only because a selected operation references it. Reducing to an operation that has a `$ref` into `POST /pets` kept `POST /pets` but removed, for example, the schema that its request body references. Everything that those operations use is now retained, including when they reference further operations in turn.
