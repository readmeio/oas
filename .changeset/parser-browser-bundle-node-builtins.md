---
"@readme/openapi-parser": patch
---

Allow `@readme/openapi-parser` to be bundled for browsers without extra configuration. Node builtins pulled in by `@apidevtools/json-schema-ref-parser` (`fs`, `http`, `https`, `stream`, `stream/promises`, `zlib`, `dns/promises`) are now marked as browser stubs.
