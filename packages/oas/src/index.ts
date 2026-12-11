import type { Extensions } from './extensions.js';
import type { OperationMatch, PathItemMatch, SplitUrlResult } from './lib/urls.js';
import type {
  AuthForHAR,
  OpenAPIDocument,
  OperationMethod,
  OperationObject,
  PathItemObject,
  PathsObject,
  SecuritySchemeObject,
  ServerObject,
  Servers,
  ServerVariable,
  ServerVariablesObject,
  User,
} from './types.js';

import {
  normalizeURL,
  SERVER_VARIABLE_REGEX,
  stripTrailingSlash,
  substituteServerVariables,
} from '@readme/openapi-parser/lib/urls';

import { clearAnalyzerCache } from './analyzer/cache.js';
import {
  CODE_SAMPLES,
  extensionDefaults,
  getExtension,
  HEADERS,
  hasRootExtension,
  OAUTH_OPTIONS,
  PARAMETER_ORDERING,
  SAMPLES_LANGUAGES,
  STATUS_URL,
  validateParameterOrdering,
} from './extensions.js';
import { getAuth } from './lib/get-auth.js';
import getUserVariable from './lib/get-user-variable.js';
import {
  assignPathItemOperation,
  clonePathItem,
  findPathItemOperation,
  listPathItemOperations,
  removePathItemOperation,
} from './lib/path-item-operations.js';
import { dereferenceRef, findOwnRef } from './lib/refs.js';
import {
  defaultVariablesFromServers,
  filterPathMethods,
  findTargetPath,
  escapeRegExp,
  generatePathMatches,
  splitUrlFromServers,
  transformURLIntoRegex,
  variablesFromServers,
} from './lib/urls.js';
import { Operation, Webhook } from './operation/index.js';
import { hasWebhooks, isRef } from './types.js';

// Re-exported so `Operation.getParametersAsJSONSchema()`'s parameter type is publicly nameable.
// The class declaration is emitted from this entry.
export type { getParametersAsJSONSchemaOptions } from './operation/index.js';

/**
 * A URL decomposed into the server URL that serves it and the path that's left over.
 */
interface ServerURLSplit {
  origin: string;
  pathName: string;
}

/**
 * Is a name one of the map's own keys? Path and webhook names come straight from callers, so a
 * name like `constructor` must not be mistaken for an entry.
 */
function hasOwnEntry(map: object | undefined, name: string): map is Record<string, unknown> {
  return Boolean(map) && typeof map === 'object' && Object.hasOwn(map, name);
}

export default class Oas {
  /**
   * The current OpenAPI definition.
   */
  api: OpenAPIDocument;

  /**
   * The current user that we should use when pulling auth tokens from security schemes.
   */
  user: User;

  /**
   * @param oas An OpenAPI definition.
   * @param user The information about a user that we should use when pulling auth tokens from
   *    security schemes.
   */
  constructor(oas: OpenAPIDocument | string, user?: User) {
    if (typeof oas === 'string') {
      // oxlint-disable-next-line readme/json-parse-try-catch -- If this fails we should fail.
      this.api = (JSON.parse(oas) || {}) as OpenAPIDocument;
    } else {
      this.api = oas || ({} as OpenAPIDocument);
    }

    this.user = user || {};
  }

  /**
   * This will initialize a new instance of the `Oas` class. This method is useful if you're using
   * Typescript and are attempting to supply an untyped JSON object into `Oas` as it will force-type
   * that object to an `OpenAPIDocument` for you.
   *
   * @param oas An OpenAPI definition.
   * @param user The information about a user that we should use when pulling auth tokens from
   *    security schemes.
   */
  static init(oas: OpenAPIDocument | Record<string, unknown>, user?: User): Oas {
    return new Oas(oas as OpenAPIDocument, user);
  }

  /**
   * Retrieve the OpenAPI version that this API definition is targeted for.
   */
  getVersion(): string {
    if (this.api.openapi) {
      return this.api.openapi;
    }

    throw new Error('Unable to recognize what specification version this API definition conforms to.');
  }

  /**
   * Retrieve the current OpenAPI API Definition.
   *
   */
  getDefinition(): OpenAPIDocument {
    return this.api;
  }

  url(selected = 0, variables?: ServerVariable): string {
    const url = this.api.servers?.[selected]?.url;
    const resolvedUrl = url ? this.replaceUrl(url, variables || this.defaultVariables(selected)) : undefined;
    return normalizeURL(resolvedUrl).trim();
  }

  variables(selected = 0): ServerVariablesObject {
    return variablesFromServers(this.api.servers, selected);
  }

  defaultVariables(selected = 0): ServerVariable {
    return defaultVariablesFromServers(this.api.servers, selected, this.user);
  }

  splitUrl(selected = 0): SplitUrlResult {
    return splitUrlFromServers(this.api.servers, selected);
  }

