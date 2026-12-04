import type { OpenAPIDocument } from '../../../src/types.js';

import callbacks from '@readme/oas-examples/3.0/json/callbacks.json' with { type: 'json' };
import complexNesting from '@readme/oas-examples/3.0/json/complex-nesting.json' with { type: 'json' };
import discriminators from '@readme/oas-examples/3.0/json/discriminators.json' with { type: 'json' };
import links from '@readme/oas-examples/3.0/json/link-example.json' with { type: 'json' };
import commonParameters from '@readme/oas-examples/3.0/json/parameters-common.json' with { type: 'json' };
import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import readmeLegacy from '@readme/oas-examples/3.0/json/readme-legacy.json' with { type: 'json' };
import additionalProperties from '@readme/oas-examples/3.0/json/schema-additional-properties.json' with { type: 'json' };
import circular from '@readme/oas-examples/3.0/json/schema-circular.json' with { type: 'json' };
import security from '@readme/oas-examples/3.0/json/security.json' with { type: 'json' };
import serverVariables from '@readme/oas-examples/3.0/json/server-variables.json' with { type: 'json' };
import parameterStyles from '@readme/oas-examples/3.1/json/parameters-style.json' with { type: 'json' };
import readme from '@readme/oas-examples/3.1/json/readme.json' with { type: 'json' };
import trainTravel from '@readme/oas-examples/3.1/json/train-travel.json' with { type: 'json' };
import webhooks from '@readme/oas-examples/3.1/json/webhooks.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';

import {
  additionalProperties as analyzeAdditionalProperties,
  callbacks as analyzeCallbacks,
  circularRefs as analyzeCircularRefs,
  commonParameters as analyzeCommonParameters,
  discriminators as analyzeDiscriminators,
  links as analyzeLinks,
  mediaTypes as analyzeMediaTypes,
  parameterSerialization as analyzeParameterSerialization,
  polymorphism as analyzePolymorphism,
  references as analyzeReferences,
  securityTypes as analyzeSecurityTypes,
  serverVariables as analyzeServerVariables,
  totalOperations as analyzeTotalOperations,
  webhooks as analyzeWebhooks,
  xmlRequests as analyzeXMLRequests,
  xmlResponses as analyzeXMLResponses,
  xmlSchemas as analyzeXMLSchemas,
} from '../../../src/analyzer/queries/openapi.js';
import { computeOperationScope } from '../../../src/analyzer/scope.js';
import Oas from '../../../src/index.js';
import responses from '../../__datasets__/responses.json' with { type: 'json' };

