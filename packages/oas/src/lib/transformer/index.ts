import type {
  ComponentsObject,
  OpenAPIDocument,
  OperationObject,
  PathItemObject,
  SecurityRequirementObject,
} from '../../types.js';

import jsonPointer from 'jsonpointer';

import { query } from '../../analyzer/util.js';
import { Operation } from '../../operation/index.js';
import { hasWebhooks, isOpenAPI32, isRef } from '../../types.js';
import { findDiscriminatorChildren } from '../build-discriminator-one-of.js';
import { isHttpMethod, isPathName, listPathItemOperations, removePathItemOperation } from '../path-item-operations.js';
import { decodePointer, encodePointer } from '../refs.js';

import { OperationSelection } from './operation-selection.js';

interface OpenAPITransformerOptions {
  /** Whether selected paths, operations, and webhooks should be retained or removed. */
  mode: 'prune' | 'reduce';
}

/**
 * Internal engine for selecting operations and transforming an OpenAPI definition down to its
 * reachable paths, webhooks, components, and tags. Extended by `OpenAPIPruner` and
 * `OpenAPIReducer`.
 */
export class OpenAPITransformer {
  private definition: OpenAPIDocument;

  private readonly mode: 'prune' | 'reduce';

  /**
   * A collection of `$ref` pointers that are used within our transformed API definition. This is
   * used to ensure that all referenced schemas are retained in our resulting API definition. Not
   * retaining them would result in an invalid OpenAPI definition.
   */
  private $refs: Set<string> = new Set();

  /** Inheritance dependencies discovered by the same helper used for JSON Schema generation. */
  private discriminatorChildrenByParentRef = new Map<string, string[]>();

  /**
   * The OpenAPI 3.2 `$self` URI of the definition, if it has one. A `$ref` that targets this URI
   * is a reference into the definition itself.
   */
  private readonly selfURI: URL | null;

  /**
   * A collection of OpenAPI tags that are used within the transformed API definition.
   */
  private usedTags: Set<string> = new Set();

  /**
   * A collection of OpenAPI paths and operations that are cross-referenced from any other paths
   * and operations that we're retaining. This collection is used to ensure that those operations
   * are retained in our resulting API definition. Not retaining them would result in an invalid
   * OpenAPI definition.
   *
   * A `*` method means the entire Path Item is referenced (e.g. `$ref: '#/paths/~1pets'`).
   */
  private retainPathMethods: Set<`${string}|${string}`> = new Set();

  /**
   * Paths whose Path Item *fields* (parameters, servers, summary, …) are referenced without
   * targeting a specific operation. The path container must remain even if every HTTP operation is
   * filtered out.
   */
  private retainPathContainers: Set<string> = new Set();

  /**
   * A collection of OpenAPI webhook names and methods that are cross-referenced from any other
   * schemas. This collection, like `retainPathMethods`, is used to ensure that those operations are
   * retained in our resulting API definition. Not retaining them would result in an invalid
   * OpenAPI definition.
   *
   * A `*` method means the entire webhook Path Item is referenced (e.g. `$ref: '#/webhooks/newPet'`).
   */
  private retainWebhookMethods: Set<`${string}|${string}`> = new Set();

  /**
   * Webhooks whose Path Item fields are referenced without targeting a specific operation.
   */
  private retainWebhookContainers: Set<string> = new Set();

  /** An array of OpenAPI tags selected for the current transformation. */
  private tagSelection: string[] = [];

  /** A collection of operation IDs selected for the current transformation. */
  private operationIdSelection = new Set<string>();

  /** A collection of OpenAPI paths and operations selected for the current transformation. */
  private pathSelection = new OperationSelection();

  /** A collection of OpenAPI webhooks selected for the current transformation. */
  private webhookSelection = new OperationSelection();

  private hasTagSelection: boolean = false;
  private hasOperationIdSelection: boolean = false;
  private hasPathSelection: boolean = false;
  private hasWebhookSelection: boolean = false;

  /**
   * @param definition OpenAPI definition to transform.
   * @param options Transformation mode.
   */
  protected constructor(definition: OpenAPIDocument, options: OpenAPITransformerOptions) {
    this.definition = structuredClone(definition);
    this.mode = options.mode;
    this.selfURI = this.parseSelfURI();

    const { children, refs } = findDiscriminatorChildren(this.definition);
    children.forEach((childNames, parentName) => {
      const parentRef = refs.get(parentName);
      if (parentRef) {
        this.discriminatorChildrenByParentRef.set(
          parentRef,
          childNames.flatMap(name => refs.get(name) ?? []),
        );
      }
    });
  }

  /**
   * Select an OpenAPI tag. Operations with this tag are retained when reducing and removed when
   * pruning. Tag casing does not matter.
   *
   * @param tag Tag to select.
   */
  protected selectTag(tag: string): void {
    this.tagSelection.push(tag.toLowerCase());
  }

  /**
   * Select an entire OpenAPI path and all operations that it contains. Selected paths are retained
   * when reducing and removed when pruning. Path casing does not matter.
   *
   * @param path Path to select.
   */
  protected selectPath(path: string): void {
    this.pathSelection.addAll(path);
  }

  /**
   * Select a single OpenAPI operation. Selected operations are retained when reducing and removed
   * when pruning. Path and method casing does not matter.
   *
   * In reduce mode, selecting an operation after its entire path replaces the all-operation
   * selection with that operation and any operations selected afterward. Prune mode keeps the
   * entire path selected.
   *
   * @param path Path containing the operation.
   * @param method HTTP method of the operation to select.
   */
  protected selectOperation(path: string, method: string): void {
    if (this.mode === 'reduce' && this.pathSelection.matchesAll(path)) {
      this.pathSelection.clear(path);
    }

    this.pathSelection.addOperation(path, method);
  }

  /**
   * Select an OpenAPI operation by its operation ID. IDs are matched exactly and are generated
   * from the operation path and method when one is not authored in the definition.
   *
   * @param operationId Operation ID to select.
   */
  protected selectOperationId(operationId: string): void {
    this.operationIdSelection.add(operationId);
  }

  /**
   * Select an OpenAPI webhook or one of its operations. Selected webhooks are retained when
   * reducing and removed when pruning. Webhook and method casing does not matter.
   *
   * @param webhookName Webhook to select.
   * @param method Optional HTTP method of an individual webhook operation to select.
   */
  protected selectWebhook(webhookName: string, method?: string): void {
    if (!method) {
      this.webhookSelection.addAll(webhookName);
      return;
    }

    if (this.mode === 'reduce' && this.webhookSelection.matchesAll(webhookName)) {
      this.webhookSelection.clear(webhookName);
    }

    this.webhookSelection.addOperation(webhookName, method);
  }

