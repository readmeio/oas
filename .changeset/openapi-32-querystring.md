---
"oas": minor
"@readme/oas-to-har": minor
"@readme/oas-to-snippet": minor
---

Support OpenAPI 3.2 `querystring` parameters whose content is `application/x-www-form-urlencoded`. `getParametersAsJSONSchema()` uses the content schema as the query object, and HAR generation writes each property of the supplied query values as its own query parameter (arrays repeat their key, objects are JSON-encoded). Other `querystring` media types, and `querystring` in OpenAPI 3.0 and 3.1, are ignored. Adds `findFormQuerystringParameter()` to `oas/utils`.
