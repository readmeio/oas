import type { FileInfo, ResolverOptions } from '@apidevtools/json-schema-ref-parser';
import type { BigIntStats, PathLike, Stats } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';

import { ResolverError } from '@apidevtools/json-schema-ref-parser';

const PROTOCOL = /^(\w{2,}):\/\//i;

/**
 * URI-reserved characters that `decodeURI` leaves encoded but that are ordinary characters in a
 * filesystem path. Matches `@apidevtools/json-schema-ref-parser`'s `toFileSystemPath`.
 */
const EXTRA_DECODE: readonly (readonly [RegExp, string])[] = [
  [/%23/gi, '#'],
  [/%24/gi, '$'],
  [/%26/gi, '&'],
  [/%2C/gi, ','],
  [/%3F/gi, '?'],
  [/%40/gi, '@'],
];

/**
 * Linux `O_PATH`, which Node does not export. It opens a directory for lookups with only search
 * permission, where `O_RDONLY` would also need read permission. The value is the asm-generic one
 * every architecture Node supports on Linux uses.
 */
const LINUX_O_PATH = 0o10000000;

interface NodeFS {
  constants: {
    O_DIRECTORY?: number;
    O_NOFOLLOW?: number;
    O_NONBLOCK?: number;
    O_PATH?: number;
    O_RDONLY: number;
  };
  promises: {
    lstat(path: PathLike, opts: { bigint: true }): Promise<BigIntStats>;
    open(path: PathLike, flags: number): Promise<FileHandle>;
    readlink(path: PathLike): Promise<string>;
    realpath(path: PathLike): Promise<string>;
    stat(path: PathLike): Promise<Stats>;
    stat(path: PathLike, opts: { bigint: true }): Promise<BigIntStats>;
  };
}

/**
 * Whether Node's built-in modules can be loaded here. False in browsers and web workers, which have
 * no filesystem resolver.
 */
export function hasNodeBuiltins(): boolean {
  if (typeof window !== 'undefined' || typeof process === 'undefined') {
    return false;
  }

  if ((process as { browser?: boolean }).browser) {
    return false;
  }

  return typeof process.getBuiltinModule === 'function';
}

/*
 * Node built-ins are loaded with `process.getBuiltinModule` instead of `import` so bundlers have no
 * module specifier to resolve, and a browser build of this package does not pull them in. They are
 * only called once `hasNodeBuiltins()` has been checked, directly or through
 * `isFilesystemReference()`.
 */
function nodePath() {
  return process.getBuiltinModule('node:path');
}

function nodeUrl() {
  return process.getBuiltinModule('node:url');
}

function nodeFs(): Promise<NodeFS> {
  return Promise.resolve(process.getBuiltinModule('node:fs'));
}

/**
 * Whether `value` is a local filesystem reference, including `file://` URLs.
 *
 * Matches `@apidevtools/json-schema-ref-parser`'s file resolver: anything without a URL scheme,
 * and `file:` URLs. Browsers have no filesystem resolver.
 */