  /**
   * With a fully composed server URL, run through our list of known OAS servers and return back
   * which server URL was selected along with any contained server variables split out.
   *
   * For example, if you have an OAS server URL of `https://{name}.example.com:{port}/{basePath}`,
   * and pass in `https://buster.example.com:3000/pet` to this function, you'll get back the
   * following:
   *
   *    { selected: 0, variables: { name: 'buster', port: 3000, basePath: 'pet' } }
   *
   * Re-supplying this data to `oas.url()` should return the same URL you passed into this method.
   *
   * @param baseUrl A given URL to extract server variables out of.
   */
  splitVariables(baseUrl: string): Servers | false {
    const servers = this.api.servers || [];

    const specificMatch = servers
      .map((server, i) => {
        const rgx = transformURLIntoRegex(server.url);
        if (!rgx) return false;

        const found = new RegExp(rgx).exec(baseUrl);
        if (!found) {
          return false;
        }

        // While it'd be nice to use named regex groups to extract path parameters from the URL and
        // match them up with the variables that we have present in it, JS unfortunately doesn't
        // support having the groups duplicated. So instead of doing that we need to re-regex the
        // server URL, this time splitting on the path parameters -- this way we'll be able to
        // extract the parameter names and match them up with the matched server that we obtained
        // above.
        const variables: Record<string, number | string> = {};
        Array.from(server.url.matchAll(SERVER_VARIABLE_REGEX)).forEach((variable, y) => {
          variables[variable[1]] = found[y + 1];
        });

        return {
          selected: i,
          variables,
        };
      })
      .filter(item => item !== false);

    if (specificMatch.length) return specificMatch[0];

    const rootServerIndex = servers.findIndex(server => !transformURLIntoRegex(server.url));
    return rootServerIndex === -1 ? false : { selected: rootServerIndex, variables: {} };
  }

  /**
   * Replace templated variables with supplied data in a given URL.
   *
   * There are a couple ways that this will utilize variable data:
   *
   *  - Supplying a `variables` object. If this is supplied, this data will always take priority.
   *    This incoming `variables` object can be two formats:
   *    `{ variableName: { default: 'value' } }` and `{ variableName: 'value' }`. If the former is
   *    present, that will take precedence over the latter.
   *  - If the supplied `variables` object is empty or does not match the current template name,
   *    we fallback to the data stored in `this.user` and attempt to match against that.
   *    See `getUserVariable` for some more information on how this data is pulled from `this.user`.
   *
   * If no variables supplied match up with the template name, the template name will instead be
   * used as the variable data.
   *
   * @param url A URL to swap variables into.
   * @param variables An object containing variables to swap into the URL.
   */
  replaceUrl(url: string, variables: ServerVariable = {}): string {
    // When we're constructing URLs, server URLs with trailing slashes cause problems with doing
    // lookups, so if we have one here on, slice it off.
    return stripTrailingSlash(
      substituteServerVariables(url, variables, key => getUserVariable(this.user, key) || undefined),
    );
  }

  /**
   * Resolve one operation on an already-dereferenced Path Item. The `Operation` keeps the method
   * string the caller asked for; lookup itself is case-insensitive.
   *
   */
  private readPathItemOperation(pathItem: PathItemObject, method: OperationMethod): OperationObject | undefined {
    const found = findPathItemOperation(pathItem, this.api, method);
    if (!found) {
      return undefined;
    }

    return dereferenceRef(found.operation, this.api) || undefined;
  }

  /**
   * Retrieve an Operation of Webhook class instance for a given path and method.
   *
   * For OpenAPI 3.2 definitions this method can also retrieve operations that are defined within
   * a Path Item's `additionalOperations` map by supplying the method that they were defined under
   * (eg. `COPY`).
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-item-object}
   * @param path Path to lookup and retrieve.
   * @param method HTTP Method to retrieve on the path.
   */
  operation(
    path: string,
    method: OperationMethod,
    opts: {
      /**
       * If you prefer to first look for a webhook with this path and method.
       */
      isWebhook?: boolean;
    } = {},
  ): Operation {
    // If we're unable to locate an operation for this path+method combination within the API
    // definition, we should still set an empty schema on the operation in the `Operation` class
    // because if we don't trying to use any of the accessors on that class are going to fail as
    // `schema` will be `undefined`.
    let operation: OperationObject = {
      parameters: [],
    };

    const api = this.api;
    if (opts.isWebhook && hasWebhooks(api)) {
      const webhookPath = dereferenceRef(api.webhooks[path] as PathItemObject | undefined, api);
      if (webhookPath && !isRef(webhookPath)) {
        const webhookOperation = this.readPathItemOperation(webhookPath, method);
        if (webhookOperation) {
          return new Webhook(this, path, method, webhookOperation);
        }
      }
    }

    if (this?.api?.paths?.[path]) {
      const pathItem = dereferenceRef(this.api.paths[path] as PathItemObject, this.api);
      if (pathItem) {
        operation = this.readPathItemOperation(pathItem, method) ?? operation;
      }
    }

    return new Operation(this, path, method, operation);
  }

