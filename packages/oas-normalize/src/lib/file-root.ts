import fs from 'node:fs';

import { ResolverError, readFileInsideRoot } from '@readme/openapi-parser';

/**
 * Throw when `pathsRoot` is missing or is not a directory.
 */
export function assertPathsRoot(root: string): void {
  let real: string;

  try {
    real = fs.realpathSync(root);
  } catch {
    throw new Error(`Root directory "${root}" is not accessible.`);
  }

  if (!fs.statSync(real).isDirectory()) {
    throw new Error(`Root directory "${root}" is not a directory.`);
  }
}

/**
 * Read the entry file only when its real path stays inside `root`.
 *
 * The read goes through the parser's sandboxed open, so the containment check and the read use
 * the same descriptor and a path swapped for a symlink in between is refused. The root path is
 * omitted from the error.
 */
export async function readEntryInsideRoot(entry: string, root: string): Promise<string> {
  try {
    return (await readFileInsideRoot(entry, root)).toString();
  } catch (err) {
    if (err instanceof ResolverError && /outside the allowed directory/i.test(err.message)) {
      // oxlint-disable-next-line preserve-caught-error -- this package's `lib` setting has no `ErrorOptions`, and the cause adds nothing the message lacks.
      throw new Error(`File "${entry}" is outside the allowed directory.`);
    }

    throw err;
  }
}
