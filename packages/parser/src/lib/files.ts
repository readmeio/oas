/**
 * Filesystem helpers. These read from disk, so they live on their own entry point rather than on
 * the main `@readme/openapi-parser` export.
 */
export { readFileInsideRoot } from './file-root.js';