  findOperationMatches(url: string): PathItemMatch[] | undefined {
    // Root server matches are collected first so that when `findTargetPath()` breaks a tie
    // between equally-specific matches, the last one -- the server defined closest to the
    // operation -- wins.
    const annotatedPaths = [
      ...(this.findRootServerOperationMatches(url) || []),
      ...this.findOverriddenServerOperationMatches(url),
    ];
    if (!annotatedPaths.length) return undefined;

    return annotatedPaths;
  }

  /**
   * Find matches for a URL against paths as they are served by the root-level `servers`.
   */
  private findRootServerOperationMatches(url: string): PathItemMatch[] | undefined {
    let origin: string;
    let hostname: string;
    try {
      ({ origin, hostname } = new URL(url));
    } catch {
      // User-supplied URLs can be incomplete or invalid; treat them as a non-match.
      return undefined;
    }

    const originRegExp = new RegExp(escapeRegExp(origin), 'i');
    const { servers, paths } = this.api;

    let matchedServer: ServerObject | undefined;

    if (!servers || !servers.length) {
      // If this API definition doesn't have any servers set up let's treat it as if it were
      // https://example.com because that's the default origin we add in `normalizedUrl` under the
      // same circumstances. Without this we won't be able to match paths within what is otherwise
      // a valid OpenAPI definition.
      matchedServer = {
        url: 'https://example.com',
      };
    } else {
      matchedServer = servers.find(s => originRegExp.exec(this.replaceUrl(s.url, s.variables || {})));
      if (!matchedServer) {
        const hostnameRegExp = new RegExp(escapeRegExp(hostname));
        matchedServer = servers.find(s => hostnameRegExp.exec(this.replaceUrl(s.url, s.variables || {})));
      }
    }

    const substituted = matchedServer ? this.splitURLOnSubstitutedServer(url, matchedServer) : undefined;
    let target = substituted?.pathName ? substituted : undefined;

    // If we **still** haven't found a matching server, then the OAS server URLs might have server
    // variables in them and we should loosen those up into regex to try to discover a matching
    // path. For example if an OAS has `https://{region}.node.example.com/v14` set as its server
    // URL and the user's `region` is `us`, we'd be trying to locate `us.node.example.com` inside
    // a https://eu.node.example.com/v14/api/esm URL -- which won't work. Loosened into the
    // `https://([-_a-zA-Z0-9:.[\\]]+).node.example.com/v14` regex, it will.
    if (!target) {
      for (const server of servers || []) {
        if (!transformURLIntoRegex(server.url)) continue;
        target = this.splitURLOnServerRegex(url, server);
        if (target) break;
      }

      if (!target) {
        const rootServer = (servers || []).find(server => !transformURLIntoRegex(server.url));
        target = rootServer ? this.splitURLOnServerRegex(url, rootServer) : undefined;
      }
    }

    if (!target || !paths) return undefined;

    // Path Item `$ref`s hide HTTP methods behind the pointer. Resolve them for matching so
    // `filterPathMethods()` can see `get`/`post`/etc. Do not mutate `this.api.paths` — callers
    // may still need the authored `$ref`. Methods governed by path-item or operation `servers`
    // stay out of this root-server pass; `findOverriddenServerOperationMatches()` owns those.
    const resolvedPaths: PathsObject = {};
    Object.keys(paths).forEach(path => {
      const rawPathItem = paths[path];
      const pathItem = dereferenceRef(rawPathItem, this.api);
      if (!pathItem || isRef(pathItem)) {
        resolvedPaths[path] = rawPathItem;
        return;
      }

      resolvedPaths[path] = this.pathItemForRootServerMatching(pathItem);
    });

    const annotatedPaths = generatePathMatches(resolvedPaths, target.pathName || '/', target.origin);
    if (!annotatedPaths.length) return undefined;

    return annotatedPaths;
  }

