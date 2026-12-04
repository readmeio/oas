import type { OpenAPIDocument, PathItemObject } from '../../types.js';
import type { OperationScope } from '../scope.js';
import type { JSONPathResult } from '../util.js';

import { listPathItemOperations } from '../../lib/path-item-operations.js';
import { findRef, toPointer } from '../../lib/refs.js';
import { isOpenAPI32, isRef } from '../../types.js';
import { dereferenceOas } from '../dereference.js';
import { queryCached } from '../query-cache.js';
import { isAncestorOfScope, isPointerInScope } from '../scope.js';
import { refizePointer } from '../util.js';

/**
 * Narrow a set of JSONPath results down to only the ones that fall within a given operation's
 * scope. When no scope is supplied every result is considered in scope, which preserves the
 * whole-document behavior these queries have always had.
 *
 */
function filterByScope(results: JSONPathResult[], scope?: OperationScope): JSONPathResult[] {
  if (!scope) {
    return results;
  }

  return results.filter(res => isPointerInScope(res.pointer, scope));
}

/**
 * Determine if a given API definition uses the `additionalProperties` schema property.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#schema-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#schema-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#schema-object}
 */
export function additionalProperties(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return filterByScope(queryCached(['$..additionalProperties'], definition), scope).map(res =>
    refizePointer(res.pointer),
  );
}

/**
 * Determine if a given API definition utilizes `callbacks`.
 *
 * Callbacks hang off operations. Fixed HTTP methods are direct fields of a Path Item. OpenAPI 3.2
 * custom methods live inside `additionalOperations`, so those queries run only for 3.2 definitions.
 * The same shape appears under both `paths` and `webhooks`.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#callback-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#callback-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#callback-object}
 */
export function callbacks(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  const queries = [
    '$.components.callbacks',
    '$.paths.*[?(@.callbacks)].callbacks',
    '$.webhooks.*[?(@.callbacks)].callbacks',
  ];

  if (isOpenAPI32(definition)) {
    queries.push(
      '$.paths.*.additionalOperations[?(@.callbacks)].callbacks',
      '$.webhooks.*.additionalOperations[?(@.callbacks)].callbacks',
    );
  }

  return filterByScope(queryCached(queries, definition), scope).map(res => refizePointer(res.pointer));
}

/**
 * Determine if a given API definition has circular refs.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#schema-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#schema-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#schema-object}
 */
export async function circularRefs(definition: OpenAPIDocument, scope?: OperationScope): Promise<string[]> {
  // Dereferencing will update the passed in variable, which we don't want to do, so we
  // instantiated `Oas` with a clone.
  const { circularRefs: refs } = await dereferenceOas(structuredClone(definition));

  const results = scope ? refs.filter(ref => isPointerInScope(toPointer(ref), scope)) : [...refs];
  results.sort();
  return results;
}

/**
 * Determine if a given API definition utilizes common parameters.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#path-item-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#path-item-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-item-object}
 */
export function commonParameters(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return filterByScope(queryCached(['$..paths[*].parameters'], definition), scope).map(res =>
    refizePointer(res.pointer),
  );
}

/**
 * Determine if a given API definition utilizes discriminators.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#discriminator-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#discriminator-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#discriminator-object}
 */
export function discriminators(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return filterByScope(queryCached(['$..discriminator'], definition), scope).map(res => refizePointer(res.pointer));
}

/**
 * Determine if a given API definition utilizes `links`.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#link-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#link-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#link-object}
 */
export function links(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return filterByScope(queryCached(['$.components.links', '$.paths..responses.*.links'], definition), scope).map(res =>
    refizePointer(res.pointer),
  );
}

/**
 * Determine all of the available media types used within an API definition.
 *
 * @todo This query currently picks up false positives if there is an object named `content`.
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#request-body-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#request-body-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#request-body-object}
 */
export function mediaTypes(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  const results = Array.from(
    new Set(
      filterByScope(
        queryCached(
          [
            '$..paths..content',
            '$.components.requestBodies..content',
            '$.components.responses..content',
            '$.webhooks..content',
          ],
          definition,
        ),
        scope,
      ).flatMap(res => {
        // This'll transform `results`, which looks like `[['application/json'], ['text/xml']]`
        // into `['application/json', 'text/xml']`.
        return Object.keys(res.value);
      }),
    ),
  );

  results.sort();
  return results;
}

/**
 * Determine if a given API definition uses parameter serialization.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#parameter-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#parameter-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#parameter-object}
 */
export function parameterSerialization(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return filterByScope(queryCached(['$..parameters[*].style^'], definition), scope).map(res =>
    refizePointer(res.pointer),
  );
}

/**
 * Determine if a given API definition utilizes schema polymorphism and/of interitance.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#schema-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#schema-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#schema-object}
 */
export function polymorphism(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  const results = Array.from(
    new Set(
      filterByScope(queryCached(['$..allOf^', '$..anyOf^', '$..oneOf^'], definition), scope).map(res =>
        refizePointer(res.pointer),
      ),
    ),
  );

  results.sort();
  return results;
}

/**
 * Determine if a given API definition utilizes `$ref` pointers.
 *
 */
export function references(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return filterByScope(queryCached(['$..$ref^'], definition), scope).map(res => refizePointer(res.pointer));
}

/**
 * Determine every kind of security type that a given API definition has documented.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#security-scheme-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#security-scheme-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#security-scheme-object}
 */
