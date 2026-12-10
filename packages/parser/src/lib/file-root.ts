import type { FileInfo, ResolverOptions } from '@apidevtools/json-schema-ref-parser';
import type * as NodeFs from 'node:fs';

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

function nodeFs() {
  return process.getBuiltinModule('node:fs');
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
    if (!fileRoot) {
      // Without a root every filesystem `$ref` is refused, so a base on its own can't do anything.
      throw new Error('`resolve.fileBase` requires `resolve.fileRoot` to be set.');
    }

    await assertPathInsideRoot(fileBase, fileRoot);
    return fileBase;
  }

  if (fileRoot) {
    return asDirectoryBase(fileRoot);
  }

  return currentPath;
}

/**
 * Reject a filesystem API source that sits outside an explicit `fileRoot`. The source is read by the
 * same resolver as a `$ref`, which would otherwise describe it as a `$ref` pointer.
 *
 * Problems with the root itself, and sources that aren't local paths, are left for the resolver to
 * report.
 */
export async function assertSourceInsideRoot(
  source: string,
  sourcePath: string,
  options: { resolve?: { file?: unknown; fileRoot?: string } } | undefined,
): Promise<void> {
  const fileRoot = options?.resolve?.fileRoot;
  const file = options?.resolve?.file;
  // `false` disables file reads, and a custom resolver brings its own rules.
  if (!fileRoot || file === false || (typeof file === 'object' && file !== null)) {
    return;
  }

  let absolute: string;
  let rootReal: string;
  try {
    absolute = toRawPath(sourcePath);
    rootReal = await resolveRootDirectory(fileRoot);
  } catch {
    return;
  }

  // `sourcePath` is already a real path when the file exists, and absolute when it doesn't.
  if (!isInsideRoot(rootReal, absolute) && !isInsideRoot(nodePath().resolve(fileRoot), absolute)) {
    throw outsideDirectory(source, 'file');
  }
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

  // Checked as written first, so a base outside the root is never looked up and a lookup error
  // can't describe a path outside it.
  if (!isInsideRoot(nodePath().resolve(root), absolute) && !isInsideRoot(rootReal, absolute)) {
    throw new Error(`Resolution base "${candidate}" is outside the allowed directory.`);
  }

  let located: string;
  try {
    located = await locateLexicalPath(absolute);
  } catch {
    // An in-root symlink can lead to an unreadable directory outside the root, so Node's error,
    // which names that directory, isn't passed on.
    throw new Error(`Resolution base "${candidate}" is not accessible.`);
  }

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
 * The path is checked against the root as written, then `realpath`'d and checked again, and only
 * that real path is opened. A symlink is therefore allowed when its target is inside the root. The
 * open does not follow a final symlink, is nonblocking so a named pipe cannot stall it, and is
 * checked with `fstat` to be a regular file before any bytes are read.
 *
 * This guards against `$ref`s written by an untrusted spec author. It does not guard against a
 * local process that can rewrite directories inside the root between the check and the open.
 *
 * The root directory is `realpath`'d on first read and reused for every `$ref` in the document,
 * including nested files and `$id` re-bases.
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
 * Throws a `ResolverError` with `ioErrorCode` set to `OUTSIDE_ROOT_ERROR_CODE` when the file
 * escapes `root`.
 */
export async function readFileInsideRoot(file: string, root: string): Promise<Buffer> {
  let absolute: string;
  try {
    absolute = toRawPath(file);
  } catch {
    throw outsideDirectory(file, 'file');
  }

  if (absolute.includes('\0')) {
    throw outsideDirectory(file, 'file');
  }

  let rootReal: string;
  try {
    rootReal = await resolveRootDirectory(root);
  } catch (err) {
    throw new ResolverError(err as Error, file);
  }

  const fs = nodeFs();
  let real = absolute;
  try {
    real = await fs.promises.realpath(absolute);
  } catch {
    // A missing file falls through to the read, which reports it.
  }

  try {
    return await readInsideRoot({ lexical: nodePath().resolve(root), real: rootReal }, real, file);
  } catch (err) {
    // The shared checks describe a `$ref`; this caller passed a file.
    throw isOutsideRootError(err) ? outsideDirectory(file, 'file') : err;
  }
}

/**
 * Real path of a filesystem API source, so a source that is itself a symlink is read from (and
 * jailed to the directory of) its target. A path that can't be resolved (a missing file) is still
 * returned absolute; a `file://` URL that can't be converted is returned unchanged.
 */
export async function realSourcePath(source: string): Promise<string> {
  if (!isFilesystemReference(source)) {
    return source;
  }

  // Made absolute before the first `await`, so a `chdir` while the lookup runs can't change which
  // file is read or which directory becomes the default root.
  let absolute: string;
  try {
    absolute = toRawPath(source);
  } catch {
    // A `file://` URL with a remote host; the resolver reports it.
    return source;
  }

  try {
    const fs = nodeFs();
    return await fs.promises.realpath(absolute);
  } catch {
    return absolute;
  }
}

/**
 * Error for a `$ref` whose default root (the source file's directory) does not exist: the file
 * itself cannot be opened, so report that the way the stock resolver would.
 */
async function missingFileError(absolute: string, label: string, rootError: Error): Promise<ResolverError> {
  const fs = nodeFs();
  try {
    await fs.promises.stat(absolute);
  } catch (err) {
    return fileError(absolute, errorMessage(err), errorCode(err) ?? 'ENOENT', label);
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
  const fs = nodeFs();
  const rootReal = root.real;

  if (!isInsideRoot(rootReal, absolute) && !isInsideRoot(root.lexical, absolute)) {
    throw outsideDirectory(label);
  }

  try {
    let located: string;
    try {
      located = await locateRealPath(absolute);
    } catch (err) {
      // Node's message (`EACCES ... realpath`) would say whatever lies behind a symlink exists.
      throw await classifiedError(rootReal, absolute, label, errorCode(err));
    }

    if (!isInsideRoot(rootReal, located)) {
      throw outsideDirectory(label);
    }

    const handle = await fs.promises.open(located, openFlags(fs));
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) {
        // `EISDIR` is what the stock resolver reported for a directory. `ENOTFILE` covers anything
        // else that isn't a regular file, such as a named pipe.
        throw codedError(stat.isDirectory() ? 'EISDIR' : 'ENOTFILE', 'not a file');
      }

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
 * resolver.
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

  // A dangling symlink (refused by `O_NOFOLLOW`), a symlink loop, and a file used as a directory
  // fail with these codes.
  if (isCode(err, 'ELOOP') || isCode(err, 'ENOTDIR')) {
    return classifiedError(rootReal, absolute, label, errorCode(err));
  }

  if (isCode(err, 'EISDIR') || isCode(err, 'ENOTFILE')) {
    return fileError(absolute, 'not a file', errorCode(err), label);
  }

  return fileError(absolute, errorMessage(err), errorCode(err), label);
}

/**
 * Error for a path whose lookup failed. Only a path that really leaves the root is reported as an
 * escape, and nothing outside the root is described.
 */
async function classifiedError(
  rootReal: string,
  absolute: string,
  label: string,
  originalCode: string | undefined,
): Promise<ResolverError> {
  const problem = await classifyComponents(rootReal, absolute);
  if (problem === 'outside') {
    return outsideDirectory(label);
  }

  const [reason, code] = {
    changed: ['the path changed while it was being read', originalCode],
    denied: ['permission denied', 'EACCES'],
    loop: ['too many symbolic links', 'ELOOP'],
    missing: ['no such file or directory', 'ENOENT'],
    'not-directory': ['not a directory', 'ENOTDIR'],
  }[problem];

  return fileError(absolute, reason, code, label);
}

/**
 * `ResolverError` for a file that could not be read. `code` becomes the error's `ioErrorCode`,
 * as it was with the stock file resolver, which passed Node's error through.
 */
function fileError(absolute: string, reason: string, code: string | undefined, label: string): ResolverError {
  const message = `Error opening file ${absolute}: ${reason}`;
  return new ResolverError(code ? codedError(code, message) : new Error(message), label);
}

function errorCode(err: unknown): string | undefined {
  return typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
    ? err.code
    : undefined;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Where a dangling symlink chain inside the root ends. Link text is walked one component at a time
 * the way the kernel resolves it: `..` applies to the real directory reached so far (so
 * `alias/..` follows `alias` first), and every symlink along the way is followed.
 *
 * The walk is `outside` as soon as it reaches a path that is neither inside the root nor one of the
 * root's parent directories, whether or not that path exists. Only a lookup that fails inside the
 * root is `missing`. Reporting anything else as missing would reveal whether a file or directory
 * outside the root exists.
 */
async function danglingLinkTarget(rootReal: string, link: string): Promise<'missing' | 'outside'> {
  const path = nodePath();
  const fs = nodeFs();
  const inside = (candidate: string) => isInsideRoot(rootReal, candidate);
  // A parent directory of the root, such as `/` or macOS's `/private`, which a link may pass through
  // on its way into the root.
  const allowed = (candidate: string) => inside(candidate) || isInsideRoot(candidate, rootReal);
  const split = (text: string) => text.split(path.sep === '\\' ? /[\\/]/ : '/');

  let current = path.dirname(link);
  const pending = [path.basename(link)];
  // Linux stops following symlinks after 40 hops.
  let hops = 0;

  while (pending.length > 0) {
    const part = pending.shift();
    if (part === '' || part === '.') {
      continue;
    }

    if (part === '..') {
      current = path.dirname(current);
      if (!allowed(current)) {
        return 'outside';
      }

      continue;
    }

    const next = path.join(current, part);
    if (!allowed(next)) {
      return 'outside';
    }

    let stat: NodeFs.Stats;
    try {
      // oxlint-disable-next-line no-await-in-loop -- each component is checked in order
      stat = await fs.promises.lstat(next);
    } catch (err) {
      return inside(next) && (isEnoent(err) || isCode(err, 'ENOTDIR')) ? 'missing' : 'outside';
    }

    if (stat.isSymbolicLink()) {
      hops += 1;
      if (hops > 40) {
        return 'outside';
      }

      let text: string;
      try {
        // oxlint-disable-next-line no-await-in-loop -- only reached for a symlink
        text = await fs.promises.readlink(next);
      } catch {
        return 'outside';
      }

      // A relative target continues from the link's directory, an absolute one from its root.
      if (path.isAbsolute(text)) {
        const { root } = path.parse(text);
        current = root;
        text = text.slice(root.length);
      }

      pending.unshift(...split(text));
      continue;
    }

    if (pending.some(rest => rest !== '' && rest !== '.') && !stat.isDirectory()) {
      return inside(next) ? 'missing' : 'outside';
    }

    current = next;
  }

  // Every component exists, so the file appeared after the lookup failed.
  return inside(current) ? 'missing' : 'outside';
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
  const fs = nodeFs();

  // Split after the filesystem root so a Windows drive (`C:`) is not walked as a component.
  let current = path.parse(absolute).root;
  const parts = absolute.slice(current.length).split(path.sep).filter(Boolean);

  for (const [index, part] of parts.entries()) {
    const next = path.join(current, part);
    const inside = isInsideRoot(rootReal, current);

    let stat: NodeFs.BigIntStats;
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
          return danglingLinkTarget(rootReal, next);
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

  // Every component resolved inside the root, so the path changed between the lookup and the open.
  return isInsideRoot(rootReal, current) ? 'changed' : 'outside';
}

function openFlags(fs: typeof NodeFs): number {
  // `O_NOFOLLOW` and `O_NONBLOCK` are undefined on Windows, even though `@types/node` types them as
  // numbers. `O_NONBLOCK` keeps a named pipe from blocking the open.
  // oxlint-disable-next-line no-bitwise -- open(2) flags.
  return fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);
}

function codedError(code: string, message: string): Error {
  const err = new Error(message);
  return Object.assign(err, { code });
}

function refLabel(file: FileInfo): string {
  return file.reference && file.reference.length > 0 ? file.reference : file.url;
}

/**
 * `ioErrorCode` of every `ResolverError` for a path outside the root, so callers can recognize it
 * without matching on the message.
 */
export const OUTSIDE_ROOT_ERROR_CODE = 'EOUTSIDEROOT';

function outsideDirectory(ref: string, kind: 'file' | 'ref' = 'ref'): ResolverError {
  const message =
    kind === 'file'
      ? `File "${ref}" is outside the allowed directory`
      : `Unable to resolve $ref pointer "${ref}": path is outside the allowed directory`;

  return new ResolverError(codedError(OUTSIDE_ROOT_ERROR_CODE, message), ref);
}

function isOutsideRootError(err: unknown): boolean {
  return err instanceof ResolverError && err.ioErrorCode === OUTSIDE_ROOT_ERROR_CODE;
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
  const fs = nodeFs();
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
  const fs = nodeFs();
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
  const fs = nodeFs();
  const parent = path.dirname(absolute);
  const base = path.basename(absolute);
  const parentReal = await locateExisting(parent, fs);
  return path.join(parentReal, base);
}

async function locateExisting(target: string, fs: typeof NodeFs): Promise<string> {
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