  /**
   * Find matches for a URL against paths whose operations override the root-level `servers` with
   * path-item or operation-level `servers`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.1.0#path-item-object}
   */
  private findOverriddenServerOperationMatches(url: string): PathItemMatch[] {
    const { paths } = this.api;
    const matches: PathItemMatch[] = [];
    if (!paths) return matches;

    Object.keys(paths).forEach(path => {
      const rawPathItem = paths[path] as PathItemObject | undefined;
      if (!rawPathItem) return;

      // Most paths don't override the root servers, so before doing any allocation or
      // dereferencing work make sure this one might: it declares path-item or operation servers,
      // or hides them behind a `$ref` that we'd have to resolve to know.
      let mayHaveOverrides = isRef(rawPathItem) || !!rawPathItem.servers?.length;
      if (!mayHaveOverrides) {
        for (const entry of listPathItemOperations(rawPathItem, this.api)) {
          if (isRef(entry.operation) || entry.operation.servers?.length) {
            mayHaveOverrides = true;
            break;
          }
        }
      }

      if (!mayHaveOverrides) return;

      const pathItem = dereferenceRef(rawPathItem, this.api);
      if (!pathItem || isRef(pathItem)) return;

      // Group this path's operations by the server list that governs them, following OpenAPI
      // server precedence: operation-level servers, then path-item servers. Operations with
      // neither are served by the root-level servers and are already covered by
      // `findRootServerOperationMatches()`.
      const groups = new Map<string, { pathItem: PathItemObject; servers: ServerObject[] }>();
      listPathItemOperations(pathItem, this.api).forEach(entry => {
        const operation = dereferenceRef(entry.operation, this.api);
        if (!operation || isRef(operation)) return;

        const servers = operation.servers?.length
          ? operation.servers
          : pathItem.servers?.length
            ? pathItem.servers
            : undefined;
        if (!servers) return;

        const key = JSON.stringify(servers);
        let group = groups.get(key);
        if (!group) {
          group = { pathItem: {}, servers };
          groups.set(key, group);
        }
        assignPathItemOperation(group.pathItem, entry, operation);
      });

      groups.forEach(({ pathItem: groupedPathItem, servers }) => {
        for (const server of servers) {
          const target = this.splitURLIntoOriginAndPathName(url, server);
          if (!target) continue;

          const annotatedPaths = generatePathMatches(
            { [path]: groupedPathItem } as PathsObject,
            target.pathName || '/',
            target.origin,
          );

          if (annotatedPaths.length) {
            matches.push(...annotatedPaths);
            return;
          }
        }
      });
    });

    return matches;
  }

  /**
   * Return a Path Item containing only operations served by root-level `servers`. Path-item and
   * operation `servers` take precedence, so those methods must not also match a root-server URL.
   */
  private pathItemForRootServerMatching(pathItem: PathItemObject): PathItemObject {
    const hasPathItemServers = Boolean(pathItem.servers?.length);
    const filtered = clonePathItem(pathItem);

    listPathItemOperations(filtered, this.api).forEach(entry => {
      const operation = dereferenceRef(entry.operation, this.api);
      if (!operation || isRef(operation)) {
        if (hasPathItemServers) {
          removePathItemOperation(filtered, entry);
        }
        return;
      }

      if (operation.servers?.length || hasPathItemServers) {
        removePathItemOperation(filtered, entry);
      }
    });

    return filtered;
  }

  /**
   * Split a URL on a server URL, trying the server URL with its variables filled in with their
   * defaults first and then with its variables loosened into regex.
   */
  private splitURLIntoOriginAndPathName(url: string, server: ServerObject): ServerURLSplit | undefined {
    return this.splitURLOnSubstitutedServer(url, server) || this.splitURLOnServerRegex(url, server);
  }

  /**
   * Try to split a URL on a server URL with its variables filled in with their defaults.
   */
  private splitURLOnSubstitutedServer(url: string, server: ServerObject): ServerURLSplit | undefined {
    try {
      const substitutedUrl = this.replaceUrl(server.url, server.variables || {});
      if (!substitutedUrl) {
        // A root server (`/`) substitutes down to an empty string, which as a regex matches
        // everywhere, including inside `://`.
        return { origin: substitutedUrl, pathName: new URL(url).pathname };
      }

      const [, pathName] = url.split(new RegExp(escapeRegExp(substitutedUrl), 'i'));
      if (pathName !== undefined) {
        return { origin: substitutedUrl, pathName };
      }
    } catch {
      // A server URL that can't be expressed as regex shouldn't fail the whole lookup.
    }

    return undefined;
  }

  /**
   * Try to split a URL on a server URL with its variables loosened into regex, so URLs that use
   * non-default variable values still resolve.
   */
  private splitURLOnServerRegex(url: string, server: ServerObject): ServerURLSplit | undefined {
    try {
      const regex = transformURLIntoRegex(server.url);
      if (!regex) {
        // An empty regex (a root server URL) would match everywhere, including inside `://`.
        return { origin: server.url, pathName: new URL(url).pathname };
      }

      if (new RegExp(regex).exec(url)) {
        return { origin: server.url, pathName: url.split(new RegExp(regex)).slice(-1).pop() || '' };
      }
    } catch {
      // Same as above.
    }

    return undefined;
  }