  /** Transform the OpenAPI definition according to the configured mode and selections. */
  protected transform(): OpenAPIDocument {
    if (!this.definition.openapi) {
      throw new Error('Sorry, only OpenAPI definitions are supported.');
    }

    this.hasTagSelection = Boolean(this.tagSelection.length);
    this.hasOperationIdSelection = this.operationIdSelection.size > 0;
    this.hasPathSelection = this.pathSelection.hasSelections;
    this.hasWebhookSelection = this.webhookSelection.hasSelections;

    // Retain any root-level security definitions, regardless if they're used or not on operations
    // that we're retaining.
    if ('security' in this.definition) {
      this.retainSecurityRequirements(this.definition.security);
    }

    this.walkPaths();
    this.walkWebhooks();

    // Recursively accumulate any components that are in use.
    this.$refs.forEach($ref => {
      this.accumulateUsedRefs(this.definition, this.$refs, $ref);
    });

    this.$refs.forEach(ref => {
      this.recordPathRef(ref);
      this.recordWebhookRef(ref);
    });

    this.retainReferencedOperationDependencies();

    /**
     * @fixme Resolve referenced Path Items so their operations can be transformed individually.
     * Targets of those `$ref`s are already retained (see `retainReferencedPathItem`).
     */
    this.transformPaths();
    this.transformWebhooks();
    this.removeEmptiedPathsAndWebhooks();

    this.retainCallbackOperations();

    // Require at least one path or one webhook in the result.
    const definition = this.definition;
    const hasPaths = Object.keys(definition.paths ?? {}).some(isPathName);
    const webhooksLeft = hasWebhooks(definition) && Object.keys(definition.webhooks).length > 0;

    // If we don't have any paths or webhooks left, retain the reducer's no-match error to help catch
    // invalid selections. An empty definition is valid OpenAPI so we allow it when pruning.
    if (this.mode === 'reduce' && !hasPaths && !webhooksLeft) {
      throw new Error(
        'All paths and webhooks in the API definition were removed. Did you supply the right path, operation, or webhook to reduce by?',
      );
    }

    this.retainReferencedPathItemOperations();
    this.retainSecuritySchemeRefs();

    // Remove any unused components.
    if ('components' in this.definition) {
      Object.keys(this.definition.components || {}).forEach(componentType => {
        if (componentType.startsWith('x-')) return;

        Object.keys(this.definition.components?.[componentType as keyof ComponentsObject] || {}).forEach(component => {
          // Authored `$ref`s JSON-Pointer-encode `/` and `~` in the component name
          // (`foo/bar` → `foo~1bar`). Compare against that encoded form or cleanup
          // deletes a still-referenced target.
          const componentPointer = `#/components/${componentType}/${encodePointer(component)}`;
          const refIsUsed =
            this.$refs.has(componentPointer) ||
            Array.from(this.$refs).some(ref => {
              // Because you can have a `$ref` like `#/components/examples/event-min/value`, which
              // would be accumulated via our `$refs` query, we want to make sure we account for them.
              // If we don't look for these then we'll end up removing them from the transformed
              // definition, resulting in data loss and schema corruption.
              return ref.startsWith(`${componentPointer}/`);
            });

          if (!refIsUsed) {
            const group = this.definition.components?.[componentType as keyof ComponentsObject];
            if (group && typeof group === 'object') {
              delete (group as Record<string, unknown>)[component];
            }
          }
        });

        // If this component group is now empty, delete it.
        if (!Object.keys(this.definition.components?.[componentType as keyof ComponentsObject] || {}).length) {
          delete this.definition.components?.[componentType as keyof ComponentsObject];
        }
      });

      // If this path no longer has any components, delete it.
      if (!Object.keys(this.definition.components || {}).length) {
        delete this.definition.components;
      }
    }

    // Remove any unused tags.
    if ('tags' in this.definition) {
      this.retainParentTags();
      this.definition.tags = (this.definition.tags ?? []).filter(tag => this.usedTags.has(tag.name));

      if (!this.definition.tags?.length) {
        delete this.definition.tags;
      }
    }

    return this.definition;
  }

  /**
   * Recursively process a `$ref` pointer and accumulate any other `$ref` pointers that it or its
   * children use. This handles circular references by skipping `$ref` pointers we have already seen.
   * Additionally when a `$ref` points to `#/paths` we record the used path + method so we can
   * retain cross-operation references within the transformed definition.
   *
   * @param schema JSON Schema object to look for and accumulate any `$ref` pointers that it may have.
   * @param $refs Known set of `$ref` pointers.
   * @param $ref `$ref` pointer to fetch a schema from out of the supplied schema.
   */
  private accumulateUsedRefs(schema: Record<string, unknown>, $refs: Set<string>, $ref: string): void {
    // Record `$ref` pointers aimed at `#/paths` or `#/webhooks` so we can retain any
    // cross-operation or Path Item references.
    this.recordPathRef($ref);
    this.recordWebhookRef($ref);

    // Only a JSON Pointer can be looked up here. A `$ref` to another document, or to a `$anchor`
    // (`#pet`), has nothing in this definition for us to retain.
    let $refSchema: unknown;
    if ($ref === '#' || $ref.startsWith('#/')) $refSchema = jsonPointer.get(schema, $ref.substring(1));
    if ($refSchema === undefined) {
      // If the schema we have wasn't fully dereferenced or bundled for whatever reason and this
      // `$ref` that we have doesn't exist here we shouldn't try to search for more `$ref` pointers
      // in a schema that doesn't exist.
      return;
    }

    const referencedValues = this.findRefs($refSchema);
    // allOf children point back to their parent, so ordinary forward $ref traversal misses them.
    referencedValues.push(...(this.discriminatorChildrenByParentRef.get($ref) ?? []));

    referencedValues.forEach(foundRef => {
      // If we've already processed this `$ref` then don't send us into an infinite loop of processing
      // circular references.
      if ($refs.has(foundRef)) {
        return;
      }

      $refs.add(foundRef);
      this.accumulateUsedRefs(schema, $refs, foundRef);
    });
  }

  /**
   * Query a JSON Schema object for any `$ref` pointers using JSONPath and return any pointers that
   * exist.
   *
   * @see {@link https://datatracker.ietf.org/doc/html/rfc9535}
   * @param schema JSON Schema object to look for any `$ref` pointers within it.
   */
  private queryForRefPointers(schema: any) {
    return query(["$..['$ref']"], schema);
  }

  /**
   * Normalize a value from a `jsonpath-plus` `$ref` query to a `$ref` pointer because JSONPath
   * queries may return the property value or the parent.
   *
   */
  private toRefString(value: unknown): string | null {
    if (typeof value === 'string') {
      return this.normalizeRef(value);
    } else if (value && typeof value === 'object' && '$ref' in value && typeof value.$ref === 'string') {
      return this.normalizeRef(value.$ref);
    }

    return null;
  }

