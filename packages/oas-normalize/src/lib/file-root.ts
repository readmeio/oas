import fs from 'node:fs';

import { ResolverError } from '@readme/openapi-parser';
import { OUTSIDE_ROOT_ERROR_CODE, readFileInsideRoot } from '@readme/openapi-parser/lib/files';

/**
 * Throw when `resolve` sets `fileRoot` or `fileBase`. `oas-normalize` sets both itself, from
 * `pathsRoot` and the entry file, so refuse them instead of silently dropping them.
 */
export function assertNoParserFileRoot(resolve: { fileBase?: string; fileRoot?: string } | undefined): void {
  for (const key of ['fileRoot', 'fileBase'] as const) {
    if (resolve?.[key] !== undefined) {
      throw new Error(
        `\`parser.resolve.${key}\` is not supported by oas-normalize. Use the \`pathsRoot\` option to choose the directory filesystem $refs resolve inside.`,
      );
    }
  }
}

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
 * The read goes through the parser's `readFileInsideRoot`, so the entry file gets the same checks as
 * a `$ref`. The root path is omitted from the error.
 */
export async function readEntryInsideRoot(entry: string, root: string): Promise<string> {
  try {
    return (await readFileInsideRoot(entry, root)).toString();
  } catch (err) {
    if (err instanceof ResolverError && err.ioErrorCode === OUTSIDE_ROOT_ERROR_CODE) {
      // oxlint-disable-next-line preserve-caught-error -- this package's `lib` setting has no `ErrorOptions`, and the cause adds nothing the message lacks.
      throw new Error(`File "${entry}" is outside the allowed directory.`);
    }

    throw err;
  }
}