export function securityTypes(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return Array.from(
    new Set(
      filterByScope(queryCached(['$.components.securitySchemes..type'], definition), scope).map(
        res => res.value as string,
      ),
    ),
  );
}

/**
 * Determine if a given API definition utilizes server variables.
 *
 * Root-level `servers` apply to every operation unless a path or operation overrides them, so
 * these are always considered in scope regardless of which operation is being analyzed.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#server-variable-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#server-variable-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#server-variable-object}
 */
export function serverVariables(definition: OpenAPIDocument): string[] {
  return queryCached(['$.servers..variables^'], definition).map(res => refizePointer(res.pointer));
}

/**
 * Count the HTTP operations a Path Item contributes, including operations that live on a `$ref`
 * target (`components.pathItems`, another path, or a chain of either).
 *
 * Operations written beside the `$ref` count too. The same method on the Path Item and on a
 * target counts once. A cycle stops at the operations already recorded.
 *
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-item-object}
 */
function countPathItemOperations(
  pathItem: PathItemObject,
  definition: OpenAPIDocument,
  seenRefs: Set<string> = new Set(),
  seenMethods: Set<string> = new Set(),
): number {
  const methods = new Set(seenMethods);
  let count = 0;

  listPathItemOperations(pathItem, definition).forEach(entry => {
    const method = entry.method.toLowerCase();
    if (!methods.has(method)) {
      count += 1;
    }
    methods.add(method);
  });

  if (!isRef(pathItem) || seenRefs.has(pathItem.$ref)) {
    return count;
  }

  seenRefs.add(pathItem.$ref);

  // External refs and missing pointers throw. Keep the operations already counted.
  let target: unknown;
  try {
    target = findRef(pathItem.$ref, definition);
  } catch {
    return count;
  }

  if (!target || typeof target !== 'object' || Array.isArray(target)) {
    return count;
  }

  return count + countPathItemOperations(target as PathItemObject, definition, seenRefs, methods);
}

/**
 * Determine how many operations are defined in a given API definition.
 *
 * OpenAPI 3.0 and 3.1 keep the historical count of every key on each Path Item (`get`, `post`,
 * `parameters`, `summary`, `servers`, `$ref`). Definitions that already stored this number keep
 * the same result.
 *
 * OpenAPI 3.2 counts each HTTP operation, including every method inside `additionalOperations`
 * and every method reached through a Path Item `$ref`.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#operation-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#operation-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#operation-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-item-object}
 */
export function totalOperations(definition: OpenAPIDocument): number {
  const results = queryCached(['$..paths[*]'], definition);
  if (!isOpenAPI32(definition)) {
    return results.flatMap(res => Object.keys(res.value)).length;
  }

  return results.reduce((count, res) => {
    const value = res.value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return count;
    }

    return count + countPathItemOperations(value, definition);
  }, 0);
}

/**
 * Determine if a given API definition utilizes `webhooks` support in OpenAPI 3.1.
 *
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#oasWebhooks}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#oas-webhooks}
 */
export function webhooks(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  const results = queryCached(['$.webhooks[*]'], definition);
  if (!scope) {
    return results.map(res => refizePointer(res.pointer));
  }

  // This query reports on an entire webhook (`/webhooks/newBooking`) rather than a specific
  // method on it, so a scope's root pointer (`/webhooks/newBooking/post`) is a *descendant* of a
  // matching result rather than the other way around. We still want to catch the normal case too,
  // where an operation reaches into a webhook by way of a `$ref`.
  return results
    .filter(res => isPointerInScope(res.pointer, scope) || isAncestorOfScope(res.pointer, scope))
    .map(res => refizePointer(res.pointer));
}

/**
 * Determine if a given API definition uses XML in a request body payload.
 *
 * @todo detect `+xml` media types
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#media-type-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#media-type-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#media-type-object}
 */
export function xmlRequests(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return filterByScope(
    queryCached(
      [
        "$..requestBody..['application/xml']",
        "$..requestBody..['application/xml-external-parsed-entity']",
        "$..requestBody..['application/xml-dtd']",
        "$..requestBody..['text/xml']",
        "$..requestBody..['text/xml-external-parsed-entity']",
        '$..requestBody.content[?(@property.match(/\\+xml$/i))]',
      ],
      definition,
    ),
    scope,
  ).map(res => refizePointer(res.pointer));
}

/**
 * Determine if a given API definition uses XML in a response body.
 *
 * @todo detect `+xml` media types
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#media-type-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#media-type-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#media-type-object}
 */
export function xmlResponses(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return filterByScope(
    queryCached(
      [
        "$..responses..['application/xml']",
        "$..responses..['application/xml-external-parsed-entity']",
        "$..responses..['application/xml-dtd']",
        "$..responses..['text/xml']",
        "$..responses..['text/xml-external-parsed-entity']",
        '$..responses[*].content[?(@property.match(/\\+xml$/i))]',
      ],
      definition,
    ),
    scope,
  ).map(res => refizePointer(res.pointer));
}

/**
 * Determine if a given API definition utilises the XML object for defining XML schemas.
 *
 * @see {@link https://spec.openapis.org/oas/v3.0.0.html#xml-object}
 * @see {@link https://spec.openapis.org/oas/v3.1.0.html#xml-object}
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#xml-object}
 */
export function xmlSchemas(definition: OpenAPIDocument, scope?: OperationScope): string[] {
  return filterByScope(
    queryCached(['$.components.schemas..xml^', '$..parameters..xml^', '$..requestBody..xml^'], definition),
    scope,
  ).map(res => refizePointer(res.pointer));
}