  /**
   * Normalize a `$ref` into this definition to the pointer that it is compared against the keys in
   * the definition with.
   *
   * A `$ref` that addresses this definition by its OpenAPI 3.2 `$self` URI is rewritten into the
   * `#/…` form that every other `$ref` into the definition has. `$self` is the base URI of the
   * definition, so `https://example.com/openapi.json#/components/schemas/Pet` and a relative
   * `openapi.json#/components/schemas/Pet` are the same reference as `#/components/schemas/Pet`.
   *
   * A local `$ref` is then percent-decoded. A `$ref` is a URI reference, so
   * `#/paths/~1pets~1%7Bid%7D` and `#/paths/~1pets~1{id}` are the same pointer. `findRef()`
   * decodes them in the same way. JSON Pointer escapes (`~0`, `~1`) are left in place.
   *
   * A `$ref` into any other document is returned as it was written.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#openapi-object}
   */
  private normalizeRef($ref: string): string {
    const local = this.rewriteSelfRef($ref);
    if (!local.startsWith('#') || !local.includes('%')) {
      return local;
    }

    try {
      return decodeURIComponent(local);
    } catch {
      // Malformed percent-encoding can only match a key as it was written.
      return local;
    }
  }

  /** Rewrite a `$ref` that addresses this definition by its `$self` URI into its `#/…` form. */
  private rewriteSelfRef($ref: string): string {
    const fragmentAt = $ref.indexOf('#');
    if (!this.selfURI || fragmentAt <= 0) {
      return $ref;
    }

    try {
      const target = new URL($ref.slice(0, fragmentAt), this.selfURI);
      return target.href === this.selfURI.href ? $ref.slice(fragmentAt) : $ref;
    } catch {
      return $ref;
    }
  }

  /** Parse the OpenAPI 3.2 `$self` URI of the definition, without its fragment. */
  private parseSelfURI(): URL | null {
    if (!isOpenAPI32(this.definition) || typeof this.definition.$self !== 'string') {
      return null;
    }

    try {
      // `$self` can be relative to wherever the definition was retrieved from, which we don't
      // know. The base that stands in for it is only ever compared against itself.
      const selfURI = new URL(this.definition.$self, 'https://openapi.invalid/');
      selfURI.hash = '';
      return selfURI;
    } catch {
      return null;
    }
  }

  /**
   * Find every reference that a part of the definition makes into the definition: its `$ref`
   * pointers, and the schemas that its discriminators name.
   *
   * @param value Part of the definition to look for references within.
   */
  private findRefs(value: unknown): string[] {
    const $refs: string[] = [];
    this.queryForRefPointers(value).forEach(({ value: ref }) => {
      // Because it's possible to have a schema property named `$ref` that is not a `$ref` pointer,
      // which our JSONPath query would pick up as a false positive, we want to exclude that from
      // `$ref` matching as it's not a reference pointer.
      const refStr = this.toRefString(ref);
      if (refStr) {
        $refs.push(refStr);
      }
    });

    return this.findDiscriminatorRefs(value, $refs);
  }

  /**
   * Find the schemas that discriminators name in `mapping` and, in OpenAPI 3.2, `defaultMapping`.
   * These are schema names or URI references rather than `$ref` pointers, so a schema that is
   * only named there is otherwise seen as unused.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#discriminator-object}
   * @param value Part of the definition to look for discriminators within.
   * @param $refs Collection to add the `$ref` pointers of the named schemas to.
   */
  private findDiscriminatorRefs(value: unknown, $refs: string[] = []): string[] {
    if (!value || typeof value !== 'object') {
      return $refs;
    }

    Object.entries(value).forEach(([key, child]) => {
      // `propertyName` is required, so it tells a Discriminator Object apart from anything else
      // that is under a `discriminator` key, like a schema property of that name.
      if (key === 'discriminator' && typeof child?.propertyName === 'string') {
        const targets: unknown[] =
          child.mapping && typeof child.mapping === 'object' ? Object.values(child.mapping) : [];
        if (isOpenAPI32(this.definition)) {
          targets.push(child.defaultMapping);
        }

        targets.forEach(target => {
          const $ref = this.toSchemaRef(target);
          if ($ref) {
            $refs.push($ref);
          }
        });
      }

      this.findDiscriminatorRefs(child, $refs);
    });

    return $refs;
  }

  /**
   * Resolve a schema that a discriminator names to a `$ref` pointer. A value that is the name of
   * a component schema is that schema, and anything else is a URI reference.
   */
  private toSchemaRef(target: unknown): string | null {
    if (typeof target !== 'string') {
      return null;
    }

    const schemas = this.definition.components?.schemas;
    if (schemas && Object.hasOwn(schemas, target)) {
      return `#/components/schemas/${encodePointer(target)}`;
    }

    const $ref = this.normalizeRef(target);
    return $ref.startsWith('#/') ? $ref : null;
  }