  /**
   * Discover an operation in an OAS from a fully-formed URL and HTTP method. Will return an object
   * containing a `url` object and another one for `operation`. This differs from `getOperation()`
   * in that it does not return an instance of the `Operation` class.
   *
   * @param url A full URL to look up.
   * @param method The cooresponding HTTP method to look up.
   */
  findOperation(url: string, method: OperationMethod): OperationMatch | undefined {
    const annotatedPaths = this.findOperationMatches(url);
    if (!annotatedPaths) {
      return undefined;
    }

    const matches = filterPathMethods(annotatedPaths, method, this.api);
    if (!matches.length) return undefined;
    return findTargetPath(matches);
  }

  /**
   * Discover an operation in an OAS from a fully-formed URL without an HTTP method. Will return an
   * object containing a `url` object and another one for `operation`.
   *
   * @param url A full URL to look up.
   */
  findOperationWithoutMethod(url: string): PathItemMatch | undefined {
    const annotatedPaths = this.findOperationMatches(url);
    if (!annotatedPaths) {
      return undefined;
    }

    return findTargetPath(annotatedPaths);
  }

  /**
   * Retrieve an operation in an OAS from a fully-formed URL and HTTP method. Differs from
   * `findOperation` in that while this method will return an `Operation` instance,
   * `findOperation()` does not.
   *
   * @param url A full URL to look up.
   * @param method The cooresponding HTTP method to look up.
   */
  getOperation(url: string, method: OperationMethod): Operation | undefined {
    const op = this.findOperation(url, method);
    if (op === undefined) {
      return undefined;
    }

    return this.operation(op.url.nonNormalizedPath, method);
  }

  /**
   * Retrieve an operation in an OAS by an `operationId`.
   *
   * If an operation does not have an `operationId` one will be generated in place, using the
   * default behavior of `Operation.getOperationId()`, and then asserted against your query.
   *
   * Note that because `operationId`s are unique that uniqueness does include casing so the ID
   * you are looking for will be asserted as an exact match.
   *
   * @see {Operation.getOperationId()}
   * @param id The `operationId` to look up.
   */
  getOperationById(id: string): Operation | Webhook | undefined {
    for (const collection of [this.getPaths(), this.getWebhooks()]) {
      for (const operations of Object.values(collection)) {
        const found = Object.values(operations).find(operation => operation.getOperationId() === id);
        if (found) {
          return found;
        }
      }
    }

    return undefined;
  }

  /**
   * With an object of user information, retrieve the appropriate API auth keys from the current
   * OAS definition.
   *
   * @see {@link https://docs.readme.com/docs/passing-data-to-jwt}
   * @param user User
   * @param selectedApp The user app to retrieve an auth key for.
   */
  getAuth(user: User, selectedApp?: number | string): AuthForHAR {
    if (!this.api?.components?.securitySchemes) {
      return {};
    }

    return getAuth(this.api, user, selectedApp);
  }

  /**
   * Determine if a security scheme exists within the API definition.
   *
   * @see {@link https://spec.openapis.org/oas/v3.0.0.html#security-scheme-object}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#security-scheme-object}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#security-scheme-object}
   * @param name The name of the security scheme to check for.
   */
  hasSecurityScheme(name: string): boolean {
    return Boolean(this.api?.components?.securitySchemes?.[name]);
  }

  /**
   * Retrieve a security scheme from the API definition.
   *
   * If the found security scheme is a `$ref` pointer it will be lazily dereferenced; if the scheme
   * cannot be resolved after that process (eg. it's circular or is an invalid `$ref`) then
   * `undefined` will be returned.
   *
   * @see {@link https://spec.openapis.org/oas/v3.0.0.html#security-scheme-object}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#security-scheme-object}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#security-scheme-object}
   * @param name The name of the security scheme to retrieve.
   */
  getSecurityScheme(name: string): SecuritySchemeObject | undefined {
    if (!this.hasSecurityScheme(name)) {
      return undefined;
    }

    let scheme = this.api?.components?.securitySchemes?.[name];
    if (!scheme) return undefined;
    if (isRef(scheme)) {
      scheme = dereferenceRef(scheme, this.api);
      if (!scheme || isRef(scheme)) return undefined;
    }

    return scheme;
  }

  /**
   * Returns the `paths` object with every operation mapped to an instance of the `Operation`
   * class, keyed by path and then by the method it was declared under.
   *
   * OpenAPI 3.2 definitions with paths that contain `additionalOperations` entries will be
   * automatically included in this returned dataset.
   *
   * @see {@link https://spec.openapis.org/oas/v3.0.0.html#openapi-object}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#openapi-object}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#openapi-object}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-item-object}
   */
  getPaths(): Record<string, Record<string, Operation>> {
    const { paths } = this.api;
    if (!paths) {
      return {};
    }

    return this.collectOperations(
      Object.keys(paths).filter(path => !path.startsWith('x-')),
      path => paths[path],
      (path, method, operation) => new Operation(this, path, method, operation),
    );
  }

