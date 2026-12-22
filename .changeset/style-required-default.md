---
"@readme/oas-to-har": patch
---

Fix the schema `default` of a required parameter being ignored when the parameter has an explicit `style`. `style: form` is already the default for query parameters, but writing it out in the API definition removed the parameter from the request.