function isFilesystemReference(value: string | undefined): boolean {
  if (!value || !hasNodeBuiltins()) {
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
  const path = nodePath();
  const relative = path.relative(rootReal, candidate);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/**
 * Directory that contains a filesystem API source. `file://` URLs are converted first so
 * `file:///etc/passwd` is jailed to `/etc`, not to a bogus `file:` directory.
 */
export function directoryOfSource(sourcePath: string): string {
  return nodePath().dirname(toRawPath(sourcePath));
}

/**
 * Caller-supplied filesystem path. `#` and `%2e%2e` are literal characters here, unlike a
 * resolver URL. `file://` inputs are still converted with `fileURLToPath`.
 */
function toRawPath(input: string): string {
  const path = nodePath();
  if (PROTOCOL.test(input) && isFilesystemReference(input)) {
    return path.resolve(nodeUrl().fileURLToPath(input));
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

  const path = nodePath();
  if (PROTOCOL.test(withoutHash) && isFilesystemReference(withoutHash)) {
    // `fileURLToPath` rejects non-local hosts. `path.resolve` collapses any `..` it leaves behind.
    return path.resolve(nodeUrl().fileURLToPath(withoutHash));
  }

  let decoded = withoutHash.replace(/%(?![0-9A-Fa-f]{2})/g, '%25');

  // The reserved characters are decoded before `decodeURI`, never after. A literal `%` in a file
  // name arrives as `%25`, so `a%23b.json` arrives as `a%2523b.json`; decoding `%25` first would
  // expose a `%23` that this pass would then wrongly turn into `#`.
  for (const [pattern, replacement] of EXTRA_DECODE) {
    decoded = decoded.replace(pattern, replacement);
  }

  try {
    decoded = decodeURI(decoded);
  } catch {
    // Leave a malformed escape sequence in place; path resolution still fails closed.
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

  if (options?.resolve?.file !== true || !hasNodeBuiltins()) {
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
 * Copy of `options` with `resolve.fileRoot` and `resolve.fileBase` made absolute against the
 * current working directory. A value that cannot be converted (a `file://` URL with a remote host)
 * is left alone for the later checks to reject.
 */
export function absoluteFileOptions<O extends { resolve?: { fileBase?: string; fileRoot?: string } }>(
  options: O | undefined,
): O | undefined {
  if (!options?.resolve || !hasNodeBuiltins()) {
    return options;
  }

  const resolve = { ...options.resolve };
  for (const key of ['fileRoot', 'fileBase'] as const) {
    const value = resolve[key];
    if (typeof value === 'string' && value.length > 0) {
      try {
        resolve[key] = toRawPath(value);
      } catch {
        // Reported when the root or base is used.
      }
    }
  }

  return { ...options, resolve };
}

/**
 * Reject a resolution base whose real path sits outside `root`.
 *
 * The final path component is not followed. A symlink used only as a base URL can stay inside the
 * root even when its target does not; reads through that symlink are still checked by the resolver
 * against the target's real path.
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
 * A symlink is allowed when its target is inside the root: the path is `realpath`'d once, that
 * real path is checked against the root, and only the real path is opened. The open itself never
 * follows a symlink, so one swapped in after the check is refused. On Linux each path component is
 * opened from the previous directory descriptor through `/proc/self/fd`, and the opened
 * descriptor's kernel path is checked against the root before any bytes are read, so replacing a
 * directory with a symlink cannot redirect the read. Platforms without procfs (macOS, Windows) open the file with `O_NOFOLLOW` where available
 * and then confirm that the parent directory still realpaths inside the root and that the opened
 * descriptor is the same file (`dev` and `ino`) as the path that was checked. A process that can
 * rewrite directories inside the root while the read runs could still race that check; a `$ref`
 * on its own cannot.
 *
 * The final component is opened nonblocking and checked with `fstat` before any bytes are read, so
 * a named pipe cannot stall the open. The root directory is `realpath`'d on first read and reused
 * for every `$ref` in the document, including nested files and `$id` re-bases.
 */
export function createSandboxedFileResolver(
  root: string,
  opts: {
    /**
     * The root is the API source's own directory, not one the caller chose. When it is missing,
     * the error names the file that could not be opened instead of an unconfigured root.
     */
    rootFromSource?: boolean;
  } = {},
): ResolverOptions {
  // Resolved now so a later `chdir` cannot move the jail.
  const absoluteRoot = hasNodeBuiltins() ? nodePath().resolve(root) : root;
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
      rootRealPromise ??= resolveRootDirectory(absoluteRoot);

      let rootReal: string;
      try {
        rootReal = await rootRealPromise;
      } catch (err) {
        // Only for a path under the missing root: anything else gets the root error, so this can't be
        // used to probe whether a file outside the root exists.
        if (opts.rootFromSource && isInsideRoot(absoluteRoot, absolute)) {
          throw await missingFileError(absolute, label, err as Error);
        }

        throw new ResolverError(err as Error, label);
      }

      return readInsideRoot({ lexical: absoluteRoot, real: rootReal }, absolute, label);
    },
  };
}

/**
 * Read `file` only when its real path stays inside `root`, with the same checks the sandboxed
 * `$ref` resolver applies. The caller chose `file`, so unlike a `$ref` it is `realpath`'d before
 * the root check: it may be a symlink from anywhere as long as its target is inside `root`.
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
    // A missing file falls through to the read, which reports it.
  }

  return readInsideRoot({ lexical: nodePath().resolve(root), real: rootReal }, real, file);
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

/**
 * Error for a `$ref` whose default root (the source file's directory) does not exist: the file
 * itself cannot be opened, so report that the way the stock resolver would.
 */
async function missingFileError(absolute: string, label: string, rootError: Error): Promise<ResolverError> {
  const fs = await nodeFs();
  try {
    await fs.promises.stat(absolute);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return new ResolverError(new Error(`Error opening file ${absolute}: ${message}`), label);
  }

  return new ResolverError(rootError, label);
}

/**
 * Read `absolute` when it stays inside the root.
 *
 * The path is checked against the root as written before the filesystem is touched, so a `$ref`
 * outside the root (including a Windows UNC path, which would reach a remote host) is refused
 * without a `realpath` or `lstat` on it. `root.lexical` is the root as configured and `root.real`
 * its real path; a path under either passes, since macOS's `/tmp` and similar make them differ.
 */
async function readInsideRoot(
  root: { lexical: string; real: string },
  absolute: string,
  label: string,
): Promise<Buffer> {
  const fs = await nodeFs();
  const rootReal = root.real;

  if (!isInsideRoot(rootReal, absolute) && !isInsideRoot(root.lexical, absolute)) {
    throw outsideDirectory(label);
  }

  try {
    let located: string;
    try {
      located = await locateRealPath(absolute);
    } catch {
      // Node's message (`EACCES ... realpath`) would say whatever lies behind a symlink exists.
      throw await classifiedError(rootReal, absolute, label);
    }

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
    throw await toResolverError(err, rootReal, absolute, label);
  }
}

/**
 * Every failure becomes a `ResolverError` labelled with the `$ref`, matching the stock file
 * resolver. Internal `/proc/self/fd/...` paths are dropped from Node's messages.
 */
async function toResolverError(
  err: unknown,
  rootReal: string,
  absolute: string,
  label: string,
): Promise<ResolverError> {
  if (err instanceof ResolverError) {
    return err;
  }

  if (isCode(err, 'EOUTSIDE')) {
    return outsideDirectory(label);
  }

  // A symlink loop, a symlink swapped in after the containment check (refused by `O_NOFOLLOW`),
  // and a file used as a directory fail with these codes.
  if (isCode(err, 'ELOOP') || isCode(err, 'ENOTDIR')) {
    return classifiedError(rootReal, absolute, label);
  }

  if (isCode(err, 'ENOTFILE')) {
    return new ResolverError(new Error(`Error opening file ${absolute}: not a file`), label);
  }

  const message = err instanceof Error ? err.message : String(err);
  const detail = message.replace(/,\s*\w+\s+'\/proc\/self\/fd\/[^']*'/g, '');
  return new ResolverError(new Error(`Error opening file ${absolute}: ${detail}`), label);
}

/**
 * Error for a path whose lookup failed. Only a path that really leaves the root is reported as an
 * escape, and nothing outside the root is described.
 */
async function classifiedError(rootReal: string, absolute: string, label: string): Promise<ResolverError> {
  const problem = await classifyComponents(rootReal, absolute);
  if (problem === 'outside') {
    return outsideDirectory(label);
  }

  const reason = {
    changed: 'the path changed while it was being read',
    denied: 'permission denied',
    loop: 'too many symbolic links',
    missing: 'no such file or directory',
    'not-directory': 'not a directory',
  }[problem];

  return new ResolverError(new Error(`Error opening file ${absolute}: ${reason}`), label);
}

/**
 * Walk `absolute` one component at a time and report why an open that failed with `ELOOP` or
 * `ENOTDIR` failed. Symlinks are followed only while their targets stay inside the root, or above
 * it (such as macOS's `/tmp`) on the way down to it. Anything that cannot be confirmed to stay
 * inside the root is `outside`.
 */
async function classifyComponents(
  rootReal: string,
  absolute: string,
): Promise<'changed' | 'denied' | 'loop' | 'missing' | 'not-directory' | 'outside'> {
  const path = nodePath();
  const fs = await nodeFs();

  // Split after the filesystem root so a Windows drive (`C:`) is not walked as a component.
  let current = path.parse(absolute).root;
  const parts = absolute.slice(current.length).split(path.sep).filter(Boolean);

  for (const [index, part] of parts.entries()) {
    const next = path.join(current, part);
    const inside = isInsideRoot(rootReal, current);

    let stat: BigIntStats;
    try {
      // oxlint-disable-next-line no-await-in-loop -- each component is checked in order
      stat = await fs.promises.lstat(next, { bigint: true });
    } catch (err) {
      if (!inside) {
        return 'outside';
      }

      if (isCode(err, 'ENOTDIR')) {
        return 'not-directory';
      }

      if (isEnoent(err)) {
        return 'missing';
      }

      return isCode(err, 'EACCES') || isCode(err, 'EPERM') ? 'denied' : 'outside';
    }

    if (stat.isSymbolicLink()) {
      let target: string;
      try {
        // oxlint-disable-next-line no-await-in-loop -- only reached for a symlink
        target = await fs.promises.realpath(next);
      } catch (err) {
        if (!inside) {
          return 'outside';
        }

        if (isCode(err, 'ELOOP')) {
          return 'loop';
        }

        if (isCode(err, 'EACCES') || isCode(err, 'EPERM')) {
          // The link's target may be outside the root; its permissions are not reported.
          return 'outside';
        }

        // A dangling link whose target would be inside the root is a missing file, not an escape.
        if (isEnoent(err)) {
          try {
            // oxlint-disable-next-line no-await-in-loop -- only reached for a dangling symlink
            const linked = await fs.promises.readlink(next);
            return isInsideRoot(rootReal, path.resolve(current, linked)) ? 'missing' : 'outside';
          } catch {
            return 'outside';
          }
        }

        return 'outside';
      }

      if (inside && !isInsideRoot(rootReal, target)) {
        return 'outside';
      }

      current = target;
      continue;
    }

    if (index < parts.length - 1 && !stat.isDirectory()) {
      return inside ? 'not-directory' : 'outside';
    }

    current = next;
  }

  // Every component resolved inside the root, so the open must have raced a change to the path.
  return isInsideRoot(rootReal, current) ? 'changed' : 'outside';
}

let pinDirectories: Promise<boolean> | undefined;

/**
 * Linux can open a path component from a directory descriptor via `/proc/self/fd`. That pins the
 * directory inode, so `O_NOFOLLOW` applies to every component and not only the final one.
 *
 * Only Linux (and Android) are trusted to have it: elsewhere `/proc/self/fd` is an ordinary path
 * (`C:\proc\self\fd` on Windows) that anyone could create.
 */
function canPinDirectories(fs: NodeFS): Promise<boolean> {
  if (process.platform !== 'linux' && process.platform !== 'android') {
    return Promise.resolve(false);
  }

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
  const path = nodePath();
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
  const path = nodePath();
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
 *
 * The kernel marks an unlinked file by appending ` (deleted)`, which a real file name can also
 * end with. The path is accepted only when it still names the same file (`dev` and `ino`) as the
 * descriptor.
 */
export async function pathOfDescriptor(fd: number): Promise<string | undefined> {
  const path = nodePath();
  const fs = await nodeFs();
  try {
    const procPath = `/proc/self/fd/${fd}`;
    const linked = await fs.promises.readlink(procPath);
    if (!path.isAbsolute(linked)) {
      return undefined;
    }

    const resolved = path.resolve(linked);
    const [opened, named] = await Promise.all([
      fs.promises.stat(procPath, { bigint: true }),
      fs.promises.lstat(resolved, { bigint: true }),
    ]);
    if (opened.dev !== named.dev || opened.ino !== named.ino) {
      return undefined;
    }

    return resolved;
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
    // oxlint-disable-next-line no-bitwise -- `O_DIRECTORY` and `O_PATH` are open(2) flags.
    flags |= (fs.constants.O_DIRECTORY ?? 0) | directoryLookupFlag(fs);
    return flags;
  }

  // oxlint-disable-next-line no-bitwise -- `O_NONBLOCK` keeps a named pipe from blocking the open.
  flags |= fs.constants.O_NONBLOCK ?? 0;
  return flags;
}

/**
 * `O_PATH` on Linux, so a directory the process can search but not list can still be walked. Only
 * directory descriptors use it; they are never read, only used as a `/proc/self/fd` base.
 */
function directoryLookupFlag(fs: NodeFS): number {
  if (fs.constants.O_PATH !== undefined) {
    return fs.constants.O_PATH;
  }

  if (process.platform !== 'linux' || process.arch.startsWith('sparc')) {
    return 0;
  }

  return LINUX_O_PATH;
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
  const path = nodePath();
  const resolved = path.resolve(root);
  return resolved.endsWith(path.sep) ? resolved : `${resolved}${path.sep}`;
}

/**
 * `realpath` of `root`. Throws when `root` is missing or is not a directory.
 */
async function resolveRootDirectory(root: string): Promise<string> {
  const path = nodePath();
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
 * Real path of `absolute`, following every symlink including the final component. A missing file is
 * located through its nearest existing ancestor instead, so it can still be checked against the
 * root and reported by the open.
 */
async function locateRealPath(absolute: string): Promise<string> {
  const fs = await nodeFs();
  try {
    return await fs.promises.realpath(absolute);
  } catch (err) {
    if (!isEnoent(err)) {
      throw err;
    }
  }

  return locateLexicalPath(absolute);
}

/**
 * Absolute path of `absolute` after resolving symlinks in its ancestors, without following the
 * final component. Missing ancestors are walked until one exists, then the remainder is rejoined
 * so a missing file can still be checked against the root.
 */
async function locateLexicalPath(absolute: string): Promise<string> {
  const path = nodePath();
  const fs = await nodeFs();
  const parent = path.dirname(absolute);
  const base = path.basename(absolute);
  const parentReal = await locateExisting(parent, fs);
  return path.join(parentReal, base);
}

async function locateExisting(target: string, fs: NodeFS): Promise<string> {
  const path = nodePath();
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
