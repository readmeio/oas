import type { FileInfo, ResolverOptions } from '@apidevtools/json-schema-ref-parser';
import type { BigIntStats, PathLike, Stats } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ResolverError } from '@apidevtools/json-schema-ref-parser';

const PROTOCOL = /^(\w{2,}):\/\//i;
const EXTRA_DECODE: readonly (readonly [RegExp, string])[] = [
  [/%23/gi, '#'],
  [/%24/gi, '$'],
  [/%26/gi, '&'],
  [/%2C/gi, ','],
  [/%40/gi, '@'],
];

interface NodeFS {
  constants: {
    O_DIRECTORY?: number;
    O_NOFOLLOW?: number;
    O_NONBLOCK?: number;
    O_RDONLY: number;
  };
  promises: {
    lstat(path: PathLike, opts: { bigint: true }): Promise<BigIntStats>;
    open(path: PathLike, flags: number): Promise<FileHandle>;
    readlink(path: PathLike): Promise<string>;
    realpath(path: PathLike): Promise<string>;
    stat(path: PathLike): Promise<Stats>;
  };
}

let fsPromise: Promise<NodeFS> | undefined;

/**
 * `fs` is loaded on demand so a browser bundle of this package does not pull it in until a
 * filesystem `$ref` is actually read.
 */
function nodeFs(): Promise<NodeFS> {
  fsPromise ??= import('node:fs');
  return fsPromise;
}

/**
 * Whether `value` is a local filesystem reference, including `file://` URLs.
 *
 * Matches `@apidevtools/json-schema-ref-parser`'s file resolver: anything without a URL scheme,
 * and `file:` URLs. Browsers have no filesystem resolver.
 */
function isFilesystemReference(value: string | undefined): boolean {
  if (typeof window !== 'undefined' || !value) {
    return false;
  }

  const match = PROTOCOL.exec(value);
  if (!match?.[1]) {
    return true;
  }

  return match[1].toLowerCase() === 'file';
}

/**
 * True when `candidate` is `rootReal` or a path inside it.
 *
 * `path.relative` keeps `/tmp/specs-evil` outside `/tmp/specs`. Both arguments must already be
 * absolute; pass realpaths when symlinks are involved.
 */
