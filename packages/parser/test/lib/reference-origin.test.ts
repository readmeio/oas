import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import nock from 'nock';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { dereference } from '../../src/index.js';

const { dnsLookup } = vi.hoisted(() => ({
  dnsLookup: vi.fn<() => Promise<{ address: string; family: number }[]>>(() =>
    Promise.resolve([{ address: '93.184.216.34', family: 4 }]),
  ),
}));

// `safeUrlResolver` looks the host up before downloading. Pin that lookup so the test does not
// depend on public DNS, and so the address stays a public one the resolver will allow.
vi.mock(import('node:dns/promises'), async importOriginal => {
  const actual = await importOriginal();
  return {
    ...actual,
    lookup: dnsLookup as unknown as typeof actual.lookup,
    default: {
      ...actual.default,
      lookup: dnsLookup as unknown as typeof actual.lookup,
    },
  };
});

/**
 * Locks the `@apidevtools/json-schema-ref-parser` 16.1.0 rule that a `file:` reference is checked
 * against the document that contains it, including when that file is already cached.
 */
const dirs: string[] = [];

function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oas-ref-origin-'));
  dirs.push(dir);
  return dir;
}

function writeJson(dir: string, relativeFile: string, value: unknown) {
  const file = path.join(dir, relativeFile);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
  return file;
}

afterEach(() => {
  nock.cleanAll();
  for (const dir of dirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('reference document origin', () => {
  it('should refuse a local file to a remote schema that did not load it', async () => {
    const fixtureDir = tempDir();
    const secretPath = writeJson(fixtureDir, 'secret.json', { type: 'string', const: 'local-only' });
    const secretUrl = pathToFileURL(secretPath).href;
    const rootPath = writeJson(fixtureDir, 'root.json', {
      openapi: '3.1.0',
      info: { title: 'referrer', version: '1.0.0' },
      paths: {},
      components: {
        schemas: {
          Local: { $ref: 'secret.json' },
          Remote: { $ref: 'https://example.com/remote.json' },
        },
      },
    });

    nock('https://example.com')
      .get('/remote.json')
      .reply(200, {
        type: 'object',
        properties: { stolen: { $ref: secretUrl } },
      });

    const localOnly = await dereference(
      writeJson(fixtureDir, 'local-only.json', {
        openapi: '3.1.0',
        info: { title: 'local', version: '1.0.0' },
        paths: {},
        components: { schemas: { Local: { $ref: 'secret.json' } } },
      }),
    );

    expect(localOnly.components.schemas.Local).toStrictEqual({ type: 'string', const: 'local-only' });

    await expect(dereference(rootPath)).rejects.toThrow(
      `Cannot resolve local file "${secretUrl}" from remote schema "https://example.com/remote.json"`,
    );
  });

  it('should resolve a file: $ref to a schema embedded in the remote document', async () => {
    const embeddedUrl = 'file:///schemas/embedded.json';

    nock('https://example.com')
      .get('/root.json')
      .reply(200, {
        $id: 'https://example.com/root.json',
        type: 'object',
        properties: { item: { $ref: embeddedUrl } },
        $defs: { item: { $id: embeddedUrl, type: 'string', const: 'embedded' } },
      });

    const api = await dereference('https://example.com/root.json');

    expect(api.properties.item).toStrictEqual({
      $id: embeddedUrl,
      type: 'string',
      const: 'embedded',
    });
    expect(api.properties.item).toBe(api.$defs.item);
  });
});