  /**
   * Returns the `webhooks` object with every operation mapped to an instance of the `Webhook`
   * class, keyed by webhook name and then by the method it was declared under.
   *
   * OpenAPI 3.2 definitions with paths that contain `additionalOperations` entries will be
   * automatically included in this returned dataset.
   *
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#openapi-object}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#openapi-object}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-item-object}
   */
  getWebhooks(): Record<string, Record<string, Webhook>> {
    if (!hasWebhooks(this.api)) {
      return {};
    }

    const webhooks = this.api.webhooks;
    return this.collectOperations(
      Object.keys(webhooks),
      id => webhooks[id],
      (id, method, operation) => new Webhook(this, id, method, operation),
    );
  }

  /**
   * Walk path or webhook names and collect every operation on each Path Item.
   *
   * Names and methods come straight out of a user-supplied document, so they're collected into
   * `Map`s and only converted into plain objects at the end. Assigning a key like `__proto__`
   * directly onto a plain object would modify its prototype instead.
   *
   * Path Item `$ref`s are resolved for this accessor only. The target is not written back into
   * the definition — callers (and `getDefinition()`) still need the authored `$ref`.
   *
   */
  private collectOperations<T extends Operation>(
    keys: string[],
    pathItemAt: (key: string) => PathItemObject | undefined,
    create: (key: string, method: string, operation: OperationObject) => T,
  ): Record<string, Record<string, T>> {
    const collected = new Map<string, Map<string, T>>();

    keys.forEach(key => {
      const operations = new Map<string, T>();
      const pathItem = dereferenceRef(pathItemAt(key), this.api);
      if (pathItem && !isRef(pathItem)) {
        listPathItemOperations(pathItem, this.api).forEach(entry => {
          const operation = dereferenceRef(entry.operation, this.api);
          if (!operation) {
            return;
          }

          operations.set(entry.method, create(key, entry.method, operation));
        });
      }

      collected.set(key, operations);
    });

    return Object.fromEntries(Array.from(collected, ([key, operations]) => [key, Object.fromEntries(operations)]));
  }

  /**
   * Remove a path, and every operation on it, from the API definition.
   *
   * The definition is modified in place, and components or tags that were only used by the removed
   * path are left alone. If you need those cleaned up as well, use `oas/pruner`.
   *
   * If the path is a Path Item `$ref`, only the `$ref` entry is removed from `paths`. The Path Item
   * that it points to is left in place.
   *
   * Nothing else in the definition is updated to match. A `$ref`, or a link's `operationRef` or
   * `operationId`, that points at the removed path is left as it is and will no longer resolve.
   * `oas/pruner` rejects a removal that would break a `$ref`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.0.0.html#paths-object}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#paths-object}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#paths-object}
   * @param path Path to remove, exactly as it is keyed in `paths`.
   * @returns Whether a path was removed.
   */
  removePath(path: string): boolean {
    // `paths` may also hold specification extensions, which `getPaths()` doesn't treat as paths.
    if (path.startsWith('x-')) {
      return false;
    }

    return this.removePathItem(this.api.paths, path);
  }

  /**
   * Remove a single operation from a path in the API definition.
   *
   * For OpenAPI 3.2 definitions this can also remove operations that are defined within a Path
   * Item's `additionalOperations` map by supplying the method that they were defined under
   * (eg. `COPY`). Removing the last `additionalOperations` entry also removes the map.
   *
   * The definition is modified in place. The Path Item stays in `paths`, along with anything else
   * it declares (`parameters`, `servers`, …), even when its last operation is removed. Use
   * `.removePath()` to remove the whole path. Components or tags that were only used by the
   * removed operation are left alone. If you need those cleaned up as well, use `oas/pruner`.
   *
   * Nothing else in the definition is updated to match. A `$ref`, or a link's `operationRef` or
   * `operationId`, that points at the removed operation is left as it is and will no longer
   * resolve. `oas/pruner` rejects a removal that would break a `$ref`.
   *
   * If the Path Item is a `$ref`, the operation is removed from the Path Item that it references,
   * which is where `.operation()` and `.getPaths()` read it from. That Path Item may be a component
   * or another path, and it may be shared, in which case the operation is removed from everything
   * that references it.
   *
   * Operations declared next to a `$ref` are never removed, whether or not the `$ref` resolves,
   * because `.getPaths()` does not list them. `.operation()` does return one that is next to a
   * `$ref` that is external or does not resolve, and that operation cannot be removed here.
   *
   * @see {@link https://spec.openapis.org/oas/v3.0.0.html#path-item-object}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#path-item-object}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-item-object}
   * @param path Path containing the operation, exactly as it is keyed in `paths`.
   * @param method HTTP method of the operation to remove. Casing does not matter.
   * @returns Whether an operation was removed.
   */
  removeOperation(path: string, method: OperationMethod): boolean {
    if (path.startsWith('x-')) {
      return false;
    }

    return this.removeOperationFromPathItem(this.api.paths, path, method);
  }

