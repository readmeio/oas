import type { OpenAPI31Document } from '../../src/types.js';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { bundle, dereference, ResolverError } from '../../src/index.js';
import { hasNodeBuiltins, isInsideRoot } from '../../src/lib/file-root.js';
import { OUTSIDE_ROOT_ERROR_CODE, readFileInsideRoot } from '../../src/lib/files.js';

const secretContents = 'SECRET_CONTENT_12345';
const directories: string[] = [];

function makeDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  directories.push(dir);
  return dir;
}

function definitionWithRef(ref: string) {
  return {
    openapi: '3.0.3',
    info: { title: 'File root', version: '1.0.0' },
    paths: {
      '/pets': {
        get: {
          responses: {
            '200': {
              description: 'ok',
              content: {
                'application/json': {
                  schema: { $ref: ref },
                },
              },
            },
          },
        },
      },
    },
  };
}

function writeSpec(dir: string, ref: string, name = 'openapi.json'): string {
  const spec = path.join(dir, name);
  fs.writeFileSync(spec, JSON.stringify(definitionWithRef(ref)));
  return spec;
}

describe('isInsideRoot()', () => {
  it('should contain a file inside the root and reject a prefix sibling', () => {
    expect(isInsideRoot('/tmp/specs', '/tmp/specs/pet.json')).toBe(true);
    expect(isInsideRoot('/tmp/specs', '/tmp/specs')).toBe(true);
    expect(isInsideRoot('/tmp/specs', '/tmp/specs-evil/passwd')).toBe(false);
    expect(isInsideRoot('/tmp/specs', '/etc/passwd')).toBe(false);
  });
});

