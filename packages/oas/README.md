<p align="center">
  <a href="https://npm.im/oas">
    <img src="https://raw.githubusercontent.com/readmeio/oas/main/.github/hero.png" alt="oas" />
  </a>
</p>

<p align="center">
  Comprehensive tooling for working with OpenAPI definitions
</p>

<p align="center">
  <a href="https://npm.im/oas"><img src="https://img.shields.io/npm/v/oas?style=for-the-badge" alt="NPM Version" /></a>
  <a href="https://npm.im/oas"><img src="https://img.shields.io/node/v/oas?style=for-the-badge" alt="Node Version" /></a>
  <a href="https://npm.im/oas"><img src="https://img.shields.io/npm/l/oas?style=for-the-badge" alt="MIT License" /></a>
  <a href="https://github.com/readmeio/oas"><img src="https://img.shields.io/github/actions/workflow/status/readmeio/oas/ci.yml?branch=main&style=for-the-badge" alt="Build status" /></a>
</p>

<p align="center">
  <a href="https://readme.com"><img src="https://raw.githubusercontent.com/readmeio/.github/main/oss-badge.svg" /></a>
</p>

`oas` is the library that we've built at [ReadMe](https://readme.com) for powering everything we do related to [OpenAPI](https://www.openapis.org/); from our [Reference Guides](https://readme.com/documentation), to our [Metrics product](https://readme.com/metrics), or other in-house tooling like [code generation](https://npm.im/@readme/oas-to-snippet), [request execution](https://npm.im/@readme/oas-to-har), and [SDK code generation](https://api.readme.dev/).

---