  /**
   * Remove a webhook, and every operation on it, from the API definition. Supply a method to
   * remove only that operation from the webhook.
   *
   * Removing a single operation behaves like `.removeOperation()` does for paths: OpenAPI 3.2
   * `additionalOperations` entries can be removed, the webhook itself stays in `webhooks` even when
   * its last operation is removed, and an operation that the webhook gets through a `$ref` is
   * removed from the referenced Path Item, which may be a component or a path, for everything that
   * references it. Operations declared next to a `$ref` are never removed.
   *
   * If the webhook is a Path Item `$ref`, removing the whole webhook only removes the `$ref` entry
   * from `webhooks`. The Path Item that it points to is left in place.
   *
   * The definition is modified in place, and components or tags that were only used by what was
   * removed are left alone. If you need those cleaned up as well, use `oas/pruner`.
   *
   * Nothing else in the definition is updated to match. A `$ref` that points at what was removed is
   * left as it is and will no longer resolve. `oas/pruner` rejects a removal that would break a
   * `$ref`.
   *
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#oas-webhooks}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#oas-webhooks}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#path-item-object}
   * @param name Webhook to remove, or that contains the operation to remove, exactly as it is
   *    keyed in `webhooks`.
   * @param method HTTP method of the operation to remove. Casing does not matter. If this is not
   *    supplied the whole webhook is removed.
   * @returns Whether a webhook or operation was removed.
   */
  removeWebhook(name: string, method?: OperationMethod): boolean {
    const webhooks = hasWebhooks(this.api) ? this.api.webhooks : undefined;
    if (method === undefined) {
      return this.removePathItem(webhooks, name);
    }

    return this.removeOperationFromPathItem(webhooks, name, method);
  }

  /**
   * Delete a Path Item from `paths` or `webhooks`.
   *
   */
  private removePathItem(pathItems: object | undefined, name: string): boolean {
    if (!hasOwnEntry(pathItems, name)) {
      return false;
    }

    delete pathItems[name];
    clearAnalyzerCache(this.api);
    return true;
  }

  /**
   * Delete an operation from a Path Item in `paths` or `webhooks`.
   *
   * A Path Item `$ref` is followed to the Path Item that it references, and the operation is
   * deleted from that shared target. This is the same Path Item that `.getPaths()` and
   * `.getWebhooks()` read operations from, so what they list is what can be removed.
   *
   */
  private removeOperationFromPathItem(pathItems: object | undefined, name: string, method: OperationMethod): boolean {
    // Untyped callers can get here without a usable method.
    if (typeof method !== 'string' || !hasOwnEntry(pathItems, name)) {
      return false;
    }

    const pathItem = this.resolvePathItemInPlace(pathItems[name]);
    const entry = findPathItemOperation(pathItem, this.api, method);
    if (!pathItem || !entry) {
      return false;
    }

    removePathItemOperation(pathItem, entry);
    clearAnalyzerCache(this.api);
    return true;
  }

  /**
   * Follow a Path Item `$ref` the way `dereferenceRef()` does, but return the Path Item that is
   * within the definition instead of a copy of it, so it can be modified.
   *
   * A `$ref` that is external, circular, or does not resolve has no Path Item to return. Operations
   * declared next to a `$ref` are never treated as its Path Item, because `.getPaths()` and
   * `.getWebhooks()` never list them.
   *
   */
  private resolvePathItemInPlace(pathItem: unknown): PathItemObject | undefined {
    const seenRefs = new Set<string>();
    let current = pathItem;

    while (isRef(current)) {
      if (seenRefs.has(current.$ref)) {
        return undefined;
      }

      seenRefs.add(current.$ref);
      current = findOwnRef(current.$ref, this.api);
    }

    return current && typeof current === 'object' ? (current as PathItemObject) : undefined;
  }

