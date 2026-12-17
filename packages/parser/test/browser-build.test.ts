import fs from 'node:fs';
import path from 'node:path';

import * as esbuild from 'esbuild';
import { describe, expect, it } from 'vitest';

/**
 * Node builtins that `@apidevtools/json-schema-ref-parser` loads lazily. tsdown inlines those
 * dynamic imports into `dist`, so browser bundlers see `import("http")` etc. and fail unless the
 * package maps them to empty stubs.
 */
const NODE_BUILTINS = ['dns/promises', 'fs', 'http', 'https', 'stream', 'stream/promises', 'zlib'] as const;

const pkg = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../package.json'), 'utf8')) as {
  browser?: Record<string, unknown>;
};

describe('browser build', () => {
  it('should stub Node builtins in the browser field', () => {
    expect(pkg.browser).toStrictEqual(Object.fromEntries(NODE_BUILTINS.map(name => [name, false])));
  });

  it('should bundle for browsers with esbuild without extra configuration', async () => {
    const result = await esbuild.build({
      absWorkingDir: path.join(import.meta.dirname, '..'),
      stdin: {
        contents: "import { validate } from '@readme/openapi-parser'; console.log(validate);\n",
        resolveDir: path.join(import.meta.dirname, '..'),
        sourcefile: 'browser-build-entry.js',
      },
      bundle: true,
      platform: 'browser',
      write: false,
      logLimit: 0,
      logLevel: 'silent',
    });

    expect(result.errors).toStrictEqual([]);
    expect(result.outputFiles).toHaveLength(1);
  });
});