export function isInsideRoot(rootReal: string, candidate: string): boolean {
  const relative = path.relative(rootReal, candidate);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/**
 * Directory that contains a filesystem API source. `file://` URLs are converted first so
 * `file:///etc/passwd` is jailed to `/etc`, not to a bogus `file:` directory.
 */
export function directoryOfSource(sourcePath: string): string {
  return path.dirname(toRawPath(sourcePath));
}

/**
 * Caller-supplied filesystem path. `#` and `%2e%2e` are literal characters here, unlike a
 * resolver URL. `file://` inputs are still converted with `fileURLToPath`.
 */
function toRawPath(input: string): string {
  if (PROTOCOL.test(input) && isFilesystemReference(input)) {
    return path.resolve(fileURLToPath(input));
  }

  return path.resolve(input);
}

/**
 * Convert a resolver URL or path into an absolute filesystem path.
 *
 * `$RefParser` hands the file resolver either a `file:` URL or an absolute path whose special
 * characters may still be percent-encoded. Decode those before normalizing `..`.
 */
function toLocalPath(input: string): string {
  const hashIndex = input.indexOf('#');
  const withoutHash = hashIndex >= 0 ? input.slice(0, hashIndex) : input;

  if (PROTOCOL.test(withoutHash) && isFilesystemReference(withoutHash)) {
    // `fileURLToPath` rejects non-local hosts. `path.resolve` collapses any `..` it leaves behind.
    return path.resolve(fileURLToPath(withoutHash));
  }

  let decoded = withoutHash.replace(/%(?![0-9A-Fa-f]{2})/g, '%25');
  try {
    decoded = decodeURI(decoded);
  } catch {
    // Leave a malformed escape sequence in place; path resolution still fails closed.
  }

  for (const [pattern, replacement] of EXTRA_DECODE) {
    decoded = decoded.replace(pattern, replacement);
  }

  return path.resolve(decoded);
}

/**
 * Use `fileRoot` (or `fileBase`, when it stays inside that root) as the base URL for an inline
 * schema. Path and URL sources keep the base `$RefParser` already derived from the source string.
 */
export async function resolveCallerBasePath(
  api: unknown,
  currentPath: string,
  options: { resolve?: { file?: boolean; fileBase?: string; fileRoot?: string } } | undefined,
): Promise<string> {
  if (typeof api === 'string' && api.length > 0) {
    return currentPath;
  }

  if (options?.resolve?.file !== true) {
    return currentPath;
  }

  const fileRoot = options.resolve.fileRoot;
  const fileBase = options.resolve.fileBase;

  if (fileBase) {
    if (fileRoot) {
      await assertPathInsideRoot(fileBase, fileRoot);
    }

    return fileBase;
  }

  if (fileRoot) {
    return asDirectoryBase(fileRoot);
  }

  return currentPath;
}

/**
 * Reject a resolution base whose real path sits outside `root`.
 *
 * The final path component is not followed. A symlink used only as a base URL can stay inside the
 * root even when its target does not; reads of that symlink are still refused by the resolver.
 */
async function assertPathInsideRoot(candidate: string, root: string): Promise<void> {
  const rootReal = await resolveRootDirectory(root);

  let absolute: string;
  try {
    absolute = toRawPath(candidate);
  } catch {
    throw new Error(`Resolution base "${candidate}" is outside the allowed directory.`);
  }

  const located = await locateLexicalPath(absolute);

  if (!isInsideRoot(rootReal, located)) {
    throw new Error(`Resolution base "${candidate}" is outside the allowed directory.`);
  }
}

/**
 * Filesystem resolver that refuses every read. Used when file resolution was requested for an
 * inline schema and no root directory was supplied, or when the source path cannot be turned into
 * a directory (`reason` then says why).
 */
export function createRootlessFileResolver(reason = 'filesystem references require a root directory'): ResolverOptions {
  return {
    order: 100,
    canRead(file: FileInfo): boolean {
      return isFilesystemReference(file.url);
    },
    read(file: FileInfo): never {
      const label = refLabel(file);
      throw new ResolverError(new Error(`Unable to resolve $ref pointer "${label}": ${reason}`), label);
    },
  };
}

/**
 * Filesystem resolver that reads a file only when its real path stays inside `root`.
 *
 * Symlinks are not followed. On Linux each path component is opened from the previous directory
 * descriptor through `/proc/self/fd`, and the opened descriptor's kernel path is checked against
 * the root before any bytes are read, so replacing a directory with a symlink cannot redirect the
 * read. Platforms without procfs (macOS, Windows) open the file with `O_NOFOLLOW` where available
 * and then confirm that the parent directory still realpaths inside the root and that the opened
 * descriptor is the same file (`dev` and `ino`) as the path that was checked. A process that can
 * rewrite directories inside the root while the read runs could still race that check; a `$ref`
 * on its own cannot.
 *
 * The final component is opened nonblocking and checked with `fstat` before any bytes are read, so
 * a named pipe cannot stall the open. The root directory is `realpath`'d on first read and reused
 * for every `$ref` in the document, including nested files and `$id` re-bases.
 */
export function createSandboxedFileResolver(root: string): ResolverOptions {
  let rootRealPromise: Promise<string> | undefined;

  return {
    order: 100,
    canRead(file: FileInfo): boolean {
      return isFilesystemReference(file.url);
    },
    async read(file: FileInfo): Promise<Buffer> {
      const label = refLabel(file);

      let absolute: string;
      try {
        absolute = toLocalPath(file.url);
      } catch {
        throw outsideDirectory(label);
      }

      if (absolute.includes('\0')) {
        throw outsideDirectory(label);
      }

      // Created only after the path checks above, which throw synchronously: a root lookup started
      // earlier could reject with nothing awaiting it.
      rootRealPromise ??= resolveRootDirectory(root);

      let rootReal: string;
      try {
        rootReal = await rootRealPromise;
      } catch (err) {
        throw new ResolverError(err as Error, label);
      }

      return readInsideRoot(rootReal, absolute, label);
    },
  };
}

/**
 * Read `file` only when its real path stays inside `root`, with the same checks the sandboxed
 * `$ref` resolver applies. A symlink at `file` itself is resolved first, so the caller's entry file
 * may be a link as long as its target is inside `root`; symlinks below that are refused.
 *
 * Throws a `ResolverError` whose message says "outside the allowed directory" when the file
 * escapes `root`.
 */
export async function readFileInsideRoot(file: string, root: string): Promise<Buffer> {
  let absolute: string;
  try {
    absolute = toRawPath(file);
  } catch {
    throw outsideDirectory(file);
  }

  if (absolute.includes('\0')) {
    throw outsideDirectory(file);
  }

  let rootReal: string;
  try {
    rootReal = await resolveRootDirectory(root);
  } catch (err) {
    throw new ResolverError(err as Error, file);
  }

  const fs = await nodeFs();
  let real = absolute;
  try {
    real = await fs.promises.realpath(absolute);
  } catch {
    // A missing file falls through to the open, which reports it.
  }

  return readInsideRoot(rootReal, real, file);
}

/**
 * Real path of a filesystem API source, so a source that is itself a symlink is read from (and
 * jailed to the directory of) its target. Anything that cannot be resolved is returned unchanged.
 */
export async function realSourcePath(source: string): Promise<string> {
  if (!isFilesystemReference(source)) {
    return source;
  }

  try {
    const fs = await nodeFs();
    return await fs.promises.realpath(toRawPath(source));
  } catch {
    return source;
  }
}

async function readInsideRoot(rootReal: string, absolute: string, label: string): Promise<Buffer> {
  const fs = await nodeFs();

  try {
    const located = await locateLexicalPath(absolute);
    if (!isInsideRoot(rootReal, located)) {
      throw outsideDirectory(label);
    }

    const handle = (await canPinDirectories(fs))
      ? await openThroughDescriptors(rootReal, located, fs)
      : await openAndVerify(rootReal, located, fs);

    try {
      return await handle.readFile();
    } finally {
      await handle.close();
    }
  } catch (err) {
    throw toResolverError(err, absolute, label);
  }
}

/**
 * Every failure becomes a `ResolverError` labelled with the `$ref`, matching the stock file
 * resolver. Internal `/proc/self/fd/...` paths are dropped from Node's messages.
 */
function toResolverError(err: unknown, absolute: string, label: string): ResolverError {
  if (err instanceof ResolverError) {
    return err;
  }

  if (isCode(err, 'ELOOP') || isCode(err, 'ENOTDIR') || isCode(err, 'EOUTSIDE')) {
    return outsideDirectory(label);
  }

  if (isCode(err, 'ENOTFILE')) {
    return new ResolverError(new Error(`Error opening file ${absolute}: not a file`), label);
  }

  const message = err instanceof Error ? err.message : String(err);
  const detail = message.replace(/,\s*\w+\s+'\/proc\/self\/fd\/[^']*'/g, '');
  return new ResolverError(new Error(`Error opening file ${absolute}: ${detail}`), label);
}

let pinDirectories: Promise<boolean> | undefined;

/**
 * Linux can open a path component from a directory descriptor via `/proc/self/fd`. That pins the
 * directory inode, so `O_NOFOLLOW` applies to every component and not only the final one.
 */
function canPinDirectories(fs: NodeFS): Promise<boolean> {
  pinDirectories ??= fs.promises.stat('/proc/self/fd').then(
    stat => stat.isDirectory(),
    () => false,
  );
  return pinDirectories;
}

/**
 * Open `located` by walking from `rootReal` through directory descriptors, then confirm the
 * kernel path of the result is inside the root.
 *
 * A symlink at any component fails closed, including one created after the containment check.
 * The final component uses `O_NONBLOCK` so a named pipe returns immediately and is rejected
 * by the file-type check instead of blocking the open.
 */
async function openThroughDescriptors(rootReal: string, located: string, fs: NodeFS): Promise<FileHandle> {
  const relative = path.relative(rootReal, located);
  const parts = relative === '' ? [] : relative.split(path.sep);
  if (!isInsideRoot(rootReal, located) || parts.some(part => part === '' || part === '.' || part === '..')) {
    throw codedError('ELOOP', 'outside');
  }

  let current: FileHandle | undefined;
  try {
    current = await fs.promises.open(rootReal, openFlags(fs, true));

    for (const [index, part] of parts.entries()) {
      const last = index === parts.length - 1;
      // oxlint-disable-next-line no-await-in-loop -- the next component has to be opened from this directory descriptor
      const next = await fs.promises.open(`/proc/self/fd/${current.fd}/${part}`, openFlags(fs, !last));
      const previous = current;
      current = next;
      // oxlint-disable-next-line no-await-in-loop -- the previous descriptor is closed only after the child open succeeds
      await previous.close();
    }

    await assertRegularFile(current);

    const openedAt = await pathOfDescriptor(current.fd);
    if (!openedAt || !isInsideRoot(rootReal, openedAt)) {
      throw codedError('EOUTSIDE', 'outside');
    }

    const opened = current;
    current = undefined;
    return opened;
  } finally {
    await current?.close();
  }
}

/**
 * Fallback for platforms without `/proc/self/fd`: open `located` by pathname without following a
 * final symlink, then check after the open that nothing moved. The parent directory has to
 * realpath to the same place `located` was built from, and the path has to name the same file
 * (`dev` and `ino`) as the opened descriptor, so a component swapped for a symlink before the open
 * is caught.
 */
async function openAndVerify(rootReal: string, located: string, fs: NodeFS): Promise<FileHandle> {
  const handle = await fs.promises.open(located, openFlags(fs, false));

  try {
    const opened = await handle.stat({ bigint: true });
    if (!opened.isFile()) {
      throw codedError('ENOTFILE', 'not a file');
    }

    const parent = path.dirname(located);
    const parentReal = await fs.promises.realpath(parent);
    const linked = await fs.promises.lstat(located, { bigint: true });
    if (
      parentReal !== parent ||
      !isInsideRoot(rootReal, parentReal) ||
      linked.isSymbolicLink() ||
      linked.dev !== opened.dev ||
      linked.ino !== opened.ino
    ) {
      throw codedError('EOUTSIDE', 'outside');
    }

    return handle;
  } catch (err) {
    await handle.close();
    throw err;
  }
}

/**
 * Kernel path of an open descriptor. Only `/proc/self/fd` is trusted: it is the path the
 * kernel opened, after directory symlinks. A missing procfs, or a path that is no longer
 * linked, cannot be checked and must not be read.
 */
export async function pathOfDescriptor(fd: number): Promise<string | undefined> {
  const fs = await nodeFs();
  try {
    const linked = await fs.promises.readlink(`/proc/self/fd/${fd}`);
    if (!path.isAbsolute(linked) || linked.endsWith(' (deleted)')) {
      return undefined;
    }

    return path.resolve(linked);
  } catch {
    return undefined;
  }
}

async function assertRegularFile(handle: FileHandle): Promise<void> {
  const stat = await handle.stat();
  if (!stat.isFile()) {
    throw codedError('ENOTFILE', 'not a file');
  }
}

function openFlags(fs: NodeFS, directory: boolean): number {
  // oxlint-disable-next-line no-bitwise -- `O_RDONLY` and `O_NOFOLLOW` are open(2) flags.
  let flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0);
  if (directory) {
    // oxlint-disable-next-line no-bitwise -- `O_DIRECTORY` is an open(2) flag.
    flags |= fs.constants.O_DIRECTORY ?? 0;
    return flags;
  }

  // oxlint-disable-next-line no-bitwise -- `O_NONBLOCK` keeps a named pipe from blocking the open.
  flags |= fs.constants.O_NONBLOCK ?? 0;
  return flags;
}