describe('filesystem `$ref` root', () => {
  afterEach(() => {
    for (const dir of directories) {
      fs.rmSync(dir, { recursive: true, force: true });
    }

    directories.length = 0;
  });

  it('should read a sibling file and an absolute path that stays inside the root', async () => {
    const root = makeDir('oas-file-root-');
    const pet = { type: 'object', title: 'Pet' };
    fs.writeFileSync(path.join(root, 'pet.json'), JSON.stringify(pet));

    const sibling = writeSpec(root, './pet.json');

    await expect(dereference(sibling)).resolves.toMatchObject({
      paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
    });

    await expect(
      bundle(definitionWithRef(path.join(root, 'pet.json')), { resolve: { file: true, fileRoot: root } }),
    ).resolves.toMatchObject({
      paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
    });

    await expect(
      bundle(definitionWithRef(pathToFileURL(path.join(root, 'pet.json')).href), {
        resolve: { file: true, fileRoot: root },
      }),
    ).resolves.toMatchObject({
      paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
    });

    await expect(
      bundle(definitionWithRef('./pet.json'), { resolve: { file: true, fileRoot: root } }),
    ).resolves.toMatchObject({
      paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
    });
  });

  it('should refuse absolute, file URL, and relative paths that leave the root', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    fs.writeFileSync(path.join(outside, 'secret.json'), JSON.stringify(secretContents));
    fs.writeFileSync(path.join(root, 'pet.json'), JSON.stringify({ type: 'string' }));

    const cases = [
      definitionWithRef('/etc/passwd'),
      definitionWithRef('file:///etc/passwd'),
      definitionWithRef(path.join(outside, 'secret.json')),
      definitionWithRef(`${pathToFileURL(path.join(outside, 'secret.json')).href}`),
      definitionWithRef(`../${path.basename(outside)}/secret.json`),
      definitionWithRef('%2e%2e/%2e%2e/%2e%2e/%2e%2e/%2e%2e/etc/passwd'),
      definitionWithRef(`file://${root}/../${path.basename(outside)}/secret.json`),
    ];

    await Promise.all(
      cases.map(spec =>
        expect(
          bundle(spec, { resolve: { file: true, fileRoot: root, fileBase: path.join(root, 'pet.json') } }),
        ).rejects.toThrow(/outside the allowed directory/i),
      ),
    );

    const escaped = writeSpec(root, `../${path.basename(outside)}/secret.json`);

    await expect(dereference(escaped)).rejects.toThrow(/outside the allowed directory/i);
  });

  it('should keep a hash or percent-encoded directory name inside the jail', async () => {
    const parent = makeDir('oas-file-root-');
    fs.writeFileSync(path.join(parent, 'secret.json'), JSON.stringify(secretContents));

    for (const name of ['specs#v1', '%2e%2e']) {
      const dir = path.join(parent, name);
      fs.mkdirSync(dir);
      const pet = { type: 'object', title: name };
      fs.writeFileSync(path.join(dir, 'pet.json'), JSON.stringify(pet));

      const sibling = writeSpec(dir, './pet.json');

      // oxlint-disable-next-line no-await-in-loop -- each directory is a separate jail case
      await expect(dereference(sibling)).resolves.toMatchObject({
        paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
      });

      const escaped = writeSpec(dir, '../secret.json', 'escape.json');

      // oxlint-disable-next-line no-await-in-loop -- each directory is a separate jail case
      await expect(dereference(escaped)).rejects.toThrow(/outside the allowed directory/i);
    }
  });

  it('should read a source whose name contains `?`', async () => {
    const root = makeDir('oas-file-root-');
    const pet = { type: 'object', title: 'question' };
    fs.writeFileSync(path.join(root, 'pet.json'), JSON.stringify(pet));
    const spec = writeSpec(root, './pet.json', 'what?.json');

    await expect(dereference(spec)).resolves.toMatchObject({
      paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
    });
  });

  it('should not decode a literal percent sequence in a directory name twice', async () => {
    const parent = makeDir('oas-file-root-');

    // `v%231` must not be read as `v#1`.
    const literal = path.join(parent, 'v%231');
    const decoy = path.join(parent, 'v#1');
    fs.mkdirSync(literal);
    fs.mkdirSync(decoy);
    fs.writeFileSync(path.join(literal, 'pet.json'), JSON.stringify({ type: 'object', title: 'literal' }));
    fs.writeFileSync(path.join(decoy, 'pet.json'), JSON.stringify({ type: 'object', title: 'decoy' }));

    const spec = writeSpec(literal, './pet.json');

    await expect(dereference(spec)).resolves.toMatchObject({
      paths: {
        '/pets': {
          get: { responses: { '200': { content: { 'application/json': { schema: { title: 'literal' } } } } } },
        },
      },
    });
  });

  it('should report a `$ref` through a regular file as an open error, not an escape', async () => {
    const root = makeDir('oas-file-root-');
    fs.writeFileSync(path.join(root, 'pet.json'), '{}');
    const spec = writeSpec(root, './pet.json/name.json');

    const thrown = await dereference(spec).catch((err: unknown) => err);

    expect(thrown).toBeInstanceOf(ResolverError);
    expect(String(thrown)).toMatch(/not a directory/i);
    expect(String(thrown)).not.toMatch(/outside the allowed directory/i);
  });

  it('should follow file and directory symlinks whose targets stay inside the root', async () => {
    const root = makeDir('oas-file-root-');
    fs.mkdirSync(path.join(root, 'v2'));
    const pet = { type: 'object', title: 'v2 pet' };
    fs.writeFileSync(path.join(root, 'v2', 'pet.json'), JSON.stringify(pet));
    fs.symlinkSync(path.join(root, 'v2', 'pet.json'), path.join(root, 'link.json'));
    fs.symlinkSync('./link.json', path.join(root, 'chained.json'));
    fs.symlinkSync(path.join(root, 'v2'), path.join(root, 'alias'));

    for (const ref of ['./link.json', './chained.json', './alias/pet.json']) {
      const spec = writeSpec(root, ref);

      // oxlint-disable-next-line no-await-in-loop -- each `$ref` is a separate case
      await expect(dereference(spec)).resolves.toMatchObject({
        paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
      });
    }
  });

  it('should refuse a chain of symlinks that ends outside the root', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    fs.writeFileSync(path.join(outside, 'secret.json'), JSON.stringify(secretContents));
    fs.symlinkSync(path.join(outside, 'secret.json'), path.join(root, 'hop.json'));
    fs.symlinkSync('./hop.json', path.join(root, 'link.json'));
    const spec = writeSpec(root, './link.json');

    await expect(dereference(spec)).rejects.toThrow(/outside the allowed directory/i);
  });

  it('should read a filesystem-path source when `resolve.file` is present but undefined', async () => {
    const root = makeDir('oas-file-root-');
    const pet = { type: 'object', title: 'undefined file option' };
    fs.writeFileSync(path.join(root, 'pet.json'), JSON.stringify(pet));
    const spec = writeSpec(root, './pet.json');

    await expect(dereference(spec, { resolve: { file: undefined } })).resolves.toMatchObject({
      paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
    });
  });

  it('should report a dangling symlink inside the root as a missing file', async () => {
    const root = makeDir('oas-file-root-');
    fs.symlinkSync('./missing.json', path.join(root, 'dangling.json'));
    const spec = writeSpec(root, './dangling.json');

    const thrown = await dereference(spec).catch((err: unknown) => err);

    expect(thrown).toBeInstanceOf(ResolverError);
    expect(String(thrown)).toMatch(/no such file or directory/i);
    expect(String(thrown)).not.toMatch(/outside the allowed directory/i);
  });

  it('should still refuse a dangling symlink that points outside the root', async () => {
    const root = makeDir('oas-file-root-');
    fs.symlinkSync('/no/such/oas-file-root/secret.json', path.join(root, 'dangling.json'));
    const spec = writeSpec(root, './dangling.json');

    await expect(dereference(spec)).rejects.toThrow(/outside the allowed directory/i);
  });

  it('should not reveal whether a file outside the root exists through a chain of symlinks', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    fs.writeFileSync(path.join(outside, 'secret.json'), JSON.stringify(secretContents));

    // Each chain's first link points inside the root; only the second one leaves it.
    fs.symlinkSync('./b-exists.json', path.join(root, 'a-exists.json'));
    fs.symlinkSync(path.join(outside, 'secret.json'), path.join(root, 'b-exists.json'));
    fs.symlinkSync('./b-missing.json', path.join(root, 'a-missing.json'));
    fs.symlinkSync(path.join(outside, 'missing.json'), path.join(root, 'b-missing.json'));

    const existing = await dereference(writeSpec(root, './a-exists.json', 'exists.json')).catch((err: unknown) => err);
    const missing = await dereference(writeSpec(root, './a-missing.json', 'missing.json')).catch((err: unknown) => err);

    expect(existing).toMatchObject({ ioErrorCode: OUTSIDE_ROOT_ERROR_CODE });
    expect(missing).toMatchObject({ ioErrorCode: OUTSIDE_ROOT_ERROR_CODE });
  });

  it('should follow a symlinked directory before `..` in a dangling link, as the kernel does', async () => {
    const codes: unknown[] = [];
    for (const exists of [true, false]) {
      const root = makeDir('oas-file-root-');
      const outside = makeDir('oas-file-root-outside-');
      fs.mkdirSync(path.join(outside, 'sub'));
      if (exists) {
        fs.writeFileSync(path.join(outside, 'secret.json'), JSON.stringify(secretContents));
      }

      fs.symlinkSync(path.join(outside, 'sub'), path.join(root, 'alias'));
      // Written as if it stayed in the root, but `alias/..` is `outside`, not the root.
      fs.symlinkSync('./alias/../secret.json', path.join(root, 'a.json'));

      // oxlint-disable-next-line no-await-in-loop -- each case uses its own fixture
      const thrown = await dereference(writeSpec(root, './a.json')).catch((err: unknown) => err);
      codes.push((thrown as ResolverError).ioErrorCode);
    }

    expect(codes).toStrictEqual([OUTSIDE_ROOT_ERROR_CODE, OUTSIDE_ROOT_ERROR_CODE]);
  });

  it('should not reveal whether a directory outside the root exists through a dangling link', async () => {
    const codes: unknown[] = [];
    for (const exists of [true, false]) {
      const root = fs.realpathSync(makeDir('oas-file-root-'));
      const outside = fs.realpathSync(makeDir('oas-file-root-outside-'));
      if (exists) {
        fs.mkdirSync(path.join(outside, 'dir'));
      }

      // Passes through `outside/dir` and comes back into the root for a file that doesn't exist.
      const target = [outside, 'dir', '..', '..', path.basename(root), 'missing.json'].join(path.sep);
      fs.symlinkSync(target, path.join(root, 'a.json'));

      // oxlint-disable-next-line no-await-in-loop -- each case uses its own fixture
      const thrown = await dereference(writeSpec(root, './a.json')).catch((err: unknown) => err);
      codes.push((thrown as ResolverError).ioErrorCode);
    }

    expect(codes).toStrictEqual([OUTSIDE_ROOT_ERROR_CODE, OUTSIDE_ROOT_ERROR_CODE]);
  });

  it('should report a dangling chain of symlinks that ends inside the root as a missing file', async () => {
    const root = makeDir('oas-file-root-');
    fs.mkdirSync(path.join(root, 'nested'));
    fs.symlinkSync('./nested/b.json', path.join(root, 'a.json'));
    fs.symlinkSync('../missing.json', path.join(root, 'nested', 'b.json'));

    await expect(dereference(writeSpec(root, './a.json'))).rejects.toMatchObject({ ioErrorCode: 'ENOENT' });
  });

  it('should refuse a dangling symlink that reaches outside the root through a symlinked directory', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    fs.symlinkSync(outside, path.join(root, 'alias'));
    // Inside the root as written, but `alias` leads outside it.
    fs.symlinkSync('./alias/missing.json', path.join(root, 'a.json'));

    await expect(dereference(writeSpec(root, './a.json'))).rejects.toMatchObject({
      ioErrorCode: OUTSIDE_ROOT_ERROR_CODE,
    });
  });

  it('should report a source in a missing directory as a missing file, not a missing root', async () => {
    const missing = path.join(makeDir('oas-file-root-'), 'nope', 'openapi.json');

    const thrown = await bundle(missing).catch((err: unknown) => err);

    expect(thrown).toBeInstanceOf(ResolverError);
    expect(String(thrown)).toMatch(/error opening file/i);
    expect(String(thrown)).toMatch(/ENOENT/);
    expect(String(thrown)).not.toMatch(/root directory/i);
  });

  it('should resolve a relative `fileRoot` once, so a later `chdir` cannot split the jail from the base', async () => {
    const parent = makeDir('oas-file-root-');
    const elsewhere = makeDir('oas-file-root-elsewhere-');
    fs.mkdirSync(path.join(parent, 'specs'));
    const pet = { type: 'object', title: 'relative root' };
    fs.writeFileSync(path.join(parent, 'specs', 'pet.json'), JSON.stringify(pet));

    const original = process.cwd();
    process.chdir(parent);
    try {
      const pending = bundle(definitionWithRef('./pet.json'), { resolve: { file: true, fileRoot: './specs' } });
      process.chdir(elsewhere);

      await expect(pending).resolves.toMatchObject({
        paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
      });
    } finally {
      process.chdir(original);
    }
  });

  it('should read the source named at call time when the working directory changes right after', async () => {
    const first = makeDir('oas-file-root-first-');
    const second = makeDir('oas-file-root-second-');
    for (const [dir, title] of [
      [first, 'first'],
      [second, 'second'],
    ] as const) {
      fs.writeFileSync(path.join(dir, 'pet.json'), JSON.stringify({ type: 'object', title }));
      writeSpec(dir, './pet.json');
    }

    const original = process.cwd();
    process.chdir(first);
    try {
      const pending = dereference('./openapi.json');
      process.chdir(second);

      await expect(pending).resolves.toMatchObject({
        paths: {
          '/pets': {
            get: { responses: { '200': { content: { 'application/json': { schema: { title: 'first' } } } } } },
          },
        },
      });
    } finally {
      process.chdir(original);
    }
  });

  it('should refuse a `$ref` outside the root without looking it up on the filesystem', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    const target = path.join(outside, 'secret.json');
    fs.writeFileSync(target, JSON.stringify(secretContents));

    const realpath = vi.spyOn(fs.promises, 'realpath');
    const lstat = vi.spyOn(fs.promises, 'lstat');
    try {
      await expect(bundle(definitionWithRef(target), { resolve: { file: true, fileRoot: root } })).rejects.toThrow(
        /outside the allowed directory/i,
      );

      const touched = [...realpath.mock.calls, ...lstat.mock.calls].map(([called]) => String(called));

      expect(touched.filter(called => called.startsWith(outside))).toStrictEqual([]);
    } finally {
      realpath.mockRestore();
      lstat.mockRestore();
    }
  });

  it.skipIf(process.getuid?.() === 0)(
    'should not reveal whether a path behind an in-root symlink exists or is protected',
    async () => {
      const root = makeDir('oas-file-root-');
      const outside = makeDir('oas-file-root-outside-');
      const locked = path.join(outside, 'locked');
      fs.mkdirSync(locked);
      fs.writeFileSync(path.join(locked, 'secret.json'), JSON.stringify(secretContents));
      fs.chmodSync(locked, 0o000);
      fs.symlinkSync(outside, path.join(root, 'alias'));

      try {
        const errors: string[] = [];
        for (const ref of ['./alias/locked/secret.json', './alias/missing/secret.json']) {
          const spec = writeSpec(root, ref);
          // oxlint-disable-next-line no-await-in-loop -- each `$ref` is a separate case
          errors.push(String(await dereference(spec).catch((err: unknown) => err)));
        }

        for (const message of errors) {
          expect(message).toMatch(/outside the allowed directory/i);
          expect(message).not.toMatch(/EACCES|permission denied/i);
        }
      } finally {
        fs.chmodSync(locked, 0o755);
      }
    },
  );

  it.skipIf(process.getuid?.() === 0)(
    'should report a protected directory inside the root as permission denied',
    async () => {
      const root = makeDir('oas-file-root-');
      const locked = path.join(root, 'locked');
      fs.mkdirSync(locked);
      fs.writeFileSync(path.join(locked, 'pet.json'), '{}');
      fs.chmodSync(locked, 0o000);
      const spec = writeSpec(root, './locked/pet.json');

      try {
        const thrown = await dereference(spec).catch((err: unknown) => err);

        expect(thrown).toBeInstanceOf(ResolverError);
        expect(String(thrown)).toMatch(/permission denied/i);
        expect(String(thrown)).not.toMatch(/outside the allowed directory/i);
      } finally {
        fs.chmodSync(locked, 0o755);
      }
    },
  );

  it('should report a symlink loop inside the root as an open error', async () => {
    const root = makeDir('oas-file-root-');
    fs.symlinkSync('./b.json', path.join(root, 'a.json'));
    fs.symlinkSync('./a.json', path.join(root, 'b.json'));
    const spec = writeSpec(root, './a.json');

    const thrown = await dereference(spec).catch((err: unknown) => err);

    expect(thrown).toBeInstanceOf(ResolverError);
    expect(String(thrown)).toMatch(/too many symbolic links/i);
    expect(String(thrown)).not.toMatch(/outside the allowed directory/i);
  });

  it('should treat every source as a URL when Node built-ins are unavailable', () => {
    expect(hasNodeBuiltins()).toBe(true);

    vi.stubGlobal('window', {});
    try {
      expect(hasNodeBuiltins()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('should reject a named pipe inside the root without blocking', async () => {
    const root = makeDir('oas-file-root-');
    const spec = writeSpec(root, './pipe.json');
    fs.writeFileSync(path.join(root, 'pipe.json'), JSON.stringify({ type: 'string' }));
    const pipe = fs.realpathSync(path.join(root, 'pipe.json'));

    // Node can't create a FIFO, so `pipe.json` is a regular file whose handle reports that it isn't.
    const realOpen = fs.promises.open;
    const open = vi.spyOn(fs.promises, 'open').mockImplementation(async (file, flags) => {
      const handle = await realOpen(file, flags);
      if (file === pipe) {
        vi.spyOn(handle, 'stat').mockResolvedValue({ isFile: () => false, isDirectory: () => false } as fs.Stats);
      }

      return handle;
    });

    try {
      await expect(dereference(spec)).rejects.toThrow(/not a file/i);
      await expect(dereference(spec)).rejects.toMatchObject({ ioErrorCode: 'ENOTFILE' });

      // Without `O_NONBLOCK`, opening a FIFO that has no writer never returns.
      const pipeOpen = open.mock.calls.find(([file]) => file === pipe);

      expect(pipeOpen).toBeDefined();
      // oxlint-disable-next-line no-bitwise -- `O_NONBLOCK` is an open(2) flag bit.
      expect(Number(pipeOpen[1]) & fs.constants.O_NONBLOCK).not.toBe(0);
    } finally {
      open.mockRestore();
    }
  });

  it('should fail a missing file inside the root as an open error', async () => {
    const root = makeDir('oas-file-root-');
    const spec = writeSpec(root, './missing/nested/pet.json');

    await expect(dereference(spec)).rejects.toThrow(/error opening file/i);
  });

  it('should keep the filesystem error code on a `$ref` that cannot be read', async () => {
    const root = makeDir('oas-file-root-');
    fs.mkdirSync(path.join(root, 'folder'));

    // `ioErrorCode` is copied from the error's `code`, as it was with the stock file resolver.
    await expect(dereference(writeSpec(root, './missing.json', 'a.json'))).rejects.toMatchObject({
      ioErrorCode: 'ENOENT',
    });
    await expect(dereference(writeSpec(root, './missing/nested/pet.json', 'b.json'))).rejects.toMatchObject({
      ioErrorCode: 'ENOENT',
    });
    await expect(dereference(writeSpec(root, './folder', 'c.json'))).rejects.toMatchObject({
      ioErrorCode: 'EISDIR',
    });
  });

  it('should reject a missing path whose nearest ancestor is outside the root', async () => {
    const root = makeDir('oas-file-root-');

    await expect(
      bundle(definitionWithRef('/no/such/oas-file-root/passwd'), { resolve: { file: true, fileRoot: root } }),
    ).rejects.toThrow(/outside the allowed directory/i);
  });

  it('should refuse a nested file that references a path outside the root', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    fs.writeFileSync(path.join(outside, 'secret.json'), JSON.stringify(secretContents));
    fs.mkdirSync(path.join(root, 'nested'));
    fs.writeFileSync(
      path.join(root, 'nested', 'schema.json'),
      JSON.stringify({
        type: 'object',
        properties: { leak: { $ref: `../../${path.basename(outside)}/secret.json` } },
      }),
    );

    const spec = writeSpec(root, './nested/schema.json');

    let thrown: unknown;
    try {
      await dereference(spec);
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(Error);
    expect(String(thrown)).toMatch(/outside the allowed directory/i);
    expect(String(thrown)).not.toContain(secretContents);
  });

  it('should refuse a symlink inside the root', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    const secret = path.join(outside, 'secret.json');
    fs.writeFileSync(secret, JSON.stringify(secretContents));
    fs.symlinkSync(secret, path.join(root, 'link.json'));

    const spec = writeSpec(root, './link.json');

    await expect(dereference(spec)).rejects.toThrow(/outside the allowed directory/i);
  });

  it('should refuse a symlink directory that points outside the root', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    fs.writeFileSync(path.join(outside, 'secret.json'), JSON.stringify(secretContents));
    fs.symlinkSync(outside, path.join(root, 'alias'));

    const spec = writeSpec(root, './alias/secret.json');

    await expect(dereference(spec)).rejects.toThrow(/outside the allowed directory/i);
  });

  it('should allow a parent directory when `fileRoot` contains both the spec and the target', async () => {
    const root = makeDir('oas-file-root-');
    const nested = path.join(root, 'specs');
    fs.mkdirSync(nested);
    const shared = { type: 'string', title: 'Shared' };
    fs.writeFileSync(path.join(root, 'shared.json'), JSON.stringify(shared));
    const spec = writeSpec(nested, '../shared.json');

    await expect(dereference(spec)).rejects.toThrow(/outside the allowed directory/i);
    await expect(dereference(spec, { resolve: { fileRoot: root } })).resolves.toMatchObject({
      paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: shared } } } } } } },
    });
  });

  it('should refuse an `$id` that re-bases a relative `$ref` outside the root', async () => {
    const root = makeDir('oas-file-root-');
    const spec: OpenAPI31Document = {
      openapi: '3.1.0',
      info: { title: 'File root', version: '1.0.0' },
      paths: {},
      components: {
        schemas: {
          Leak: {
            $id: 'file:///etc/',
            type: 'object',
            properties: {
              passwd: { $ref: 'passwd' },
            },
          },
        },
      },
    };

    await expect(bundle(spec, { resolve: { file: true, fileRoot: root } })).rejects.toThrow(
      /outside the allowed directory/i,
    );
  });

  it('should reject a resolution base that sits outside `fileRoot`', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    const base = path.join(outside, 'api.json');
    fs.writeFileSync(base, '{}');

    await expect(
      bundle(definitionWithRef('./pet.json'), { resolve: { file: true, fileRoot: root, fileBase: base } }),
    ).rejects.toThrow(/resolution base .* outside the allowed directory/i);
  });

  it('should require `fileRoot` when `fileBase` is set on an inline schema', async () => {
    const root = makeDir('oas-file-root-');

    await expect(
      bundle(definitionWithRef('./pet.json'), {
        // @ts-expect-error -- the types require `fileRoot` with `fileBase`; this checks the runtime guard.
        resolve: { file: true, fileBase: path.join(root, 'api.json') },
      }),
    ).rejects.toThrow('`resolve.fileBase` requires `resolve.fileRoot` to be set.');
  });

  it.skipIf(process.getuid?.() === 0)(
    'should not pass on lookup errors for a resolution base behind a protected directory',
    async () => {
      const root = makeDir('oas-file-root-');
      const outside = makeDir('oas-file-root-outside-');
      const locked = path.join(outside, 'locked');
      fs.mkdirSync(path.join(locked, 'nested'), { recursive: true });
      fs.chmodSync(locked, 0o000);
      fs.symlinkSync(outside, path.join(root, 'alias'));

      try {
        // Outside the root as written, so it's refused before anything is looked up.
        await expect(
          bundle(definitionWithRef('./pet.json'), {
            resolve: { file: true, fileRoot: root, fileBase: path.join(locked, 'nested', 'api.json') },
          }),
        ).rejects.toThrow(/resolution base .* outside the allowed directory/i);

        // Inside the root as written, but the lookup through the symlink fails on the protected
        // directory, and Node's error names that directory.
        const err = await bundle(definitionWithRef('./pet.json'), {
          resolve: { file: true, fileRoot: root, fileBase: path.join(root, 'alias', 'locked', 'nested', 'api.json') },
        }).catch((error: unknown) => error);

        expect(String(err)).toMatch(/resolution base .* is not accessible/i);
        expect(String(err)).not.toMatch(/EACCES|permission denied/i);
        expect(String(err)).not.toContain(outside);
      } finally {
        fs.chmodSync(locked, 0o755);
      }
    },
  );

  it('should read a source file that is a symlink and resolve `$ref`s next to its target', async () => {
    const root = makeDir('oas-file-root-');
    const target = path.join(root, 'v2');
    fs.mkdirSync(target);
    const pet = { type: 'object', title: 'Linked' };
    fs.writeFileSync(path.join(target, 'pet.json'), JSON.stringify(pet));
    writeSpec(target, './pet.json');
    const link = path.join(root, 'openapi.json');
    fs.symlinkSync(path.join(target, 'openapi.json'), link);

    await expect(dereference(link)).resolves.toMatchObject({
      paths: { '/pets': { get: { responses: { '200': { content: { 'application/json': { schema: pet } } } } } } },
    });
  });

  it('should refuse a symlinked source whose target is outside `fileRoot`', async () => {
    const root = makeDir('oas-file-root-');
    const outside = makeDir('oas-file-root-outside-');
    const target = writeSpec(outside, '#/components/schemas/Pet');
    const link = path.join(root, 'openapi.json');
    fs.symlinkSync(target, link);

    await expect(dereference(link, { resolve: { fileRoot: root } })).rejects.toThrow(/outside the allowed directory/i);
  });

  it('should not leave an unhandled rejection when the root is missing and the `$ref` is rejected first', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);

    try {
      await expect(
        bundle(definitionWithRef('file://otherhost/x.json'), {
          resolve: { file: true, fileRoot: path.join(os.tmpdir(), 'oas-file-root-does-not-exist') },
        }),
      ).rejects.toThrow(/outside the allowed directory/i);

      await new Promise(resolve => {
        setTimeout(resolve, 50);
      });

      expect(unhandled).toHaveLength(0);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'should report an unreadable file as a `ResolverError`',
    async () => {
      const root = makeDir('oas-file-root-');
      const locked = path.join(root, 'pet.json');
      fs.writeFileSync(locked, '{}');
      fs.chmodSync(locked, 0o000);
      const spec = writeSpec(root, './pet.json');

      let thrown: unknown;
      try {
        await dereference(spec);
      } catch (err) {
        thrown = err;
      } finally {
        fs.chmodSync(locked, 0o600);
      }

      expect(thrown).toBeInstanceOf(ResolverError);
      expect(String(thrown)).toMatch(/EACCES/);
      expect(String(thrown)).not.toContain('/proc/');
    },
  );

  it('should report a `file://` source with a remote host as a `ResolverError`', async () => {
    await expect(dereference('file://otherhost/share/api.json')).rejects.toBeInstanceOf(ResolverError);
  });

  describe('readFileInsideRoot()', () => {
    it('should describe a refused file as a file and tag it with a stable code', async () => {
      const root = makeDir('oas-file-root-');
      const outside = makeDir('oas-file-root-outside-');
      const secret = path.join(outside, 'secret.json');
      fs.writeFileSync(secret, JSON.stringify(secretContents));

      const thrown = await readFileInsideRoot(secret, root).catch((err: unknown) => err);

      expect(thrown).toBeInstanceOf(ResolverError);
      expect(thrown).toMatchObject({ ioErrorCode: OUTSIDE_ROOT_ERROR_CODE });
      expect(String(thrown)).toContain(`File "${secret}" is outside the allowed directory`);
      expect(String(thrown)).not.toMatch(/\$ref pointer/);
    });

    it('should describe a source file outside an explicit `fileRoot` as a file', async () => {
      const root = makeDir('oas-file-root-');
      const outside = makeDir('oas-file-root-outside-');
      const spec = writeSpec(outside, './pet.json');

      const thrown = await dereference(spec, { resolve: { fileRoot: root } }).catch((err: unknown) => err);

      expect(thrown).toBeInstanceOf(ResolverError);
      expect(thrown).toMatchObject({ ioErrorCode: OUTSIDE_ROOT_ERROR_CODE });
      expect(String(thrown)).toContain(`File "${spec}" is outside the allowed directory`);
      expect(String(thrown)).not.toMatch(/\$ref pointer/);
    });

    it('should tag a refused `$ref` with the same code', async () => {
      const root = makeDir('oas-file-root-');
      const spec = writeSpec(root, '/etc/passwd');

      await expect(dereference(spec)).rejects.toMatchObject({ ioErrorCode: OUTSIDE_ROOT_ERROR_CODE });
    });

    it('should read a file inside the root and refuse one outside it', async () => {
      const root = makeDir('oas-file-root-');
      const outside = makeDir('oas-file-root-outside-');
      fs.writeFileSync(path.join(root, 'api.json'), '{"ok":true}');
      fs.writeFileSync(path.join(outside, 'secret.json'), JSON.stringify(secretContents));
      fs.symlinkSync(path.join(outside, 'secret.json'), path.join(root, 'link.json'));

      await expect(readFileInsideRoot(path.join(root, 'api.json'), root)).resolves.toStrictEqual(
        Buffer.from('{"ok":true}'),
      );
      await expect(readFileInsideRoot(path.join(outside, 'secret.json'), root)).rejects.toThrow(
        /outside the allowed directory/i,
      );
      await expect(readFileInsideRoot(path.join(root, 'link.json'), root)).rejects.toThrow(
        /outside the allowed directory/i,
      );
    });
  });
});
