// oxlint-disable import/no-dynamic-require, typescript/consistent-type-imports
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const distDir = path.join(import.meta.dirname, '../dist');

/**
 * `path-to-regexp` v9 is ESM-only. Our CJS build relies on tsdown's `deps.alwaysBundle` to
 * bundle it; without that, `require('oas')` would try to `require()` an ESM package and blow
 * up. These tests load the real `dist/*.cjs` output (built via `pretest`) to catch that
 * regression.
 */
describe('CJS build', () => {
  it('should not leave path-to-regexp as an external require()', () => {
    const cjsFiles = fs
      .readdirSync(distDir, { recursive: true })
      .filter((name): name is string => typeof name === 'string' && name.endsWith('.cjs'))
      .map(name => path.join(distDir, name));

    expect(cjsFiles.length).toBeGreaterThan(0);

    for (const file of cjsFiles) {
      const source = fs.readFileSync(file, 'utf8');

      // oxlint-disable-next-line vitest/valid-expect -- false positive, `expect()` supports a second argument
      expect(source, path.relative(distDir, file)).not.toMatch(/require\(["']path-to-regexp["']\)/);
    }
  });

  it('should load and match an operation from the main entry', () => {
    const Oas = require(path.join(distDir, 'index.cjs')) as typeof import('../src/index.js').default;

    const oas = new Oas({
      openapi: '3.0.0',
      info: { title: 'CJS smoke', version: '1.0.0' },
      servers: [{ url: 'https://api.example.com' }],
      paths: {
        '/pets/{id}': {
          get: { responses: { 200: { description: 'OK' } } },
        },
      },
    });

    expect(oas.findOperation('https://api.example.com/pets/123', 'get')?.url).toMatchObject({
      path: '/pets/:id',
      method: 'GET',
      slugs: { ':id': '123' },
    });
  });
});
