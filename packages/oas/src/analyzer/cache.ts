import type { OpenAPIDocument } from '../types.js';
import type { JSONPathResult } from './util.js';

// The analyzer's saved work for a definition, keyed by the definition's object identity. This
// module has no runtime imports so the `Oas` class can clear that work without pulling the analyzer
// and its dependencies into the main entry.

/** JSONPath query results, keyed by the queries that produced them. See `queryCached()`. */
export const queryResults: WeakMap<object, Map<string, JSONPathResult[]>> = new WeakMap();

/** The clone of a definition that gets dereferenced on its behalf. See `dereferenceOasShared()`. */
export const sharedClones: WeakMap<OpenAPIDocument, OpenAPIDocument> = new WeakMap();

/**
 * Forget everything the analyzer has saved for a definition. This has to be called whenever a
 * definition is modified in place, otherwise the analyzer keeps reporting on what it used to
 * contain.
 *
 */
export function clearAnalyzerCache(definition: OpenAPIDocument): void {
  queryResults.delete(definition);
  sharedClones.delete(definition);
}