function codedError(code: string, message: string): Error {
  const err = new Error(message);
  return Object.assign(err, { code });
}

function refLabel(file: FileInfo): string {
  return file.reference && file.reference.length > 0 ? file.reference : file.url;
}

function outsideDirectory(ref: string): ResolverError {
  return new ResolverError(
    new Error(`Unable to resolve $ref pointer "${ref}": path is outside the allowed directory`),
    ref,
  );
}

function asDirectoryBase(root: string): string {
  const resolved = path.resolve(root);
  return resolved.endsWith(path.sep) ? resolved : `${resolved}${path.sep}`;
}

/**
 * `realpath` of `root`. Throws when `root` is missing or is not a directory.
 */
async function resolveRootDirectory(root: string): Promise<string> {
  const fs = await nodeFs();
  const resolved = path.resolve(root);

  let real: string;
  try {
    real = await fs.promises.realpath(resolved);
  } catch {
    throw new Error(`Root directory "${root}" is not accessible.`);
  }

  const stat = await fs.promises.stat(real);
  if (!stat.isDirectory()) {
    throw new Error(`Root directory "${root}" is not a directory.`);
  }

  return real;
}

/**
 * Absolute path of `absolute` after resolving symlinks in its ancestors, without following the
 * final component. Missing ancestors are walked until one exists, then the remainder is rejoined
 * so a missing file can still be checked against the root.
 */
async function locateLexicalPath(absolute: string): Promise<string> {
  const fs = await nodeFs();
  const parent = path.dirname(absolute);
  const base = path.basename(absolute);
  const parentReal = await locateExisting(parent, fs);
  return path.join(parentReal, base);
}

async function locateExisting(target: string, fs: NodeFS): Promise<string> {
  try {
    return await fs.promises.realpath(target);
  } catch (err) {
    if (!isEnoent(err)) {
      throw err;
    }
  }

  const parent = path.dirname(target);
  if (parent === target) {
    return target;
  }

  const parentReal = await locateExisting(parent, fs);
  return path.join(parentReal, path.basename(target));
}

function isEnoent(err: unknown): boolean {
  return isCode(err, 'ENOENT');
}

function isCode(err: unknown, code: string): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === code;
}