  /**
   * If the given `$ref` points into a path, classify how that path must be retained:
   *
   * - `#/paths/~1pets` — the entire Path Item (operations included)
   * - `#/paths/~1pets/get/...` — a single operation
   * - `#/paths/~1pets/parameters/...` — a Path Item field, so the container must remain
   */
  private parsePathRef(
    $ref: string,
  ):
    | { path: string; retention: 'all' }
    | { path: string; retention: 'operation'; method: string }
    | { path: string; retention: 'container' }
    | null {
    if (typeof $ref !== 'string' || !$ref.startsWith('#/paths/')) {
      return null;
    }

    const match = $ref.match(/^#\/paths\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?(?:\/|$)/);
    if (!match?.[1]) {
      return null;
    }

    const path = decodePointer(match[1]);
    if (!isPathName(path)) return null;

    return { path, ...this.classifyPathItemRef(match[2], match[3]) };
  }

  /**
   * Classify how a `$ref` into a Path Item must be retained from the pointer segments that follow
   * the Path Item key: no segment references the whole Path Item, an HTTP method (or an OpenAPI 3.2
   * `additionalOperations/<METHOD>` pair) references a single operation, and anything else
   * references a Path Item field like `parameters`.
   */
  private classifyPathItemRef(
    segment: string | undefined,
    nextSegment: string | undefined,
  ): { retention: 'all' } | { retention: 'container' } | { method: string; retention: 'operation' } {
    if (!segment) {
      return { retention: 'all' };
    }

    if (isHttpMethod(segment)) {
      return { method: segment, retention: 'operation' };
    }

    if (segment === 'additionalOperations') {
      // A pointer at the `additionalOperations` map itself, rather than an operation within it,
      // needs every operation in that map so we retain the whole Path Item.
      return nextSegment ? { method: decodePointer(nextSegment), retention: 'operation' } : { retention: 'all' };
    }

    return { retention: 'container' };
  }

  /**
   * If the given `$ref` points into webhooks, classify how that webhook must be retained. Same
   * retention rules as {@link parsePathRef}.
   */
  private parseWebhookRef(
    $ref: string,
  ):
    | { name: string; retention: 'all' }
    | { name: string; retention: 'operation'; method: string }
    | { name: string; retention: 'container' }
    | null {
    if (typeof $ref !== 'string' || !$ref.startsWith('#/webhooks/')) {
      return null;
    }

    const match = $ref.match(/^#\/webhooks\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?(?:\/|$)/);
    if (!match?.[1]) {
      return null;
    }

    const name = decodePointer(match[1]);
    return { name, ...this.classifyPathItemRef(match[2], match[3]) };
  }

  /**
   * If a Path Item we must keep is itself a `$ref`, retain that target and walk it for further
   * `$ref`s. `#/paths/~1foo/get/…` (and the webhook equivalent) do not resolve through a
   * ref-only `/foo` via JSON Pointer, so without this the component is deleted while `/foo`
   * remains as a dangling `$ref`.
   */
  private retainReferencedPathItem(pathItem: PathItemObject | undefined): void {
    if (!isRef(pathItem)) {
      return;
    }

    const $ref = this.normalizeRef(pathItem.$ref);
    if (this.$refs.has($ref)) {
      return;
    }

    this.$refs.add($ref);
    this.accumulateUsedRefs(this.definition, this.$refs, $ref);
  }

  /**
   * Record a security scheme so component cleanup keeps it. Scheme names are JSON-Pointer-encoded
   * so they match the same form used for authored `$ref`s (`foo/bar` → `foo~1bar`).
   *
   * An OpenAPI 3.2 security requirement can also identify its scheme with a URI reference
   * (`#/components/securitySchemes/petAuth`). A component with that exact name takes precedence.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#security-requirement-object}
   */
  private retainSecurityScheme(scheme: string): void {
    const schemes = this.definition.components?.securitySchemes;
    if (isOpenAPI32(this.definition) && !(schemes && Object.hasOwn(schemes, scheme))) {
      const $ref = this.normalizeRef(scheme);
      if ($ref.startsWith('#/')) {
        this.$refs.add($ref);
        return;
      }
    }

    this.$refs.add(`#/components/securitySchemes/${encodePointer(scheme)}`);
  }

  /**
   * Keep the tags that a retained tag names as its OpenAPI 3.2 `parent`, and their parents in
   * turn. Removing one would leave the child pointing at a tag that no longer exists.
   *
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#tag-object}
   */
  private retainParentTags(): void {
    if (!isOpenAPI32(this.definition)) {
      return;
    }

    const parents = new Map((this.definition.tags ?? []).map(tag => [tag.name, tag.parent]));

    // Parents are added to the set as it is iterated, so they are visited in turn.
    this.usedTags.forEach(tag => {
      const parent = parents.get(tag);
      if (typeof parent === 'string') {
        this.usedTags.add(parent);
      }
    });
  }

  /** Keep every security scheme named by a security requirement list. */
  private retainSecurityRequirements(security: SecurityRequirementObject[] | undefined): void {
    security?.forEach(requirement => {
      Object.keys(requirement).forEach(scheme => {
        this.retainSecurityScheme(scheme);
      });
    });
  }

  /**
   * Retain the tags and security schemes that are used by the operations on a Path Item that a
   * `$ref` resolves to. Those operations are retained together with the `$ref`, but they are not
   * operations of a path or webhook, so nothing else looks at them. A security requirement names
   * its scheme and an operation names its tags, and neither is a `$ref` that would be followed.
   *
   * The Path Items are the ones that the remaining paths and webhooks `$ref`, every retained
   * `#/components/pathItems` entry, and the ones that those `$ref` in turn.
   */
  private retainReferencedPathItemOperations(): void {
    const visited = new Set<string>();
    const retain = ($ref: string | null): void => {
      if (!$ref?.startsWith('#/') || visited.has($ref)) {
        return;
      }

      visited.add($ref);

      const pathItem: unknown = jsonPointer.get(this.definition, $ref.substring(1));
      if (!pathItem || typeof pathItem !== 'object') {
        return;
      }

      listPathItemOperations(pathItem as PathItemObject, this.definition).forEach(({ operation }) => {
        (operation.tags || []).forEach((tag: string) => {
          this.usedTags.add(tag);
        });

        this.retainSecurityRequirements(operation.security);
      });

      if (isRef(pathItem)) {
        retain(this.toRefString(pathItem));
      }
    };

    const definition = this.definition;
    const pathItems: unknown[] = Object.entries(definition.paths || {}).flatMap(([path, pathItem]) => {
      return isPathName(path) ? [pathItem] : [];
    });

    if (hasWebhooks(definition)) {
      pathItems.push(...Object.values(definition.webhooks));
    }

    pathItems.forEach(pathItem => {
      if (isRef(pathItem)) {
        retain(this.toRefString(pathItem));
      }
    });

    Array.from(this.$refs).forEach($ref => {
      if (/^#\/components\/pathItems\/[^/]+$/.test($ref)) {
        retain($ref);
      }
    });
  }

  /**
   * Retain what the retained security schemes reference, as a Security Scheme component can be a
   * `$ref` to another one. A scheme is retained by the name that a security requirement gives it,
   * and for some operations that happens after every other `$ref` has been followed.
   */
  private retainSecuritySchemeRefs(): void {
    Array.from(this.$refs).forEach($ref => {
      if ($ref.startsWith('#/components/securitySchemes/')) {
        this.accumulateUsedRefs(this.definition, this.$refs, $ref);
      }
    });
  }

  /** Record a `#/paths` `$ref` so the target Path Item or operation is not dropped. */
  private recordPathRef($ref: string): void {
    const parsed = this.parsePathRef($ref);
    if (!parsed) {
      return;
    }

    const pathLC = parsed.path.toLowerCase();
    if (parsed.retention === 'all') {
      this.retainPathMethods.add(`${pathLC}|*`);
    } else if (parsed.retention === 'operation') {
      this.retainPathMethods.add(`${pathLC}|${parsed.method.toLowerCase()}`);
    } else if (!this.retainPathContainers.has(pathLC)) {
      // Field-level pointers keep every sibling Path Item field, so walk those fields for
      // component `$ref`s. Traversing only the pointed-to entry would let component cleanup
      // delete a sibling's target and leave a dangling pointer.
      this.retainPathContainers.add(pathLC);
      this.accumulateContainerFieldRefs(this.findPathItem(parsed.path));
    }

    this.retainReferencedPathItem(this.findPathItem(parsed.path));
  }

  /** Record a `#/webhooks` `$ref` so the target webhook Path Item or operation is not dropped. */
  private recordWebhookRef($ref: string): void {
    const parsed = this.parseWebhookRef($ref);
    if (!parsed) {
      return;
    }

    const nameLC = parsed.name.toLowerCase();
    if (parsed.retention === 'all') {
      this.retainWebhookMethods.add(`${nameLC}|*`);
    } else if (parsed.retention === 'operation') {
      this.retainWebhookMethods.add(`${nameLC}|${parsed.method.toLowerCase()}`);
    } else if (!this.retainWebhookContainers.has(nameLC)) {
      this.retainWebhookContainers.add(nameLC);
      this.accumulateContainerFieldRefs(this.findWebhook(parsed.name));
    }

    this.retainReferencedPathItem(this.findWebhook(parsed.name));
  }

  /** Look up a Path Item by its path, ignoring key casing. */
  private findPathItem(path: string): PathItemObject | undefined {
    const pathLC = path.toLowerCase();
    const key = Object.keys(this.definition.paths || {}).find(candidate => candidate.toLowerCase() === pathLC);
    return key ? this.definition.paths?.[key] : undefined;
  }

  /** Look up a webhook Path Item by name, ignoring key casing. */
  private findWebhook(name: string): PathItemObject | undefined {
    const definition = this.definition;
    if (!hasWebhooks(definition)) {
      return undefined;
    }

    const nameLC = name.toLowerCase();
    const key = Object.keys(definition.webhooks).find(candidate => candidate.toLowerCase() === nameLC);
    return key ? (definition.webhooks[key] as PathItemObject | undefined) : undefined;
  }

  /**
   * Accumulate `$ref` pointers from the Path Item fields we keep when a container is retained
   * (parameters, servers, summary, … — everything except HTTP operations).
   */
  private accumulateContainerFieldRefs(pathItem: PathItemObject | undefined): void {
    if (!pathItem) {
      return;
    }

    if (isRef(pathItem)) {
      const $ref = this.normalizeRef(pathItem.$ref);
      this.$refs.add($ref);
      this.accumulateUsedRefs(this.definition, this.$refs, $ref);
      return;
    }

    Object.entries(pathItem).forEach(([key, value]) => {
      if (isHttpMethod(key) || key === 'additionalOperations' || value === undefined) {
        return;
      }

      this.findRefs(value).forEach(refStr => {
        this.$refs.add(refStr);
        this.accumulateUsedRefs(this.definition, this.$refs, refStr);
      });
    });
  }

  /** Whether any `$ref` requires this path (or one of its operations) to remain. */
  private isPathRetainedByRef(pathLC: string): boolean {
    return (
      this.retainPathContainers.has(pathLC) ||
      Array.from(this.retainPathMethods).some(key => key.startsWith(`${pathLC}|`))
    );
  }

  /** Whether a `$ref` requires this specific path operation — or the entire Path Item — to remain. */
  private isPathOperationRetainedByRef(pathLC: string, methodLC: string): boolean {
    return this.retainPathMethods.has(`${pathLC}|*`) || this.retainPathMethods.has(`${pathLC}|${methodLC}`);
  }

  /**
   * Whether the path container must remain after its operations have been filtered. Whole-path
   * `$ref`s also keep the container (and its operations).
   */
  private isPathContainerKept(pathLC: string): boolean {
    return this.retainPathContainers.has(pathLC) || this.retainPathMethods.has(`${pathLC}|*`);
  }

  /** Whether any `$ref` requires this webhook (or one of its operations) to remain. */
  private isWebhookRetainedByRef(nameLC: string): boolean {
    return (
      this.retainWebhookContainers.has(nameLC) ||
      Array.from(this.retainWebhookMethods).some(key => key.startsWith(`${nameLC}|`))
    );
  }

  /** Whether a `$ref` requires this specific webhook operation — or the entire webhook — to remain. */
  private isWebhookOperationRetainedByRef(nameLC: string, methodLC: string): boolean {
    return this.retainWebhookMethods.has(`${nameLC}|*`) || this.retainWebhookMethods.has(`${nameLC}|${methodLC}`);
  }

  /**
   * Whether the webhook container must remain after its operations have been filtered.
   */
  private isWebhookContainerKept(nameLC: string): boolean {
    return this.retainWebhookContainers.has(nameLC) || this.retainWebhookMethods.has(`${nameLC}|*`);
  }

  /** Determine whether a path or webhook is excluded in the current transformation mode. */
  private isContainerExcluded(selection: OperationSelection, key: string): boolean {
    if (this.mode === 'prune') {
      return selection.matchesAll(key);
    }

    return !selection.has(key);
  }

  /**
   * Determine whether an operation passes the configured filters before cross-operation references
   * are considered.
   */
  private shouldRetainOperation(
    selection: OperationSelection,
    key: string,
    method: string,
    operation: OperationObject,
  ): boolean {
    if (this.mode === 'reduce') {
      // Reduction filters intersect, so an operation must match every configured filter.
      if (selection.hasSelections && !selection.matches(key, method)) return false;
      if (
        this.hasOperationIdSelection &&
        !this.operationIdSelection.has(Operation.getOperationId(key, method, operation))
      ) {
        return false;
      }
      if (this.hasTagSelection && !(operation.tags || []).some(tag => this.tagSelection.includes(tag.toLowerCase()))) {
        return false;
      }
    } else {
      // Pruning filters are additive, so matching any configured filter removes an operation.
      if (selection.hasSelections && selection.matches(key, method)) return false;
      if (
        this.hasOperationIdSelection &&
        this.operationIdSelection.has(Operation.getOperationId(key, method, operation))
      ) {
        return false;
      }
      if (this.hasTagSelection && (operation.tags || []).some(tag => this.tagSelection.includes(tag.toLowerCase()))) {
        return false;
      }
    }

    // No configured filter excluded this operation, so retain it in the transformed definition.
    return true;
  }

  /** Determine whether a path item contains at least one HTTP operation. */
  private hasOperations(pathItem: PathItemObject | undefined): boolean {
    return listPathItemOperations(pathItem, this.definition).length > 0;
  }

  /**
   * Accumulate any `$ref` pointers that are used by common Path Item parameters.
   *
   * @param parameters Common Path Item parameters to inspect for `$ref` pointers.
   */
  private accumulateParameterRefs(parameters: PathItemObject['parameters'] | undefined): void {
    if (!parameters) {
      return;
    }

    this.findRefs(parameters).forEach(refStr => {
      this.$refs.add(refStr);
      this.accumulateUsedRefs(this.definition, this.$refs, refStr);
    });
  }

  /**
   * Retain what is used by the operations that a filter excluded but that remain in the reduced
   * definition because something else in it references them. `walkPaths()` and `walkWebhooks()`
   * skip these operations, so the components, tags, and security schemes that they use would
   * otherwise be removed from underneath them.
   *
   * What one of these operations uses can reference further operations, so this repeats until it
   * stops finding any.
   */
  private retainReferencedOperationDependencies(): void {
    // The pruner refuses to remove an operation that is referenced, so every operation that it
    // retains has already been walked.
    if (this.mode !== 'reduce') {
      return;
    }

    const retained = new Set<OperationObject>();
    let retainedCount: number;
    do {
      retainedCount = retained.size;

      Object.entries(this.definition.paths || {}).forEach(([path, pathItem]) => {
        if (!isPathName(path)) return;

        const pathLC = path.toLowerCase();
        // A Path Item that is a `$ref` is retained intact, with every operation declared next to
        // the `$ref`.
        const isRetainedIntact = isRef(pathItem) && this.isPathRetainedByRef(pathLC);

        this.retainOperationDependencies(pathItem, retained, methodLC => {
          return isRetainedIntact || this.isPathOperationRetainedByRef(pathLC, methodLC);
        });
      });

      const definition = this.definition;
      if (hasWebhooks(definition)) {
        Object.entries(definition.webhooks).forEach(([webhookName, webhook]) => {
          const nameLC = webhookName.toLowerCase();
          const isRetainedIntact = isRef(webhook) && this.isWebhookRetainedByRef(nameLC);

          this.retainOperationDependencies(webhook, retained, methodLC => {
            return isRetainedIntact || this.isWebhookOperationRetainedByRef(nameLC, methodLC);
          });
        });
      }
    } while (retained.size !== retainedCount);
  }

  /**
   * Retain the tags, security schemes, and `$ref` pointers that are used by the operations on a
   * Path Item that a `$ref` requires to remain.
   *
   * @param pathItem Path Item to look for operations on.
   * @param retained Operations that have already been handled. The ones handled here are added.
   * @param isRetainedByRef Whether a `$ref` requires the operation with this method to remain.
   */
  private retainOperationDependencies(
    pathItem: PathItemObject | undefined,
    retained: Set<OperationObject>,
    isRetainedByRef: (methodLC: string) => boolean,
  ): void {
    if (!pathItem || typeof pathItem !== 'object') {
      return;
    }

    listPathItemOperations(pathItem, this.definition).forEach(({ method, operation }) => {
      if (retained.has(operation) || !isRetainedByRef(method.toLowerCase())) {
        return;
      }

      retained.add(operation);

      (operation.tags || []).forEach((tag: string) => {
        this.usedTags.add(tag);
      });

      this.accumulateParameterRefs(pathItem.parameters);

      this.findRefs(operation).forEach(refStr => {
        this.$refs.add(refStr);
        this.accumulateUsedRefs(this.definition, this.$refs, refStr);
      });

      this.retainSecurityRequirements(operation.security);
    });
  }

  /**
   * Retain the tags and security schemes that are used by the operations within the callbacks that
   * remain in the transformed definition. A callback is never transformed. It remains with the
   * operation or the component that it belongs to, and the `$ref`s within it are followed with
   * theirs, but an operation uses its tags and security schemes by name.
   */
  private retainCallbackOperations(): void {
    const definition = this.definition;
    const knownRefs = new Set(this.$refs);
    const visited = new Set<object>();

    // The same check that component cleanup uses to decide if a component remains.
    const remains = (componentType: string, name: string): boolean => {
      const pointer = `#/components/${componentType}/${encodePointer(name)}`;
      return knownRefs.has(pointer) || Array.from(knownRefs).some($ref => $ref.startsWith(`${pointer}/`));
    };

    // The operations that remain are the ones on the paths and webhooks that remain, on the Path
    // Items that those are a `$ref` to, and on the Path Item components that remain.
    const walked = new Set<object>();
    const walk = (pathItem: unknown): void => {
      if (!pathItem || typeof pathItem !== 'object' || walked.has(pathItem)) {
        return;
      }

      walked.add(pathItem);

      listPathItemOperations(pathItem as PathItemObject, definition).forEach(({ operation }) => {
        this.retainCallbacks(operation.callbacks, visited);
      });

      if (isRef(pathItem)) {
        walk(this.resolveLocalRef(pathItem));
      }
    };

    Object.entries(definition.paths || {}).forEach(([path, pathItem]) => {
      if (isPathName(path)) {
        walk(pathItem);
      }
    });

    if (hasWebhooks(definition)) {
      Object.values(definition.webhooks).forEach(walk);
    }

    const components: { callbacks?: Record<string, unknown>; pathItems?: Record<string, unknown> } =
      definition.components || {};

    Object.entries(components.pathItems || {}).forEach(([name, pathItem]) => {
      if (remains('pathItems', name)) {
        walk(pathItem);
      }
    });

    Object.entries(components.callbacks || {}).forEach(([name, callback]) => {
      if (remains('callbacks', name)) {
        this.retainCallback(callback, visited);
      }
    });

    // A Security Scheme component can be a `$ref` to another one, and the ones that were retained
    // here were retained after `$ref`s were followed.
    Array.from(this.$refs).forEach($ref => {
      if (!knownRefs.has($ref)) {
        this.accumulateUsedRefs(definition, this.$refs, $ref);
      }
    });
  }

  /**
   * Retain the tags and security schemes that are used by the operations within the callbacks of
   * an operation.
   *
   * @param callbacks `callbacks` of an operation.
   * @param visited Callbacks and Path Items that have already been handled.
   */
  private retainCallbacks(callbacks: unknown, visited: Set<object>): void {
    if (!callbacks || typeof callbacks !== 'object') {
      return;
    }

    Object.values(callbacks).forEach(callback => {
      this.retainCallback(callback, visited);
    });
  }

  /**
   * Retain the tags and security schemes that are used by the operations within a callback.
   *
   * @param callback Callback Object, or a `$ref` to one.
   * @param visited Callbacks and Path Items that have already been handled.
   */
  private retainCallback(callback: unknown, visited: Set<object>): void {
    if (!callback || typeof callback !== 'object' || visited.has(callback)) {
      return;
    }

    visited.add(callback);

    if (isRef(callback)) {
      this.retainCallback(this.resolveLocalRef(callback), visited);
      return;
    }

    Object.entries(callback).forEach(([expression, pathItem]) => {
      if (!expression.startsWith('x-')) {
        this.retainCallbackPathItem(pathItem, visited);
      }
    });
  }

  /**
   * Retain the tags and security schemes that are used by the operations on a Path Item within a
   * callback, and by the operations within their callbacks.
   *
   * @param pathItem Path Item Object, which can be a `$ref` to another.
   * @param visited Callbacks and Path Items that have already been handled.
   */
  private retainCallbackPathItem(pathItem: unknown, visited: Set<object>): void {
    if (!pathItem || typeof pathItem !== 'object' || visited.has(pathItem)) {
      return;
    }

    visited.add(pathItem);

    listPathItemOperations(pathItem as PathItemObject, this.definition).forEach(({ operation }) => {
      (operation.tags || []).forEach((tag: string) => {
        this.usedTags.add(tag);
      });

      this.retainSecurityRequirements(operation.security);
      this.retainCallbacks(operation.callbacks, visited);
    });

    // Operations can be declared next to a `$ref` on a Path Item, so this is in addition to them.
    if (isRef(pathItem)) {
      this.retainCallbackPathItem(this.resolveLocalRef(pathItem), visited);
    }
  }

  /** Look up what a `$ref` to somewhere within this definition points to. */
  private resolveLocalRef(value: unknown): unknown {
    const $ref = this.toRefString(value);
    return $ref?.startsWith('#/') ? jsonPointer.get(this.definition, $ref.substring(1)) : undefined;
  }

  /**
   * Walk through the `paths` in our OpenAPI definition and determine which operations we want to
   * retain. Accumulate any `$ref` pointers that they use so their referenced schemas can also be
   * retained in our resulting API definition.
   *
   */
  private walkPaths(): void {
    if (!('paths' in this.definition) || !this.definition.paths) {
      return;
    }

    Object.keys(this.definition.paths).forEach(path => {
      if (!isPathName(path)) return;

      // When only webhooks were requested (no path/operation filter), ignore all paths, but don't
      // delete them yet because a selected webhook may reference one of their operations. We'll
      // remove any that aren't referenced later.
      if (this.mode === 'reduce' && this.hasWebhookSelection && !this.hasPathSelection) {
        return;
      } else if (this.hasPathSelection && this.isContainerExcluded(this.pathSelection, path)) {
        return;
      }

      const pathItem = this.definition.paths?.[path];

      /**
       * Referenced Path Items that remain in the result are preserved intact rather than partially
       * transformed. Retain the target and continue walking any local sibling fields so that we
       * retain their dependencies too.
       * @fixme Resolve referenced Path Items so their operations can be transformed individually.
       */
      if (isRef(pathItem)) {
        const $ref = this.normalizeRef(pathItem.$ref);
        this.$refs.add($ref);
        this.accumulateUsedRefs(this.definition, this.$refs, $ref);
      }

      // If this Path Item has no operations then it will remain in our resulting API definition,
      // so we need to retain any components referenced by its common parameters.
      if (!this.hasOperations(pathItem)) {
        this.accumulateParameterRefs(pathItem?.parameters);
      }

      // Only operations are processed here; common path-level properties like `parameters`,
      // `servers`, `summary`, etc. are retained as-is.
      listPathItemOperations(pathItem, this.definition).forEach(({ method, operation }) => {
        // If this operation isn't part of our resulting API definition then ignore it. We'll
        // remove it later. Operations that are declared next to a `$ref` are never removed, so
        // what they reference has to be retained even when a filter selects them.
        if (!isRef(pathItem) && !this.shouldRetainOperation(this.pathSelection, path, method, operation)) {
          return;
        }

        (operation.tags || []).forEach((tag: string) => {
          this.usedTags.add(tag);
        });

        // Common parameters are not operations so they're skipped above; accumulate here so refs
        // are only retained when at least one operation on this path passes all filters.
        this.accumulateParameterRefs(pathItem?.parameters);

        this.findRefs(operation).forEach(refStr => {
          this.$refs.add(refStr);

          // Re-run through any `$ref` pointers that we found within this operation and search for
          // any `$ref` pointers that they also may be using. This also records `#/paths` and
          // `#/webhooks` targets so they are retained.
          this.accumulateUsedRefs(this.definition, this.$refs, refStr);
        });

        this.retainSecurityRequirements(operation.security);
      });
    });
  }

  /**
   * Walk through the `webhooks` in our OpenAPI definition and determine which operations we want
   * to retain. Accumulate any `$ref` pointers that they use so their referenced schemas can also be
   * retained in our resulting API definition.
   *
   */
  private walkWebhooks() {
    const definition = this.definition;
    if (!hasWebhooks(definition)) {
      return;
    }

    Object.keys(definition.webhooks || {}).forEach(webhookName => {
      if (this.hasWebhookSelection && this.isContainerExcluded(this.webhookSelection, webhookName)) {
        return;
      }

      const webhook: PathItemObject | undefined = definition.webhooks?.[webhookName];
      if (!webhook || typeof webhook !== 'object') {
        return;
      }

      /**
       * Referenced webhook Path Items that remain in the result are preserved intact rather than
       * partially transformed. Retain the target and continue walking any local sibling fields so
       * that we retain their dependencies too.
       * @fixme Resolve referenced Path Items so their operations can be transformed individually.
       */
      if (typeof webhook.$ref === 'string') {
        const $ref = this.normalizeRef(webhook.$ref);
        this.$refs.add($ref);
        this.accumulateUsedRefs(definition, this.$refs, $ref);
      }

      // If this webhook has no operations then it will remain in our resulting API definition, so
      // we need to retain any components referenced by its common parameters.
      if (!this.hasOperations(webhook)) {
        this.accumulateParameterRefs(webhook.parameters);
      }

      // Only operations are processed here; common path-level properties like `parameters`,
      // `servers`, `summary`, etc. are retained as-is.
      listPathItemOperations(webhook, this.definition).forEach(({ method, operation }) => {
        // If this operation isn't part of our resulting API definition then ignore it. We'll
        // remove it later. Operations that are declared next to a `$ref` are never removed, so
        // what they reference has to be retained even when a filter selects them.
        if (
          typeof webhook.$ref !== 'string' &&
          !this.shouldRetainOperation(this.webhookSelection, webhookName, method, operation)
        ) {
          return;
        }

        (operation.tags || []).forEach((tag: string) => {
          this.usedTags.add(tag);
        });

        // Common parameters are not operations so they're skipped above; accumulate here so refs
        // are only retained when at least one operation on this webhook passes all filters.
        this.accumulateParameterRefs(webhook.parameters);

        this.findRefs(operation).forEach(refStr => {
          this.$refs.add(refStr);
          this.accumulateUsedRefs(definition, this.$refs, refStr);
        });

        this.retainSecurityRequirements(operation.security);
      });
    });
  }

  /**
   * Transform our `paths` object according to the paths and operations that we've selected.
   */
  private transformPaths(): void {
    if (!('paths' in this.definition) || !this.definition.paths) {
      return;
    }

    Object.keys(this.definition.paths).forEach(path => {
      if (!isPathName(path)) return;

      const pathLC = path.toLowerCase();
      const excludePathItem =
        (this.hasPathSelection && this.isContainerExcluded(this.pathSelection, path)) ||
        (this.mode === 'reduce' && this.hasWebhookSelection && !this.hasPathSelection);

      if (this.mode === 'prune' && excludePathItem) {
        if (this.isPathRetainedByRef(pathLC)) {
          throw new Error(`Cannot remove path \`${path}\` because one of its operations is referenced.`);
        }

        delete this.definition.paths?.[path];
        return;
      }

      const pathItem = this.definition.paths?.[path];

      /**
       * Referenced Path Items are preserved intact during operation-level filtering. If the whole
       * Path Item is excluded, remove it unless a surviving operation references it.
       * @fixme Resolve referenced Path Items so their operations can be transformed individually.
       */
      if (isRef(pathItem)) {
        if (excludePathItem && !this.isPathRetainedByRef(pathLC)) {
          delete this.definition.paths?.[path];
        }

        return;
      }

      // Only operations are processed here; common path-level properties like `parameters`,
      // `servers`, `summary`, etc. are retained as-is.
      let removedOperation = false;
      if (pathItem) {
        listPathItemOperations(pathItem, this.definition).forEach(entry => {
          const { method, operation } = entry;
          const retainedByRef = this.isPathOperationRetainedByRef(pathLC, method.toLowerCase());

          if (excludePathItem || !this.shouldRetainOperation(this.pathSelection, path, method, operation)) {
            if (this.mode === 'prune' && retainedByRef) {
              throw new Error(`Cannot remove operation \`${method.toUpperCase()} ${path}\` because it is referenced.`);
            }

            if (!retainedByRef) {
              removePathItemOperation(pathItem, entry);
              removedOperation = true;
              return;
            }
          }

          // This operation remains in the transformed definition, so retain any components
          // referenced by its common Path Item parameters.
          this.accumulateParameterRefs(pathItem.parameters);

          // Accumulate a list of used tags so we can filter out any ones that we don't need later.
          if ('tags' in operation) {
            operation.tags?.forEach((tag: string) => {
              this.usedTags.add(tag);
            });
          }

          // Accumulate any used operation-level security schemas that we need to retain.
          if ('security' in operation) {
            this.retainSecurityRequirements(operation.security);
          }
        });
      }

      // If filtering removed every operation from this path then remove its path-level properties
      // as well. We leave path items that were authored without operations untouched.
      if (
        !this.isPathContainerKept(pathLC) &&
        (((removedOperation || (this.mode === 'reduce' && excludePathItem)) && !this.hasOperations(pathItem)) ||
          (this.mode === 'reduce' && !Object.keys(this.definition.paths?.[path] || {}).length))
      ) {
        delete this.definition.paths?.[path];
      }
    });

    // If we don't have any paths left then retain the reducer's no-match error. An empty Paths
    // Object is valid OpenAPI so we allow it when pruning.
    const keys = Object.keys(this.definition.paths);
    if (!keys.some(isPathName)) {
      const webhooks = 'webhooks' in this.definition ? this.definition.webhooks : undefined;
      if (this.mode === 'reduce' && !(webhooks && Object.keys(webhooks).length)) {
        throw new Error(
          'All paths in the API definition were removed. Did you supply the right path name to reduce by?',
        );
      }
    }
  }

  /**
   * Transform our `webhooks` object according to the webhooks and operations that we've selected.
   */
  private transformWebhooks(): void {
    const definition = this.definition;
    if (!hasWebhooks(definition)) {
      return;
    }

    Object.keys(definition.webhooks || {}).forEach(webhookName => {
      const nameLC = webhookName.toLowerCase();
      const excludeWebhook = this.hasWebhookSelection && this.isContainerExcluded(this.webhookSelection, webhookName);

      if (this.mode === 'prune' && excludeWebhook) {
        if (this.isWebhookRetainedByRef(nameLC)) {
          throw new Error(`Cannot remove webhook \`${webhookName}\` because one of its operations is referenced.`);
        }

        delete definition.webhooks?.[webhookName];
        return;
      }

      const webhook = definition.webhooks?.[webhookName];
      if (!webhook || typeof webhook !== 'object') {
        return;
      }

      /**
       * Referenced webhook Path Items are preserved intact during operation-level filtering. If
       * the whole webhook is excluded, remove it unless a surviving operation references it.
       * @fixme Resolve referenced Path Items so their operations can be transformed individually.
       */
      if (isRef(webhook)) {
        if (excludeWebhook && !this.isWebhookRetainedByRef(nameLC)) {
          delete definition.webhooks?.[webhookName];
        }

        return;
      }

      let removedOperation = false;
      listPathItemOperations(webhook, this.definition).forEach(entry => {
        const { method, operation } = entry;
        const retainedByRef = this.isWebhookOperationRetainedByRef(nameLC, method.toLowerCase());
        if (excludeWebhook || !this.shouldRetainOperation(this.webhookSelection, webhookName, method, operation)) {
          if (this.mode === 'prune' && retainedByRef) {
            throw new Error(
              `Cannot remove operation \`${method.toUpperCase()} ${webhookName}\` because it is referenced.`,
            );
          }

          if (!retainedByRef) {
            removePathItemOperation(webhook, entry);
            removedOperation = true;
            return;
          }
        }

        // This operation remains in the transformed definition, so retain any components
        // referenced by its common Path Item parameters.
        this.accumulateParameterRefs(webhook.parameters);

        (operation.tags || []).forEach((tag: string) => {
          this.usedTags.add(tag);
        });

        this.retainSecurityRequirements(operation.security);
      });

      if (
        !this.isWebhookContainerKept(nameLC) &&
        (((removedOperation || (this.mode === 'reduce' && excludeWebhook)) && !this.hasOperations(webhook)) ||
          (this.mode === 'reduce' && !Object.keys(definition.webhooks?.[webhookName] || {}).length))
      ) {
        delete definition.webhooks?.[webhookName];
      }
    });
  }

  /**
   * Remove a `paths` or `webhooks` object that has nothing left in it, as long as the other one
   * is still there. An OpenAPI 3.1 or 3.2 definition has to have `paths`, `webhooks`, or
   * `components`, and whether any components remain isn't known yet, so one of the two is always
   * retained even when it is empty.
   */
  private removeEmptiedPathsAndWebhooks(): void {
    const definition = this.definition;
    if (!hasWebhooks(definition)) {
      return;
    }

    if (Object.keys(definition.webhooks).length) {
      if (!Object.keys(definition.paths || {}).length) {
        delete definition.paths;
      }
    } else if ('paths' in definition) {
      delete (definition as { webhooks?: unknown }).webhooks;
    }
  }
}