  /**
   * Return an array of all tag names that exist on this API definition.
   *
   * If the API definition uses the `x-disable-tag-sorting` extension then tags will be returned in
   * the order they're defined.
   *
   * @see {@link https://spec.openapis.org/oas/v3.0.0.html#oasTags}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#oasTags}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#operation-tags}
   * @param setIfMissing If a tag is not present on an operation that operations path will be added
   *    into the list of tags returned.
   */
  getTags(setIfMissing = false): string[] {
    const allTags = new Set<string>();

    const oasTags = this.api.tags?.map(tag => tag.name) || [];

    const disableTagSorting = getExtension('disable-tag-sorting', this.api);

    [this.getPaths(), this.getWebhooks()].forEach(collection => {
      Object.entries(collection).forEach(([path, operations]) => {
        Object.values(operations).forEach(operation => {
          const tags = operation.getTags();
          if (setIfMissing && !tags.length) {
            allTags.add(path);
            return;
          }

          tags.forEach(tag => {
            allTags.add(tag.name);
          });
        });
      });
    });

    // Tags that exist only on the endpoint
    const endpointTags: string[] = [];
    // Tags that the user has defined in the `tags` array
    const tagsArray: string[] = [];

    // Distinguish between which tags exist in the `tags` array and which tags
    // exist only at the endpoint level. For tags that exist only at the
    // endpoint level, we'll just tack that on to the end of the sorted tags.
    if (disableTagSorting) {
      return Array.from(allTags);
    }

    Array.from(allTags).forEach(tag => {
      if (oasTags.includes(tag)) {
        tagsArray.push(tag);
      } else {
        endpointTags.push(tag);
      }
    });

    let sortedTags = tagsArray.toSorted((a, b) => {
      return oasTags.indexOf(a) - oasTags.indexOf(b);
    });

    sortedTags = sortedTags.concat(endpointTags);

    return sortedTags;
  }

  /**
   * Determine if a given a custom specification extension exists within the API definition.
   *
   * @see {@link https://spec.openapis.org/oas/v3.0.3.html#specification-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#specification-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#specification-extensions}
   * @param extension Specification extension to lookup.
   */
  hasExtension(extension: string): boolean {
    return hasRootExtension(extension, this.api);
  }

  /**
   * Retrieve a custom specification extension off of the API definition.
   *
   * @see {@link https://spec.openapis.org/oas/v3.0.3.html#specification-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#specification-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#specification-extensions}
   * @param extension Specification extension to lookup.
   */
  getExtension(extension: string | keyof Extensions, operation?: Operation): any {
    return getExtension(extension, this.api, operation);
  }

  /**
   * Determine if a given OpenAPI custom extension is valid or not.
   *
   * @see {@link https://docs.readme.com/docs/openapi-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.0.3.html#specification-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#specification-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#specification-extensions}
   * @param extension Specification extension to validate.
   * @throws
   */
  validateExtension(extension: keyof Extensions): void {
    if (this.hasExtension('x-readme')) {
      const data = this.getExtension('x-readme') satisfies Extensions;
      if (typeof data !== 'object' || Array.isArray(data) || data === null) {
        throw new TypeError('"x-readme" must be of type "Object"');
      }

      if (extension in data) {
        if ([CODE_SAMPLES, HEADERS, PARAMETER_ORDERING, SAMPLES_LANGUAGES].includes(extension)) {
          if (data[extension] !== undefined) {
            if (!Array.isArray(data[extension])) {
              throw new TypeError(`"x-readme.${extension}" must be of type "Array"`);
            }

            if (extension === PARAMETER_ORDERING) {
              validateParameterOrdering(data[extension], `x-readme.${extension}`);
            }
          }
        } else if (extension === OAUTH_OPTIONS) {
          if (typeof data[extension] !== 'object') {
            throw new TypeError(`"x-readme.${extension}" must be of type "Object"`);
          }
        } else if (extension === STATUS_URL) {
          if (typeof data[extension] !== 'string') {
            throw new TypeError(`"x-readme.${extension}" must be of type "String"`);
          }
        } else if (typeof data[extension] !== 'boolean') {
          throw new TypeError(`"x-readme.${extension}" must be of type "Boolean"`);
        }
      }
    }

    // If the extension isn't grouped under `x-readme`, we need to look for them with `x-` prefixes.
    if (this.hasExtension(`x-${extension}`)) {
      const data = this.getExtension(`x-${extension}`);
      if ([CODE_SAMPLES, HEADERS, PARAMETER_ORDERING, SAMPLES_LANGUAGES].includes(extension)) {
        if (!Array.isArray(data)) {
          throw new TypeError(`"x-${extension}" must be of type "Array"`);
        }

        if (extension === PARAMETER_ORDERING) {
          validateParameterOrdering(data, `x-${extension}`);
        }
      } else if (extension === OAUTH_OPTIONS) {
        if (typeof data !== 'object') {
          throw new TypeError(`"x-${extension}" must be of type "Object"`);
        }
      } else if (extension === STATUS_URL) {
        if (typeof data !== 'string') {
          throw new TypeError(`"x-${extension}" must be of type "String"`);
        }
      } else if (typeof data !== 'boolean') {
        throw new TypeError(`"x-${extension}" must be of type "Boolean"`);
      }
    }
  }

  /**
   * Validate all of our custom or known OpenAPI extensions, throwing exceptions when necessary.
   *
   * @see {@link https://docs.readme.com/docs/openapi-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.0.3.html#specification-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#specification-extensions}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#specification-extensions}
   */
  validateExtensions(): void {
    Object.keys(extensionDefaults).forEach(extension => {
      this.validateExtension(extension as keyof Extensions);
    });
  }
}