describe('analyzer queries (OpenAPI)', () => {
  describe('#analyzeAdditionalProperties()', () => {
    it('should discover `additionalProperties` usage within a definition that has it', () => {
      expect(analyzeAdditionalProperties(additionalProperties as unknown as OpenAPIDocument)).toStrictEqual([
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalProperties: $ref, simple`/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalProperties: $ref, with $ref`/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalProperties: anyOf` (polymorphic)/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalProperties: false` and no other properties/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalProperties: true`/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalProperties: { type: array, items: { type: integer } }`/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalProperties: { type: integer }`/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalProperties: { type: object, properties: ... }` and custom title/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalProperties: { type: object, properties: ... }`/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalPropeties` within an allOf/allOf/0/additionalProperties',
        '#/paths/~1post/post/requestBody/content/application~1json/schema/properties/object with `additionalPropeties` within an allOf/allOf/1/additionalProperties',
        '#/paths/~1post/post/responses/200/content/application~1json/schema/properties/object with `additionalProperties: $ref, simple`/additionalProperties',
        '#/paths/~1post/post/responses/200/content/application~1json/schema/properties/object with `additionalProperties: $ref, with $ref`/additionalProperties',
        '#/paths/~1post/post/responses/200/content/application~1json/schema/properties/object with `additionalProperties: anyOf` (polymorphic)/additionalProperties',
        '#/paths/~1post/post/responses/200/content/application~1json/schema/properties/object with `additionalProperties: true`/additionalProperties',
        '#/paths/~1post/post/responses/200/content/application~1json/schema/properties/object with `additionalProperties: { type: array, items: { type: integer } }`/additionalProperties',
        '#/paths/~1post/post/responses/200/content/application~1json/schema/properties/object with `additionalProperties: { type: integer }`/additionalProperties',
        '#/paths/~1post/post/responses/200/content/application~1json/schema/properties/object with `additionalProperties: { type: object, properties: ... }` and custom title/additionalProperties',
        '#/paths/~1post/post/responses/200/content/application~1json/schema/properties/object with `additionalProperties: { type: object, properties: ... }`/additionalProperties',
      ]);
    });

    it('should discover `additionalProperties` usage within `$ref` pointers', () => {
      expect(analyzeAdditionalProperties(complexNesting as OpenAPIDocument)).toStrictEqual([
        '#/components/schemas/ObjectOfAdditionalPropertiesObjectPolymorphism/additionalProperties',
      ]);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeAdditionalProperties(security as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzeCallbacks()', () => {
    it('should discover `callbacks` usage within a definition that has it', () => {
      expect(analyzeCallbacks(callbacks as OpenAPIDocument)).toStrictEqual(['#/paths/~1streams/post/callbacks']);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeCallbacks(readmeLegacy as OpenAPIDocument)).toHaveLength(0);
    });

    it('should discover callbacks on webhook operations, including OpenAPI 3.2 `additionalOperations`', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'Webhook callbacks', version: '1.0.0' },
        webhooks: {
          fileCopied: {
            post: {
              callbacks: {
                onPosted: {
                  '{$request.body#/callbackUrl}': {
                    post: { responses: { '200': { description: 'OK' } } },
                  },
                },
              },
              responses: { '200': { description: 'OK' } },
            },
            additionalOperations: {
              NOTIFY: {
                callbacks: {
                  onNotified: {
                    '{$request.body#/callbackUrl}': {
                      post: { responses: { '200': { description: 'OK' } } },
                    },
                  },
                },
                responses: { '202': { description: 'Accepted' } },
              },
            },
          },
        },
      } as OpenAPIDocument;

      expect(analyzeCallbacks(definition)).toStrictEqual([
        '#/webhooks/fileCopied/additionalOperations/NOTIFY/callbacks',
        '#/webhooks/fileCopied/post/callbacks',
      ]);
    });

    it.each(['3.0.3', '3.1.0'])('should ignore `additionalOperations` callbacks on OpenAPI %s', version => {
      const definition = {
        openapi: version,
        info: { title: 'Callbacks', version: '1.0.0' },
        paths: {
          '/files': {
            post: {
              callbacks: {
                onPosted: {
                  '{$request.body#/callbackUrl}': {
                    post: { responses: { '200': { description: 'OK' } } },
                  },
                },
              },
              responses: { '200': { description: 'OK' } },
            },
            additionalOperations: {
              COPY: {
                callbacks: {
                  onCopied: {
                    '{$request.body#/callbackUrl}': {
                      post: { responses: { '200': { description: 'OK' } } },
                    },
                  },
                },
                responses: { '202': { description: 'Accepted' } },
              },
            },
          },
        },
      } as OpenAPIDocument;

      expect(analyzeCallbacks(definition)).toStrictEqual(['#/paths/~1files/post/callbacks']);
    });

    it('should not flag schema properties named `callbacks` as a callback', () => {
      expect(
        readme.paths['/branches/{branch}/reference'].post.requestBody.content['application/json'].schema.properties.api
          .properties.stats.properties,
      ).toHaveProperty('callbacks');

      expect(analyzeCallbacks(readme as unknown as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzeCircularRefs()', () => {
    it('should determine if a definition has circular refs when it does', async () => {
      await expect(analyzeCircularRefs(circular as OpenAPIDocument)).resolves.toStrictEqual([
        '#/components/schemas/BodyPart/properties/parent',
        '#/components/schemas/FormDataBodyPart/properties/parent',
        '#/components/schemas/MultiPart/properties/bodyParts/items',
        '#/components/schemas/MultiPart/properties/parent',
        '#/components/schemas/ZoneId/properties/rules',
        '#/components/schemas/ZoneOffset/properties/rules',
        '#/components/schemas/ZoneOffsetTransition/properties/offsetAfter',
        '#/components/schemas/ZoneOffsetTransition/properties/offsetBefore',
        '#/components/schemas/ZoneRules/properties/transitions/items',
      ]);
    });

    it("should not find where it doesn't exist", async () => {
      await expect(analyzeCircularRefs(readme as unknown as OpenAPIDocument)).resolves.toHaveLength(0);
    });
  });

  describe('#analyzeCommonParameters()', () => {
    it('should discover common parameters usage within a definition that has it', () => {
      expect(analyzeCommonParameters(commonParameters as OpenAPIDocument)).toStrictEqual([
        '#/paths/~1anything~1{id}/parameters',
        '#/paths/~1anything~1{id}~1override/parameters',
        '#/paths/~1anything~1{id}~1{action}/parameters',
        '#/paths/~1anything~1{id}~1{action}~1{id}/parameters',
      ]);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeCommonParameters(readme as unknown as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzeDiscriminators()', () => {
    it('should discover `discriminator` usage within a definition that has it', () => {
      expect(analyzeDiscriminators(discriminators as OpenAPIDocument)).toStrictEqual([
        '#/components/schemas/BaseVehicle/discriminator',
        '#/components/schemas/Pet/discriminator',
        '#/paths/~1discriminator-with-mapping/patch/requestBody/content/application~1json/schema/discriminator',
        '#/paths/~1discriminator-with-no-mapping/patch/requestBody/content/application~1json/schema/discriminator',
        '#/paths/~1improper-discriminator-placement/patch/requestBody/content/application~1json/schema/properties/connector_properties/discriminator',
        '#/paths/~1mapping-of-schema-names/patch/requestBody/content/application~1json/schema/discriminator',
        '#/paths/~1mapping-with-duplicate-schemas/patch/requestBody/content/application~1json/schema/discriminator',
        '#/paths/~1oneof-allof-top-level-disc/patch/requestBody/content/application~1json/schema/discriminator',
        '#/paths/~1potentially-undefined-formData/post/requestBody/content/application~1json/schema/discriminator',
      ]);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeDiscriminators(readme as unknown as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzeLinks()', () => {
    it('should discover `links` usage within a definition that has it', () => {
      expect(analyzeLinks(links as OpenAPIDocument)).toStrictEqual([
        '#/components/links',
        '#/paths/~12.0~1repositories~1{username}/get/responses/200/links',
        '#/paths/~12.0~1repositories~1{username}~1{slug}/get/responses/200/links',
        '#/paths/~12.0~1repositories~1{username}~1{slug}~1pullrequests~1{pid}/get/responses/200/links',
        '#/paths/~12.0~1users~1{username}/get/responses/200/links',
      ]);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeLinks(readmeLegacy as OpenAPIDocument)).toHaveLength(0);
    });

    it('should not flag schema properties named `links` as a link', () => {
      expect(
        readme.paths['/images'].post.responses[201].content['application/json'].schema.properties.data.properties,
      ).toHaveProperty('links');

      expect(analyzeLinks(readme as unknown as OpenAPIDocument)).toStrictEqual([]);
    });
  });

  describe('#analyzeMediaTypes()', () => {
    it('should tally all of the media types used within a definition', () => {
      expect(analyzeMediaTypes(petstore as OpenAPIDocument)).toStrictEqual([
        'application/json',
        'application/x-www-form-urlencoded',
        'application/xml',
        'multipart/form-data',
      ]);
    });

    it('should include media types from a `$ref` request body in components', () => {
      const scope = computeOperationScope(petstore as OpenAPIDocument, '/pet', 'post');

      expect(analyzeMediaTypes(petstore as OpenAPIDocument, scope)).toStrictEqual([
        'application/json',
        'application/xml',
      ]);
    });
  });

  describe('#analyzeParameterSerialization()', () => {
    it('should discover parameter serialization usage within a definition that has it', () => {
      expect(analyzeParameterSerialization(parameterStyles as unknown as OpenAPIDocument)).toStrictEqual([
        '#/paths/~1anything~1headers~1simple/get/parameters/0',
        '#/paths/~1anything~1headers~1simple/get/parameters/1',
        '#/paths/~1anything~1headers~1simple/get/parameters/2',
        '#/paths/~1anything~1headers~1simple/post/parameters/0',
        '#/paths/~1anything~1headers~1simple/post/parameters/1',
        '#/paths/~1anything~1headers~1simple/post/parameters/2',
        '#/paths/~1anything~1path~1label~1{primitive}~1{array}~1{object}/get/parameters/0',
        '#/paths/~1anything~1path~1label~1{primitive}~1{array}~1{object}/get/parameters/1',
        '#/paths/~1anything~1path~1label~1{primitive}~1{array}~1{object}/get/parameters/2',
        '#/paths/~1anything~1path~1label~1{primitive}~1{array}~1{object}/post/parameters/0',
        '#/paths/~1anything~1path~1label~1{primitive}~1{array}~1{object}/post/parameters/1',
        '#/paths/~1anything~1path~1label~1{primitive}~1{array}~1{object}/post/parameters/2',
        '#/paths/~1anything~1path~1matrix~1{primitive}~1{array}~1{object}/get/parameters/0',
        '#/paths/~1anything~1path~1matrix~1{primitive}~1{array}~1{object}/get/parameters/1',
        '#/paths/~1anything~1path~1matrix~1{primitive}~1{array}~1{object}/get/parameters/2',
        '#/paths/~1anything~1path~1matrix~1{primitive}~1{array}~1{object}/post/parameters/0',
        '#/paths/~1anything~1path~1matrix~1{primitive}~1{array}~1{object}/post/parameters/1',
        '#/paths/~1anything~1path~1matrix~1{primitive}~1{array}~1{object}/post/parameters/2',
        '#/paths/~1anything~1path~1simple~1{primitive}~1{array}~1{object}/get/parameters/0',
        '#/paths/~1anything~1path~1simple~1{primitive}~1{array}~1{object}/get/parameters/1',
        '#/paths/~1anything~1path~1simple~1{primitive}~1{array}~1{object}/get/parameters/2',
        '#/paths/~1anything~1path~1simple~1{primitive}~1{array}~1{object}/post/parameters/0',
        '#/paths/~1anything~1path~1simple~1{primitive}~1{array}~1{object}/post/parameters/1',
        '#/paths/~1anything~1path~1simple~1{primitive}~1{array}~1{object}/post/parameters/2',
        '#/paths/~1anything~1query~1deepObject/get/parameters/0',
        '#/paths/~1anything~1query~1form/get/parameters/0',
        '#/paths/~1anything~1query~1form/get/parameters/1',
        '#/paths/~1anything~1query~1form/get/parameters/2',
        '#/paths/~1anything~1query~1form/post/parameters/0',
        '#/paths/~1anything~1query~1form/post/parameters/1',
        '#/paths/~1anything~1query~1form/post/parameters/2',
        '#/paths/~1anything~1query~1pipeDelimited/get/parameters/0',
        '#/paths/~1anything~1query~1pipeDelimited/get/parameters/1',
        '#/paths/~1anything~1query~1spaceDelimited/get/parameters/0',
        '#/paths/~1anything~1query~1spaceDelimited/get/parameters/1',
        '#/paths/~1cookies#formExploded/get/parameters/0',
        '#/paths/~1cookies#formExploded/get/parameters/1',
        '#/paths/~1cookies#formExploded/get/parameters/2',
        '#/paths/~1cookies#formNonExploded/get/parameters/0',
        '#/paths/~1cookies#formNonExploded/get/parameters/1',
        '#/paths/~1cookies#formNonExploded/get/parameters/2',
      ]);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeParameterSerialization(readme as unknown as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzePolymorphism()', () => {
    it('should determine if a definition uses schema polymorphism', () => {
      expect(analyzePolymorphism(readme as unknown as OpenAPIDocument)).toMatchSnapshot();
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzePolymorphism(petstore as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzeReferences()', () => {
    it('should detect usage of `$ref` pointers', () => {
      const oas = Oas.init(petstore);

      expect(analyzeReferences(oas.api)).toStrictEqual([
        '#/components/requestBodies/Pet/content/application~1json/schema',
        '#/components/requestBodies/Pet/content/application~1xml/schema',
        '#/components/requestBodies/UserArray/content/application~1json/schema/items',
        '#/components/schemas/Pet/properties/category',
        '#/components/schemas/Pet/properties/tags/items',
        '#/paths/~1pet/post/requestBody',
        '#/paths/~1pet/put/requestBody',
        '#/paths/~1pet~1findByStatus/get/responses/200/content/application~1json/schema/items',
        '#/paths/~1pet~1findByStatus/get/responses/200/content/application~1xml/schema/items',
        '#/paths/~1pet~1findByTags/get/responses/200/content/application~1json/schema/items',
        '#/paths/~1pet~1findByTags/get/responses/200/content/application~1xml/schema/items',
        '#/paths/~1pet~1{petId}/get/responses/200/content/application~1json/schema',
        '#/paths/~1pet~1{petId}/get/responses/200/content/application~1xml/schema',
        '#/paths/~1pet~1{petId}~1uploadImage/post/responses/200/content/application~1json/schema',
        '#/paths/~1store~1order/post/requestBody/content/application~1json/schema',
        '#/paths/~1store~1order/post/responses/200/content/application~1json/schema',
        '#/paths/~1store~1order/post/responses/200/content/application~1xml/schema',
        '#/paths/~1store~1order~1{orderId}/get/responses/200/content/application~1json/schema',
        '#/paths/~1store~1order~1{orderId}/get/responses/200/content/application~1xml/schema',
        '#/paths/~1user/post/requestBody/content/application~1json/schema',
        '#/paths/~1user~1createWithArray/post/requestBody',
        '#/paths/~1user~1createWithList/post/requestBody',
        '#/paths/~1user~1{username}/get/responses/200/content/application~1json/schema',
        '#/paths/~1user~1{username}/get/responses/200/content/application~1xml/schema',
        '#/paths/~1user~1{username}/put/requestBody/content/application~1json/schema',
      ]);
    });
  });

  describe('#analyzeSecurityTypes()', () => {
    it('should tally all of the security types used within a definition', () => {
      expect(analyzeSecurityTypes(security as OpenAPIDocument)).toStrictEqual([
        'apiKey',
        'http',
        'oauth2',
        'openIdConnect',
      ]);
    });
  });

  describe('#analyzeServerVariables()', () => {
    it('should determine if a definition uses server variables when it does', () => {
      expect(analyzeServerVariables(serverVariables as OpenAPIDocument)).toStrictEqual([
        '#/servers/0',
        '#/servers/1',
        '#/servers/2',
      ]);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeServerVariables(readme as unknown as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzeTotalOperations()', () => {
    it('should count the total operations used within a definition', () => {
      expect(analyzeTotalOperations(readme as unknown as OpenAPIDocument)).toBe(54);
    });

    it('should count each method inside an OpenAPI 3.2 `additionalOperations` map', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'Additional operations', version: '1.0.0' },
        paths: {
          '/files/{id}': {
            summary: 'Files',
            parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
            get: { responses: { '200': { description: 'OK' } } },
            additionalOperations: {
              COPY: { responses: { '201': { description: 'Created' } } },
              LOCK: { responses: { '200': { description: 'OK' } } },
            },
          },
        },
      } as OpenAPIDocument;

      // `summary` and `parameters` are Path Item metadata. `COPY` and `LOCK` each count.
      expect(analyzeTotalOperations(definition)).toBe(3);
    });

    it('should count operations on a referenced OpenAPI 3.2 Path Item', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'referenced path items', version: '1.0.0' },
        paths: {
          '/pets': { $ref: '#/components/pathItems/Pets' },
          '/pets/{id}': {
            $ref: '#/components/pathItems/Pet',
            get: { responses: { '200': { description: 'Local get' } } },
            delete: { responses: { '204': { description: 'Deleted' } } },
          },
          '/files/{id}': { $ref: '#/components/pathItems/FileAlias' },
          '/spaced': { $ref: '#/components/pathItems/pet%20ById' },
          '/external': {
            $ref: './other.yaml#/paths/~1pets',
            post: { responses: { '201': { description: 'Created' } } },
          },
        },
        components: {
          pathItems: {
            Pets: {
              get: { responses: { '200': { description: 'OK' } } },
              post: { responses: { '201': { description: 'Created' } } },
            },
            Pet: {
              get: { responses: { '200': { description: 'OK' } } },
              put: { responses: { '200': { description: 'Updated' } } },
            },
            FileAlias: {
              $ref: '#/components/pathItems/File',
              head: { responses: { '200': { description: 'OK' } } },
            },
            File: {
              get: { responses: { '200': { description: 'OK' } } },
              additionalOperations: {
                COPY: { responses: { '201': { description: 'Created' } } },
              },
            },
            'pet ById': {
              get: { responses: { '200': { description: 'OK' } } },
            },
          },
        },
      } as OpenAPIDocument;

      // `/pets` contributes `get` and `post`. `/pets/{id}` contributes `put` from the target plus
      // local `get` and `delete` (`get` is shared, so it counts once). `/files/{id}` contributes
      // `head` from the alias and `get` plus `COPY` from the terminal Path Item. `/spaced` follows
      // the percent-encoded pointer. `/external` keeps its local `post`; the external ref is not
      // followed.
      expect(analyzeTotalOperations(definition)).toBe(10);
    });

    it('should count each path when OpenAPI 3.2 Path Item `$ref`s cycle', () => {
      const definition = {
        openapi: '3.2.0',
        info: { title: 'cycled path items', version: '1.0.0' },
        paths: {
          '/a': {
            $ref: '#/paths/~1b',
            get: { responses: { '200': { description: 'OK' } } },
          },
          '/b': {
            $ref: '#/paths/~1a',
            post: { responses: { '201': { description: 'Created' } } },
          },
        },
      } as OpenAPIDocument;

      // Each path keeps its own method and picks up the other path's method through the `$ref`.
      expect(analyzeTotalOperations(definition)).toBe(4);
    });

    it.each(['3.0.3', '3.1.0'])('should keep the historical path-item key count for OpenAPI %s', version => {
      const definition = {
        openapi: version,
        info: { title: 'historical count', version: '1.0.0' },
        paths: {
          '/shared': {
            summary: 'Shared',
            parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
            post: { responses: { '201': { description: 'Created' } } },
            get: { responses: { '200': { description: 'OK' } } },
          },
          '/pets': {
            $ref: '#/paths/~1shared',
            delete: { responses: { '204': { description: 'Deleted' } } },
          },
          '/alias': {
            $ref: '#/paths/~1shared',
          },
        },
      } as OpenAPIDocument;

      // `summary`, `parameters`, `post`, `get`, `$ref`, `delete`, `$ref`.
      expect(analyzeTotalOperations(definition)).toBe(7);
    });
  });

  describe('#analyzeWebhooks()', () => {
    it('should determine if a definition uses webhooks when it does', () => {
      expect(analyzeWebhooks(webhooks as OpenAPIDocument)).toStrictEqual(['#/webhooks/newPet']);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeWebhooks(readme as unknown as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzeXMLRequests()', () => {
    it('should determine if a definition has XML payloads', () => {
      expect(analyzeXMLRequests(trainTravel as unknown as OpenAPIDocument)).toStrictEqual([
        '#/paths/~1bookings/post/requestBody/content/application~1xml',
      ]);
    });

    it('should discover `+xml` vendor suffixes', () => {
      expect(
        analyzeXMLRequests({
          paths: {
            '/anything': {
              post: {
                requestBody: {
                  required: true,
                  content: {
                    'text/plain+xml': {
                      schema: {
                        type: 'array',
                        items: {
                          type: 'string',
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        } as any),
      ).toStrictEqual(['#/paths/~1anything/post/requestBody/content/text~1plain+xml']);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeXMLRequests(readme as unknown as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzeXMLResponses()', () => {
    it('should determine if a definition has XML responses', () => {
      expect(analyzeXMLResponses(petstore as OpenAPIDocument)).toStrictEqual([
        '#/paths/~1pet~1findByStatus/get/responses/200/content/application~1xml',
        '#/paths/~1pet~1findByTags/get/responses/200/content/application~1xml',
        '#/paths/~1pet~1{petId}/get/responses/200/content/application~1xml',
        '#/paths/~1store~1order/post/responses/200/content/application~1xml',
        '#/paths/~1store~1order~1{orderId}/get/responses/200/content/application~1xml',
        '#/paths/~1user~1login/get/responses/200/content/application~1xml',
        '#/paths/~1user~1{username}/get/responses/200/content/application~1xml',
      ]);
    });

    it('should discover `+xml` vendor suffixes', () => {
      expect(
        analyzeXMLResponses({
          paths: {
            '/anything': {
              get: {
                responses: {
                  '200': {
                    description: 'successful operation',
                    content: {
                      'text/plain+xml': {
                        schema: {
                          type: 'array',
                          items: {
                            type: 'string',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        } as any),
      ).toStrictEqual(['#/paths/~1anything/get/responses/200/content/text~1plain+xml']);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeXMLResponses(readme as unknown as OpenAPIDocument)).toHaveLength(0);
    });
  });

  describe('#analyzeXMLSchemas()', () => {
    it('should determine if a definition uses the XML object', () => {
      expect(analyzeXMLSchemas(trainTravel as unknown as OpenAPIDocument)).toStrictEqual([
        '#/components/schemas/Booking',
        '#/components/schemas/Problem',
        '#/components/schemas/Station',
        '#/components/schemas/Trip',
        '#/components/schemas/Wrapper-Collection',
      ]);
    });

    it('should not detect the `+xml` vendor suffix as an XML object', () => {
      expect(analyzeXMLSchemas(responses as unknown as OpenAPIDocument)).toHaveLength(0);
    });

    it("should not find where it doesn't exist", () => {
      expect(analyzeXMLSchemas(readme as unknown as OpenAPIDocument)).toHaveLength(0);
    });
  });
});