- [Installation](#installation)
- [Usage](#usage)
  - [OpenAPI definitions](#openapi-definitions)
    - [General](#general)
    - [Operations](#operations)
    - [Servers](#servers)
    - [Specification Extensions](#specification-extensions)
    - [User Authentication](#user-authentication)
  - [Operations](#operations-1)
    - [General](#general-1)
    - [Callbacks](#callbacks)
    - [Request Body](#request-body)
    - [Responses](#responses)
    - [Security](#security)
    - [Specification Extensions](#specification-extensions-1)
  - [Callbacks](#callbacks)
    - [General](#general-2)
  - [Webhooks](#webhooks)
- [FAQ](#faq)

## Installation

```
npm install oas
```

## Usage

> [!NOTE]
> If you need to use this library within a browser you'll likely need to use a bundler like [Webpack](https://webpack.js.org/) or [Rollup](https://rollupjs.org/).

`oas` offers a main `Oas` class, which will be your main entrypoint for using the library.

```js
import petstoreSpec from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import Oas from 'oas';

const petstore = new Oas(petstoreSpec);
```

Here the `Oas` constructor takes a JSON API definition (`petstoreSpec`). All API definitions you feed it must be JSON and must be an OpenAPI definition. If you have a YAML or Swagger definition you will need to convert it (our [oas-normalize](https://npm.im/oas-normalize) library can do this for you). And if you're in a CJS or non-`import` environment you can pull the library in with `require('oas').default`.

From here, the following APIs are at your disposal.

### OpenAPI definitions

Because this library has full TypeScript types and docblocks this README is not intended to be full documentation so consult the individual method docblocks if you need more information on a specific method.

#### General

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getDefinition()` | Retrieve the current OpenAPI definition. This is the definition that was fed into the `Oas` constructor, and reflects anything removed from it with `.removePath()`, `.removeOperation()`, or `.removeWebhook()`. |
| `.getTags()` | Retrieve an array of all tags that exist within the API definition and are set on operations. |
| `.getPaths()` | Retrieve every operation on `paths`, keyed by path and method. OpenAPI 3.2 [`additionalOperations`](https://spec.openapis.org/oas/v3.2.0.html#path-item-object) entries (eg. `COPY`) are included next to the fixed method fields. Each value is an `Operation`. |
| `.getSecurityScheme()` | Retrieve a security scheme from the API definition. |
| `.getVersion()` | Retrieve the OpenAPI version that this API definition is targeted for. |
| `.getWebhooks()` | Retrieve every webhook operation, keyed by webhook name and method. OpenAPI 3.2 [`additionalOperations`](https://spec.openapis.org/oas/v3.2.0.html#path-item-object) entries are included. Each value is a `Webhook`. |
| `.hasSecurityScheme()` | Determine if a security scheme exists within the API definition. |
| `.removePath()` | Remove a path, and every operation on it, from the API definition. Returns whether a path was removed. |
| `.removeWebhook()` | Remove a webhook, and every operation on it, from the API definition. Supply an HTTP method to remove only that operation from the webhook, including one defined within OpenAPI 3.2 [`additionalOperations`](https://spec.openapis.org/oas/v3.2.0.html#path-item-object). Returns whether anything was removed. |
| `#init()` | An alternative for `new Oas()` that you can use if the typing on the `Oas` constructor gives you trouble. Typing OpenAPI definitions is hard! |
<!-- prettier-ignore-end -->

#### Operations

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.findOperation()` | Discover an operation with the current OpenAPI definition that matches a given URL and HTTP method. |
| `.findOperationWithoutMethod()` | Like `.findOperation()` but without supplying an HTTP method. |
| `.getOperation()` | Same as `.findOperation()` but this returns an instance of the `Operation` class. |
| `.getOperationById()` | Retrieve an operation in an OpenAPI definition by an `operationId`. |
| `.operation()` | Retrieve an instance of the `Operation` or `Webhook` classes for a given path and HTTP method. For OpenAPI 3.2 definitions this can also retrieve operations defined within [`additionalOperations`](https://spec.openapis.org/oas/v3.2.0.html#path-item-object) by supplying the custom HTTP method they were defined under (eg. `COPY`). |
| `.removeOperation()` | Remove a single operation from a path in the API definition. For OpenAPI 3.2 definitions this can also remove operations defined within [`additionalOperations`](https://spec.openapis.org/oas/v3.2.0.html#path-item-object) by supplying the custom HTTP method they were defined under (eg. `COPY`). Returns whether an operation was removed. |
<!-- prettier-ignore-end -->

`.removePath()`, `.removeOperation()`, and `.removeWebhook()` modify the API definition in place. They leave components and tags that are no longer used where they are; if you need those removed as well, use the [pruner](#pruner).

```js
petstore.removeOperation('/pet', 'post'); // true
petstore.removePath('/pet/{petId}'); // true
petstore.removePath('/unknown'); // false

console.log(petstore.getDefinition());
```

#### Servers

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.defaultVariables()` | Retrieve the default server variables for a specific server URL, while also potentially factoring in user data. You can specify user variable data to the `Oas` constructor. Check out [Using Variables in Documentation](https://docs.readme.com/docs/user-data-options#using-variables-in-documentation) for some background on how we use this. |
| `.replaceUrl()` | Replace a given templated server URL with supplied server variable data. |
| `.splitUrl()` | Chunk out a specific server URL into its individual parts. |
| `.splitVariables` | Chunk out a given URL and if it matches a server URL in the OpenAPI file, extract the matched server variables that are present in the URL. |
| `.url()` | Retrieve a fully composed server URL. You can optionally select which of the defined server URLs to use as well as specify server variable information. |
| `.variables()` | Retrieve all server variables that a specific server URL in the definition has. |
<!-- prettier-ignore-end -->

#### Specification Extensions

> [!NOTE]
> Optionally you can also supply an instance of the `Operation` to both of these methods to see or retrieve a given extension if it exists on that operation but if it exists in both the operation and at the root the operation-level extension will be prioritized.

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getExtension()` | Retrieve a given [specification extension](https://spec.openapis.org/oas/v3.2.0.html#specification-extensions) if it exists at the root of the API definition.  |
| `.hasExtension()` | Determine if a given [specification extension](https://spec.openapis.org/oas/v3.2.0.html#specification-extensions) exists on the root of the API definition. |
| `.validateExtension()` | Determine if a given [ReadMe custom OpenAPI extension](https://docs.readme.com/docs/openapi-extensions) is valid or not. |
| `.validateExtensions()` | Validate all of our [ReadMe custom OpenAPI extension](https://docs.readme.com/docs/openapi-extensions), throwing exceptions when necessary. |
<!-- prettier-ignore-end -->

Information about ReadMe's supported OpenAPI extensions at https://docs.readme.com/docs/openapi-extensions.

#### User Authentication

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getAuth()` | Retrieve the appropriate API keys for the current OpenAPI definition from an object of user data. Check out [Using Variables in Documentation](https://docs.readme.com/docs/user-data-options#using-variables-in-documentation) for some background on how we use this. |
<!-- prettier-ignore-end -->

### Operations

For your convenience, the entrypoint into the `Operation` class should generally always be through `.operation()`. For example:

```js
import petstoreSpec from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import Oas from 'oas';

const petstore = new Oas(petstoreSpec);
const operation = petstore.operation('/pet', 'post');
```

#### General

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getContentType()` | Retrieve the primary request body content type. If multiple are present, prefer whichever is JSON-compliant. |
| `.getDescription()` | Retrieve the `description` that's set on this operation. This supports common descriptions that may be set at the [path item level](https://spec.openapis.org/oas/v3.2.0.html#path-item-object). |
| `.getOperationId()` | Retrieve the `operationId` that's present on the operation, and if one is not present one will be created based off the method + path and returned instead. |
| `.hasOperationId()` | Determine if the operation has an `operationId` present. |
| `.isDeprecated()` | Determine if this operation is marked as deprecated. |
| `.isFormUrlEncoded()` | Determine if this operation requires its payload to be delivered as `application/x-www-form-urlencoded`. |
| `.isJson()` | Determine if this operation requires its payload to be delivered as JSON. |
| `.isMultipart()` | Determine if this operation requires its data to be sent as a multipart payload. |
| `.isXml()` | Determine if this operation requires its data to be sent as XML. |
| `.isWebhook()` | Determine if this operation is an instance of the `Webhook` class. |
| `.getExampleGroups()` | Returns an object with groups of all example definitions (body/header/query/path/response/etc.). The examples are grouped by their key when defined via the `examples` map. |
| `.getHeaders()` | Retrieve all headers that can either be sent for or returned from this operation. This includes header-based authentication schemes, common header parameters, and request body and response content types. |
| `.getSummary()` | Retrieve the `summary` that's set on this operation. This supports common summaries that may be set at the [path item level](https://spec.openapis.org/oas/v3.2.0.html#path-item-object). |
| `.getTags()` | Retrieve all tags, and [their metadata](https://spec.openapis.org/oas/v3.2.0.html#tag-object), that exist on this operation. |
<!-- prettier-ignore-end -->

#### Callbacks

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getCallback()` | Retrieve a specific callback on this operation. This will return an instance of the `Callback` class. |
| `.getCallbackExamples()` | Retrieve an array of all calback examples that this operation has defined. |
| `.getCallbacks()` | Retrieve all callbacks that this operation has. Similar to `.getPaths()` returning an array of `Operation` instances this will return an array of `Callback` instances. |
| `.hasCallbacks()` | Determine if this operation has any callbacks defined. |
<!-- prettier-ignore-end -->

#### Parameters

> [!NOTE]
> All parameter accessors here support, and will automatically retrieve and handle, common parameters that may be set at the [path item level](https://spec.openapis.org/oas/v3.2.0.html#path-item-object).

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getParameters()` | Retrieve all parameters that may be used with on this operation. |
| `.getParametersAsJSONSchema()` | Retrieve and convert the operations parameters into an array of JSON Schema schemas for each available type of parameter available on the operation: `path`, `query`, `body`, `cookie`, `formData`, and `header`. |
| `.hasParameters()` | Determine if the operation has any parameters to send. |
| `.hasRequiredParameters()` | Determine if any of the parameters on this operation are required. |
<!-- prettier-ignore-end -->

#### Request Body

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getRequestBody()` | Retrieve the raw request body object for a given content type. If none is specified it will return either the first that's JSON-like, or the first defined. |
| `.getRequestBodyExamples()` | Retrieve an array of all request body examples that this operation has defined. |
| `.getRequestBodyMediaTypes()` | Retrieve a list of all the media/content types that the operation can accept a request body payload for. |
| `.hasRequestBody()` | Determine if this operation has a request body defined. |
| `.hasRequiredRequestBody()` | Determine if this operation has a required request body. |
<!-- prettier-ignore-end -->

#### Responses

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getResponseAsJSONSchema()` | Retrive and convert a response on this operation into JSON Schema. |
| `.getResponseContentTypes()` | Retrieve an array of all content types that this operation can return. |
| `.getResponseByStatusCode()` | Retrieve the raw response object for a given status code. |
| `.getResponseExamples()` | Retrieve an array of all response examples that this operation has defined. |
| `.getResponseStatusCodes()` | Retrieve all status codes that this operation may respond with. |
<!-- prettier-ignore-end -->

#### Security

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getSecurity()` | Return all security requirements that are applicable for either this operation, or if the operation has none specific to it, then for the entire API. |
| `.getSecurityWithTypes()` | Return a collection of all security schemes applicable to this operation (using `.getSecurity()`), grouped by how the security should be handled (either AND or OR auth requirements). |
| `.prepareSecurity` | Return an object of every security scheme that _can_ be used on this operation, indexed by the type of security scheme it is (eg. `Basic`, `OAuth2`, `APIKey`, etc.). |
<!-- prettier-ignore-end -->

#### Specification Extensions

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.hasExtension()` | Determine if a given [specification extension](https://spec.openapis.org/oas/v3.2.0.html#specification-extensions) exists on this operation. |
<!-- prettier-ignore-end -->

Information about ReadMe's supported OpenAPI extensions at https://docs.readme.com/docs/openapi-extensions.

### Callbacks

The `Callback` class inherits `Operation` so every API available on instances of `Operation` is available here too. Much like `Operation`, we also support common parameters, summaries, and descriptions that may be set at the [path item level](https://spec.openapis.org/oas/v3.2.0.html#path-item-object) within a `callbacks` definition.

#### General

<!-- prettier-ignore-start -->
| Method | Description |
| :--- | :--- |
| `.getIdentifier()` | Retrieve the primary identifier of this callback. |
<!-- prettier-ignore-end -->

### Webhooks

Because our `Webhook` class extends `Operation`, every API that's available on the [Operation](#operation) class is available on webhooks.

### Additional Utilities

Beyond the `Oas`, `Operation`, `Callback` and `Webhook` interfaces, the `oas` library also offers additional tooling for analyzing and troubleshooting OpenAPI definitions.

#### Analyzer

The analyzer, `oas/analyzer`, allows you to run a set of query analyses on your API definition to understand the complexity of your API definition.

```ts
import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import analyzer from 'oas/analyzer';

console.log(await analyzer(petstore));
```

You can also supply a specific set of queries to run by supplying an array of strings to the `analyzer` function.

```ts
import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import analyzer from 'oas/analyzer';

console.log(await analyzer(petstore, ['polymorphism', 'xml]));
```

##### General

<!-- prettier-ignore-start -->
| Metric | Description |
| :--- | :--- |
| `mediaTypes` | What are the different media type shapes that your API operations support? |
| `operationTotal` | The total amount of operations in your definition. |
| `securityTypes` | The different types of security that your API contains. |
<!-- prettier-ignore-end -->

##### OpenAPI Features

<!-- prettier-ignore-start -->
| Metric | Description |
| :--- | :--- |
| `additionalProperties` | Does your API use `additionalProperties`? |
| `callbacks` | Does your API use [callbacks](https://spec.openapis.org/oas/v3.2.0.html#callback-object)? |
| `circularRefs` | Does your API have any circular `$ref` pointers, and if so where are they located? |
| `commonParameters` | Does your API utilize [common parameters](https://spec.openapis.org/oas/v3.2.0.html#path-item-object)? |
| `discriminators` | Does your API use polymorphic [discriminators](https://spec.openapis.org/oas/v3.2.0.html#discriminator-object)? |
| `links` | Does your API use [links](https://spec.openapis.org/oas/v3.2.0.html#link-object)? |
| `style` | Do any parameters in your API require [style](https://spec.openapis.org/oas/v3.2.0.html#style-values) serialization?
| `polymorphism` | Does your API use [polymorphism](https://spec.openapis.org/oas/v3.2.0.html#composition-and-inheritance-polymorphism) (`anyOf`, `oneOf`, `allOf`)? |
| `references` | Does your API use `$ref` pointers? |
| `serverVariables` | Does your API use [server variables](https://spec.openapis.org/oas/v3.2.0.html#server-variable-object)? |
| `webhooks` | Does your API use [webhooks](https://spec.openapis.org/oas/v3.2.0.html#oas-webhooks)?
| `xmlRequests` | Does any parameter or schema in your API use the [XML object](https://spec.openapis.org/oas/v3.2.0.html#xml-object) for declaring how a schema should be treated in an XML request body? |
| `xmlResponses` | Does any parameter or schema in your API use the [XML object](https://spec.openapis.org/oas/v3.2.0.html#xml-object) for declaring how a schema should be treated in an XML response? |
| `xmlSchemas` | Does any parameter or schema in your API use the [XML object](https://spec.openapis.org/oas/v3.2.0.html#xml-object) for declaring how a schema should be treated in XML? |
<!-- prettier-ignore-end -->

#### Reducer

The `OpenAPIReducer` utility, located in `oas/reducer`, can be used to reduce an OpenAPI definition down to only the information necessary to fulfill a specific set of tags, paths, operations, operation IDs, or webhooks.

OpenAPI reduction can be helpful not only to isolate and troubleshoot issues with large API definitions, but also to compress a large API definition down to a manageable size containing a specific set of items.

Tag and operation ID filters intersect with path, operation, and webhook filters. When they are combined, an operation is retained only when it matches every configured filter. Multiple operation IDs are alternatives within the operation ID filter.

Operation IDs are matched exactly. For operations without an authored `operationId`, use the generated value returned by `Operation.getOperationId()`.

```ts
import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import { OpenAPIReducer } from 'oas/reducer';

// This will reduce the `petstore` API definition down to only operations, and
// any referenced schemas, that are a part of the `Store` tag.
console.log(OpenAPIReducer.init(petstore).byTag('Store').reduce());

// Reduces the `petstore` down to only the `POST /pet` operation.
console.log(OpenAPIReducer.init(petstore).byOperation('/pet', 'post').reduce());

// Reduces the `petstore` down to the operation with this exact operation ID.
console.log(OpenAPIReducer.init(petstore).byOperationId('addPet').reduce());

// You can also select all of the methods of a given path by using the `*`
// wildcard. The resulting reduced API definition here will contain `POST /pet`
// and `PUT /put`.
console.log(OpenAPIReducer.init(petstore).byPath('/pet').reduce());
```

#### Pruner

The `OpenAPIPruner` utility, located in `oas/pruner`, can be used to remove a specific set of tags, paths, operations, operation IDs, or webhooks from an OpenAPI definition. Components and tags that are no longer reachable from the remaining definition are also removed.

Unlike `oas/reducer`, which selects the content to retain, the pruner is useful when you know which content to remove.

Pruner filters are additive. Combining tag, operation ID, and location filters removes operations that match any filter.

Operation IDs are matched exactly. For operations without an authored `operationId`, use the generated value returned by `Operation.getOperationId()`.

```ts
import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import { OpenAPIPruner } from 'oas/pruner';

// Removes every operation in the `store` tag.
console.log(OpenAPIPruner.init(petstore).removeTag('store').prune());

// Removes only the `POST /pet` operation while retaining other operations on
// the same path.
console.log(OpenAPIPruner.init(petstore).removeOperation('/pet', 'post').prune());

// Removes the operation with this exact operation ID.
console.log(OpenAPIPruner.init(petstore).removeOperationId('addPet').prune());

// Removes an entire path and all of its operations.
console.log(OpenAPIPruner.init(petstore).removePath('/pet').prune());
```

Referenced Path Items in paths and webhooks are retained intact for operation-level removals because they cannot be partially transformed without rewriting their shared target. Removing an entire referenced path or webhook removes the Path Item and any components that are no longer reachable when it is not used elsewhere. The pruner rejects removals that would break a `$ref` from a surviving operation.

## FAQ

#### Can I create an OpenAPI definition with this?

Though `oas` used to offer functionality related to this, it does no longer. If you need an OpenAPI (or Swagger) definition for your API we recommend checking out the API editing experience within [ReadMe](https://readme.com), manually maintaining JSON/YAML files (it sounds worse than it actually is), or the language-agnostic [swagger-inline](https://npm.im/swagger-inline).
