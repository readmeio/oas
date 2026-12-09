import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { bundle, dereference } from '../../../src/index.js';

/**
 * Locks the `@apidevtools/json-schema-ref-parser` 16.1.0 bundling fixes:
 * sibling keywords on a shared target stay with the `$ref` that declared them, and
 * `$ref`s nested in those siblings resolve from the referring file after the bundle moves.
 */
const dirs: string[] = [];

function tempDir(prefix: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

function writeJson(dir: string, relativeFile: string, value: unknown) {
  const file = path.join(dir, relativeFile);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
  return file;
}

function openapi(schemas: Record<string, unknown>) {
  return {
    openapi: '3.1.0',
    info: { title: 'extended refs', version: '1.0.0' },
    paths: {},
    components: { schemas },
  };
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

/**
 * Bundle `rootPath`, delete the fixture so leftover external paths cannot resolve, and
 * dereference the bundle from a directory that has no sibling files.
 *
 * `fileRoot` is the whole fixture because some fixtures `$ref` up out of the root file's directory
 * (`../shared/model.json`), which the default root, that directory, would refuse.
 */
async function dereferenceBundleElsewhere(fixtureDir: string, rootPath: string) {
  const bundled = await bundle(rootPath, { resolve: { fileRoot: fixtureDir } });
  fs.rmSync(fixtureDir, { recursive: true, force: true });
  const movedPath = writeJson(tempDir('oas-bundle-moved-'), 'bundle.json', bundled);
  return dereference(movedPath);
}

describe('bundling extended $refs', () => {
  it('should keep each sibling keyword on the $ref that declared it', async () => {
    const fixtureDir = tempDir('oas-shared-ref-');
    const rootPath = writeJson(
      fixtureDir,
      'root.json',
      openapi({
        A: { $ref: 'a.json' },
        B: { $ref: 'b.json' },
      }),
    );
    writeJson(fixtureDir, 'a.json', {
      type: 'object',
      properties: { status: { $ref: 'status.json', description: 'A status' } },
    });
    writeJson(fixtureDir, 'b.json', {
      type: 'object',
      properties: { status: { $ref: 'status.json', nullable: true } },
    });
    writeJson(fixtureDir, 'status.json', { type: 'string' });

    const api = await dereferenceBundleElsewhere(fixtureDir, rootPath);

    expect(api.components.schemas.A).toStrictEqual({
      type: 'object',
      properties: { status: { type: 'string', description: 'A status' } },
    });
    expect(api.components.schemas.B).toStrictEqual({
      type: 'object',
      properties: { status: { type: 'string', nullable: true } },
    });
  });

  it('should not aim a sub-path $ref at a property an extended $ref overrides', async () => {
    const fixtureDir = tempDir('oas-override-ref-');
    const rootPath = writeJson(
      fixtureDir,
      'root.json',
      openapi({
        Person: { $ref: 'person.json', properties: { name: { description: 'A name' } } },
        Name: { $ref: 'person.json#/properties/name' },
      }),
    );
    writeJson(fixtureDir, 'person.json', {
      type: 'object',
      properties: { name: { type: 'string' } },
    });

    const api = await dereferenceBundleElsewhere(fixtureDir, rootPath);

    expect(api.components.schemas.Person).toStrictEqual({
      type: 'object',
      properties: { name: { type: 'string', description: 'A name' } },
    });
    expect(api.components.schemas.Name).toStrictEqual({ type: 'string' });
  });

  it('should still point a sub-path $ref at a property the extended $ref leaves alone', async () => {
    const fixtureDir = tempDir('oas-remap-ref-');
    const rootPath = writeJson(
      fixtureDir,
      'root.json',
      openapi({
        Person: { $ref: 'person.json', description: 'A person' },
        Name: { $ref: 'person.json#/properties/name' },
      }),
    );
    writeJson(fixtureDir, 'person.json', {
      type: 'object',
      properties: { name: { type: 'string' } },
    });

    const bundled = await bundle(rootPath);

    expect(bundled.components.schemas.Name).toStrictEqual({
      $ref: '#/components/schemas/Person/properties/name',
    });

    fs.rmSync(fixtureDir, { recursive: true, force: true });
    const movedPath = writeJson(tempDir('oas-bundle-moved-'), 'bundle.json', bundled);
    const api = await dereference(movedPath);

    expect(api.components.schemas.Person).toStrictEqual({
      type: 'object',
      description: 'A person',
      properties: { name: { type: 'string' } },
    });
    expect(api.components.schemas.Name).toStrictEqual({ type: 'string' });
  });

  it('should resolve a $ref nested in a sibling from the file that contains it', async () => {
    const fixtureDir = tempDir('oas-nested-sibling-');
    const rootPath = writeJson(
      fixtureDir,
      'start/root.json',
      openapi({
        A: {
          $ref: '../shared/model.json',
          properties: {
            first: { $ref: 'child.json' },
            second: { $ref: 'child.json' },
          },
        },
        B: { $ref: '../shared/model.json', description: 'only on B' },
      }),
    );
    writeJson(fixtureDir, 'shared/model.json', {
      properties: { inherited: { $ref: 'child.json' } },
    });
    writeJson(fixtureDir, 'shared/child.json', { const: 'target' });
    writeJson(fixtureDir, 'start/child.json', { const: 'caller' });

    const api = await dereferenceBundleElsewhere(fixtureDir, rootPath);

    expect(api.components.schemas.A).toStrictEqual({
      properties: {
        inherited: { const: 'target' },
        first: { const: 'caller' },
        second: { const: 'caller' },
      },
    });
    expect(api.components.schemas.B).toStrictEqual({
      description: 'only on B',
      properties: { inherited: { const: 'target' } },
    });
  });

  it('should keep a nested $ref aimed at the wrapper that declared it', async () => {
    const fixtureDir = tempDir('oas-indirect-sibling-');
    const rootPath = writeJson(
      fixtureDir,
      'start/root.json',
      openapi({
        A: { $ref: '../wrapper/record.json', description: 'only on A' },
        Original: { $ref: '../wrapper/record.json' },
      }),
    );
    writeJson(fixtureDir, 'wrapper/record.json', {
      $ref: '../base/record.json',
      properties: { authored: { $ref: 'child.json' } },
    });
    writeJson(fixtureDir, 'wrapper/child.json', { const: 'wrapper' });
    writeJson(fixtureDir, 'base/record.json', {
      properties: { inherited: { $ref: 'child.json' } },
    });
    writeJson(fixtureDir, 'base/child.json', { const: 'base' });

    const api = await dereferenceBundleElsewhere(fixtureDir, rootPath);
    const properties = {
      authored: { const: 'wrapper' },
      inherited: { const: 'base' },
    };

    expect(api.components.schemas.A).toStrictEqual({ description: 'only on A', properties });
    expect(api.components.schemas.Original).toStrictEqual({ properties });
  });
});
