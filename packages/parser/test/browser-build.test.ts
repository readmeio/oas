import type { APIDocument, ParserOptions, ValidationResult } from '../src/types.js';

import fs from 'node:fs';
import path from 'node:path';

import * as esbuild from 'esbuild';
import { describe, expect, it } from 'vitest';

type Validate = (api: APIDocument | string, options?: ParserOptions) => Promise<ValidationResult>;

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

  /**
   * `@apidevtools/json-schema-ref-parser` 16.1.1 called `!Buffer.isBuffer(result)` while parsing
   * in-memory schemas. Browsers have no `Buffer`, so `validate()` threw. 16.1.4 guards that check.
   * The dependency is bundled, so dist must be rebuilt with that version — installing a newer copy
   * of the package is not enough.
   */
  it('should not use unguarded Buffer.isBuffer checks in dist', () => {
    const distDir = path.join(import.meta.dirname, '../dist');
    const files = fs
      .readdirSync(distDir, { recursive: true })
      .filter((name): name is string => typeof name === 'string' && /\.[cm]?js$/.test(name))
      .map(name => path.join(distDir, name));

    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');

      // oxlint-disable-next-line vitest/valid-expect -- false positive, `expect()` supports a second argument
      expect(source, path.relative(distDir, file)).not.toMatch(/!Buffer\.isBuffer/);
    }
  });

  it('should validate an inline schema in a browser bundle without Buffer', async () => {
    const result = await esbuild.build({
      absWorkingDir: path.join(import.meta.dirname, '..'),
      stdin: {
        contents: "export { validate } from '@readme/openapi-parser';\n",
        resolveDir: path.join(import.meta.dirname, '..'),
        sourcefile: 'browser-validate-entry.js',
      },
      bundle: true,
      format: 'iife',
      globalName: 'openapiParser',
      platform: 'browser',
      write: false,
      logLimit: 0,
      logLevel: 'silent',
    });

    expect(result.errors).toStrictEqual([]);
    expect(result.outputFiles).toHaveLength(1);
    expect(result.outputFiles[0].text).not.toMatch(/!Buffer\.isBuffer/);

    const vm = await import('node:vm');
    const context = vm.createContext({
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      queueMicrotask,
      URL,
      URLSearchParams,
      TextEncoder,
      TextDecoder,
      AbortController,
      AbortSignal,
      ArrayBuffer,
      Uint8Array,
    });

    vm.runInContext(result.outputFiles[0].text, context);
    const { validate } = (context as { openapiParser: { validate: Validate } }).openapiParser;

    // The same inline document that used to throw `Buffer is not defined` in a worker.
    await expect(
      validate({
        openapi: '3.1.0',
        info: { title: 't', version: '1' },
        paths: {},
      }),
    ).resolves.toMatchObject({
      valid: false,
      errors: [{ message: expect.stringContaining('paths') }],
    });

    await expect(
      validate({
        openapi: '3.1.0',
        info: { title: 't', version: '1' },
        paths: {
          '/ping': {
            get: {
              responses: {
                '200': { description: 'ok' },
              },
            },
          },
        },
      }),
    ).resolves.toMatchObject({ valid: true });
  });
});
