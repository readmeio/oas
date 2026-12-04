import type { HttpMethods } from '../../../src/types.js';

import petstoreSpec from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import responseExamplesSpec from '@readme/oas-examples/3.0/json/response-examples.json' with { type: 'json' };
import { beforeEach, describe, expect, it } from 'vitest';

import Oas from '../../../src/index.js';
import circularSpec from '../../__datasets__/circular.json' with { type: 'json' };
import deprecatedSpec from '../../__datasets__/deprecated.json' with { type: 'json' };
import cx3172 from '../../__datasets__/issues/CX-3172.json' with { type: 'json' };
import cx3191 from '../../__datasets__/issues/CX-3191.json' with { type: 'json' };
import cx3408 from '../../__datasets__/issues/CX-3408.json' with { type: 'json' };
import cx3480 from '../../__datasets__/issues/CX-3480.json' with { type: 'json' };
import operationExamplesSpec from '../../__datasets__/operation-examples.json' with { type: 'json' };
import readonlyWriteonlySpec from '../../__datasets__/readonly-writeonly.json' with { type: 'json' };
import { jsonStringifyClean } from '../../__fixtures__/json-stringify-clean.js';

describe('.getResponseExamples()', () => {
  let operationExamples: Oas;
  let petstore: Oas;
  let readonlyWriteonly: Oas;
  let responseExamples: Oas;

  beforeEach(() => {
    operationExamples = Oas.init(structuredClone(operationExamplesSpec));
    petstore = Oas.init(structuredClone(petstoreSpec));
    readonlyWriteonly = Oas.init(structuredClone(readonlyWriteonlySpec));
    responseExamples = Oas.init(structuredClone(responseExamplesSpec));
  });

  it('should generate an example from an OpenAPI 3.2 response content `$ref`', () => {
    const oas = Oas.init({
      openapi: '3.2.0',
      info: { title: 'media types', version: '1.0.0' },
      paths: {
        '/files/{id}': {
          get: {
            operationId: 'getFile',
            responses: {
              '200': {
                description: 'OK',
                content: {
                  'application/json': { $ref: '#/components/mediaTypes/File' },
                },
              },
            },
          },
        },
      },
      components: {
        mediaTypes: {
          File: { schema: { $ref: '#/components/schemas/File' } },
        },
        schemas: {
          File: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              size: { type: 'integer' },
            },
          },
        },
      },
    });

    expect(oas.operation('/files/{id}', 'get').getResponseExamples()).toStrictEqual([
      {
        status: '200',
        mediaTypes: {
          'application/json': [{ value: { id: 'string', size: 0 } }],
        },
      },
    ]);
  });

  it('should handle if there are no responses', () => {
    const operation = operationExamples.operation('/nothing', 'get');

    expect(operation.getResponseExamples()).toStrictEqual([]);
  });

  it('should handle if there are no response schemas', () => {
    const operation = operationExamples.operation('/no-response-schemas', 'get');

    expect(operation.getResponseExamples()).toStrictEqual([]);
  });

  it('should support */* media types', () => {
    const operation = operationExamples.operation('/wildcard-media-type', 'post');

    expect(operation.getResponseExamples()).toStrictEqual([
      {
        status: '200',
        mediaTypes: {
          '*/*': [
            {
              value: {
                id: 12343354,
                email: 'test@example.com',
                name: 'Test user name',
              },
            },
          ],
        },
      },
    ]);
  });

  it('should do its best at handling circular schemas', () => {
    const circular = Oas.init(structuredClone(circularSpec));
    const operation = circular.operation('/', 'get');

    const examples = operation.getResponseExamples();

    expect(examples).toHaveLength(1);
    expect(examples[0].mediaTypes['application/json']).toStrictEqual([
      {
        value: {
          dateTime: expect.any(String),
          offsetAfter: {
            id: 'string',
            rules: {
              transitions: [
                {
                  dateTime: expect.any(String),
                  offsetAfter: undefined,
                  offsetBefore: undefined,
                },
              ],
            },
          },
          offsetBefore: {
            id: 'string',
            rules: {
              transitions: [
                {
                  dateTime: expect.any(String),
                  offsetAfter: undefined,
                  offsetBefore: undefined,
                },
              ],
            },
          },
        },
      },
    ]);
  });

  it('should return an empty example if headers exist on a response with no content', () => {
    const operation = operationExamples.operation('/headers-but-no-content', 'post');

    expect(operation.getResponseExamples()).toStrictEqual([
      {
        status: '200',
        mediaTypes: {
          '*/*': [],
        },
        onlyHeaders: true,
      },
    ]);
  });

  describe('no curated examples present', () => {
    it('should not generate an example schema if there is no documented schema and an empty example', () => {
      const operation = operationExamples.operation('/emptyexample', 'post');

      expect(operation.getResponseExamples()).toStrictEqual([
        {
          status: '200',
          mediaTypes: {
            'application/json': [],
          },
        },
      ]);
    });

    it('should generate examples if an `examples` property is present but empty', () => {
      const operation = operationExamples.operation('/emptyexample-with-schema', 'post');

      expect(operation.getResponseExamples()).toStrictEqual([
        {
          status: '200',
          mediaTypes: {
            'application/json': [
              {
                value: [
                  {
                    id: 0,
                    name: 'string',
                  },
                ],
              },
            ],
          },
        },
      ]);
    });

    it('should generate examples if none are readily available', () => {
      const petExample = [
        {
          id: 25,
          category: {
            id: 0,
            name: 'string',
          },
          name: 'doggie',
          photoUrls: ['https://example.com/photo.png'],
          tags: [
            {
              id: 0,
              name: 'string',
            },
          ],
          status: 'available',
        },
      ];

      const operation = petstore.operation('/pet/findByStatus', 'get');

      expect(operation.getResponseExamples()).toStrictEqual([
        {
          status: '200',
          mediaTypes: {
            // Though this operation responds with `application/json` and `application/xml`, since
            // there aren't any examples present we can only generate an example for the JSON
            // response as what we generate is JSON, not XML.
            'application/json': [
              {
                value: petExample,
              },
            ],
            'application/xml': [],
          },
        },
      ]);
    });
  });

  describe('defined within response `content`', () => {
    const userExample = {
      id: 12343354,
      email: 'test@example.com',
      name: 'Test user name',
    };

    describe('`example`', () => {
      it('should return examples', () => {
        const operation = operationExamples.operation('/single-media-type-single-example-in-example-prop', 'post');

        expect(operation.getResponseExamples()).toStrictEqual([
          {
            status: '200',
            mediaTypes: {
              'application/json': [
                {
                  value: userExample,
                },
              ],
            },
          },
        ]);
      });

      it('should not fail if the example is a string', () => {
        const operation = operationExamples.operation(
          '/single-media-type-single-example-in-example-prop-thats-a-string',
          'post',
        );

        expect(operation.getResponseExamples()).toStrictEqual([
          {
            status: '200',
            mediaTypes: {
              'application/json': [
                {
                  value: 'column1,column2,column3,column4',
                },
              ],
            },
          },
        ]);
      });

      describe('$ref support', () => {
        it('should transform a `$ref` in a singular example', () => {
          const operation = operationExamples.operation(
            '/single-media-type-single-example-in-example-prop-with-ref',
            'post',
          );

          expect(operation.getResponseExamples()).toStrictEqual([
            {
              status: '200',
              mediaTypes: {
                'application/json': [
                  {
                    value: {
                      value: userExample,
                    },
                  },
                ],
              },
            },
          ]);
        });
      });
    });

    describe('`examples`', () => {
      it.each<[string, string, HttpMethods]>([
        ['should return examples', '/examples-at-mediaType-level', 'post'],
        [
          'should return examples if there are examples for the operation, and one of the examples is a $ref',
          '/ref-examples',
          'post',
        ],
      ])('%s', (_, path, method) => {
        const operation = operationExamples.operation(path, method);

        expect(operation.getResponseExamples()).toStrictEqual([
          {
            status: '200',
            mediaTypes: {
              'application/json': [
                {
                  summary: 'response',
                  title: 'response',
                  value: {
                    user: {
                      email: 'test@example.com',
                      name: 'Test user name',
                    },
                  },
                },
              ],
            },
          },
          {
            status: '400',
            mediaTypes: {
              'application/xml': [
                {
                  summary: 'response',
                  title: 'response',
                  value:
                    '<?xml version="1.0" encoding="UTF-8"?><note><to>Tove</to><from>Jani</from><heading>Reminder</heading><body>Don\'t forget me this weekend!</body></note>',
                },
              ],
            },
          },
          {
            status: 'default',
            mediaTypes: {
              'application/json': [
                {
                  summary: 'response',
                  title: 'response',
                  value: {
                    user: {
                      id: 12343354,
                      email: 'test@example.com',
                      name: 'Test user name',
                    },
                  },
                },
              ],
            },
          },
        ]);
      });

      it('should not fail if the example is a string', () => {
        const operation = operationExamples.operation(
          '/single-media-type-single-example-in-examples-prop-that-are-strings',
          'post',
        );

        expect(operation.getResponseExamples()).toStrictEqual([
          {
            status: '200',
            mediaTypes: {
              'application/json': [
                {
                  summary: 'An example of a cat',
                  title: 'cat',
                  value: jsonStringifyClean({
                    name: 'Fluffy',
                    petType: 'Cat',
                  }),
                },
              ],
            },
          },
          {
            status: '400',
            mediaTypes: {
              'application/xml': [
                {
                  summary: 'response',
                  title: 'response',
                  value:
                    '<?xml version="1.0" encoding="UTF-8"?><note><to>Tove</to><from>Jani</from><heading>Reminder</heading><body>Don\'t forget me this weekend!</body></note>',
                },
              ],
            },
          },
        ]);
      });

      it('should not fail if the example is null', () => {
        const spec = new Oas({
          openapi: '3.0.3',
          info: { title: 'testing', version: '1.0.0' },
          paths: {
            '/': {
              get: {
                responses: {
                  500: {
                    description: 'not ok',
                    content: {
                      'application/json': {
                        schema: {
                          type: 'string',
                        },
                      },
                      'application/x-json': { examples: { response: { value: null } } },
                    },
                  },
                },
              },
            },
          },
        });

        expect(spec.operation('/', 'get').getResponseExamples()).toStrictEqual([
          {
            status: '500',
            mediaTypes: {
              'application/json': [
                {
                  value: 'string',
                },
              ],
              'application/x-json': [
                {
                  summary: 'response',
                  title: 'response',
                  value: null,
                },
              ],
            },
          },
        ]);
      });

      it('should not fail if the example is an array', () => {
        const operation = operationExamples.operation(
          '/single-media-type-single-example-in-examples-prop-that-are-arrays',
          'post',
        );

        expect(operation.getResponseExamples()).toStrictEqual([
          {
            status: '200',
            mediaTypes: {
              'application/json': [
                {
                  summary: 'An example of a cat',
                  title: 'cat',
                  value: jsonStringifyClean([
                    {
                      name: 'Fluffy',
                      petType: 'Cat',
                    },
                  ]),
                },
              ],
            },
          },
          {
            status: '400',
            mediaTypes: {
              'application/xml': [
                {
                  summary: 'response',
                  title: 'response',
                  value:
                    '<?xml version="1.0" encoding="UTF-8"?><note><to>Tove</to><from>Jani</from><heading>Reminder</heading><body>Don\'t forget me this weekend!</body></note>',
                },
              ],
            },
          },
        ]);
      });

      it('should return multiple nested examples if there are multiple media types types for the operation', () => {
        const operation = operationExamples.operation('/multi-media-types-multiple-examples', 'post');

        expect(operation.getResponseExamples()).toStrictEqual([
          {
            status: '200',
            mediaTypes: {
              'text/plain': [
                {
                  summary: 'response',
                  title: 'response',
                  value: 'OK',
                },
              ],
              'application/json': [
                {
                  summary: 'An example of a cat',
                  title: 'cat',
                  value: {
                    name: 'Fluffy',
                    petType: 'Cat',
                  },
                },
                {
                  summary: "An example of a dog with a cat's name",
                  title: 'dog',
                  value: {
                    name: 'Puma',
                    petType: 'Dog',
                  },
                },
              ],
            },
          },
          {
            status: '400',
            mediaTypes: {
              'application/xml': [
                {
                  summary: 'response',
                  title: 'response',
                  value:
                    '<?xml version="1.0" encoding="UTF-8"?><note><to>Tove</to><from>Jani</from><heading>Reminder</heading><body>Don\'t forget me this weekend!</body></note>',
                },
              ],
            },
          },
        ]);
      });

      describe('$ref support', () => {
        it('should support media type example `$ref` pointers', () => {
          const operation = responseExamples.operation('/examples', 'get');

          // Just a sanity check to ensure that the original schema has a `$ref` example.
          expect(operation.schema.responses?.default).toHaveProperty('content', {
            'application/json': {
              examples: {
                response: {
                  value: {
                    $ref: '#/components/schemas/UserResponse/example',
                  },
                },
              },
            },
            'text/csv, text/comma-separated-values': expect.any(Object),
          });

          const examples = operation.getResponseExamples();

          expect(examples.find(example => example.status === 'default')).toStrictEqual({
            status: 'default',
            mediaTypes: {
              'application/json': [
                {
                  summary: 'response',
                  title: 'response',
                  value: {
                    user: {
                      email: 'test@example.com',
                      name: 'Test user name',
                    },
                  },
                },
              ],
              'text/csv, text/comma-separated-values': expect.any(Array),
            },
          });

          expect(examples).toMatchSnapshot();
        });

        it('support deeply resolve nested `$ref` pointers', () => {
          const oas = Oas.init(structuredClone(cx3172));
          const operation = oas.operation('/v1/companies/{company_id}/admins', 'get');

          expect(operation.getResponseExamples()).toStrictEqual([
            {
              status: '200',
              mediaTypes: {
                'application/json': [
                  {
                    summary: 'Example',
                    title: 'Example',
                    value: [
                      {
                        uuid: 'admin_123',
                        email: 'admin@example.com',
                        first_name: 'Ada',
                        last_name: 'Lovelace',
                      },
                    ],
                  },
                ],
              },
            },
          ]);
        });

        it('should deeply resolve nested `$ref` pointers in schema-level examples', () => {
          const oas = Oas.init(structuredClone(cx3408));
          const operation = oas.operation('/inspections/{inspectionId}', 'get');

          expect(operation.getResponseExamples()).toStrictEqual([
            {
              status: '200',
              mediaTypes: {
                'application/json': [
                  {
                    value: {
                      id: '430',
                      photos: [
                        {
                          object: 'photo',
                          url: 'https://media.example.com/inspections/430/images/1c4bdd32-aa80-4355-a6aa-c56ed4c4102d',
                          field: null,
                        },
                      ],
                      created_at: '2014-04-01T19:00:00.000Z',
                    },
                  },
                ],
              },
            },
          ]);
        });

        it('should use schema-level examples before generating samples for allOf schemas', () => {
          const oas = Oas.init(structuredClone(cx3480));
          const operation = oas.operation('/composed', 'get');

          expect(operation.getResponseExamples()).toStrictEqual([
            {
              status: '200',
              mediaTypes: {
                'application/json': [
                  {
                    value: {
                      id: 'id_123',
                      label: 'Full example',
                    },
                  },
                ],
              },
            },
          ]);
        });

        it('should preserve unresolved `$ref` pointers in schema-level examples', () => {
          const oas = Oas.init(structuredClone(cx3408));
          const inspectionSchema = oas.api.components?.schemas?.Inspection;

          if (typeof inspectionSchema === 'object' && inspectionSchema && !('$ref' in inspectionSchema)) {
            inspectionSchema.example = {
              id: '430',
              photos: [
                {
                  $ref: 'https://example.com/schemas/Photo.json#/example',
                },
                {
                  $ref: '#/components/schemas/MissingPhoto/example',
                },
              ],
            };
          }

          const operation = oas.operation('/inspections/{inspectionId}', 'get');

          expect(operation.getResponseExamples()).toStrictEqual([
            {
              status: '200',
              mediaTypes: {
                'application/json': [
                  {
                    value: {
                      id: '430',
                      photos: [
                        {
                          $ref: 'https://example.com/schemas/Photo.json#/example',
                        },
                        {
                          $ref: '#/components/schemas/MissingPhoto/example',
                        },
                      ],
                    },
                  },
                ],
              },
            },
          ]);
        });

        it('should support examples in polymorphic schemas', () => {
          const oas = Oas.init(cx3191);
          const operation = oas.operation('/combined', 'get');

          expect(operation.getResponseExamples()).toStrictEqual([
            {
              status: '200',
              mediaTypes: {
                'application/json': [
                  {
                    value: {
                      id: 123,
                      name: 'John Doe',
                      active: true,
                      email: 'john.doe@example.com',
                    },
                  },
                ],
              },
            },
          ]);
        });
      });
    });
  });

  describe('readOnly / writeOnly handling', () => {
    it('should include `readOnly` schemas and exclude `writeOnly`', () => {
      const operation = readonlyWriteonly.operation('/', 'put');

      expect(operation.getResponseExamples()).toStrictEqual([
        {
          status: '200',
          mediaTypes: {
            'application/json': [
              {
                value: {
                  id: 'string',
                  propWithReadOnly: 'string',
                },
              },
            ],
          },
        },
      ]);
    });

    it('should retain `readOnly` and `writeOnly` settings when merging an allOf', () => {
      const operation = readonlyWriteonly.operation('/allOf', 'post');

      const today = new Date().toISOString().substring(0, 10);

      expect(operation.getResponseExamples()).toStrictEqual([
        {
          status: '200',
          mediaTypes: {
            'application/json': [
              {
                value: {
                  end_date: today,
                  end_hour: 'string',
                  id: 'string',
                  product_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
                  readOnly_primitive: 'string',
                  start_date: today,
                  start_hour: 'string',
                },
              },
            ],
          },
        },
      ]);
    });
  });

  describe('deprecated handling', () => {
    let deprecated: Oas;

    beforeEach(() => {
      deprecated = Oas.init(structuredClone(deprecatedSpec));
    });

    it('should include deprecated properties in examples', () => {
      const operation = deprecated.operation('/', 'post');

      expect(operation.getResponseExamples()).toStrictEqual([
        {
          mediaTypes: {
            'application/json': [{ value: [{ id: 0, name: 'string' }] }],
          },
          status: '200',
        },
      ]);
    });

    it('should pass through deprecated properties in examples on allOf schemas', () => {
      const operation = deprecated.operation('/allof-schema', 'post');

      expect(operation.getResponseExamples()).toStrictEqual([
        {
          mediaTypes: {
            'application/json': [{ value: [{ id: 0, name: 'string', category: 'string' }] }],
          },
          status: '200',
        },
      ]);
    });
  });

  it('sample generation should not corrupt the supplied operation', () => {
    const operation = readonlyWriteonly.operation('/', 'post');

    const today = new Date().toISOString().substring(0, 10);

    // Running this before `getResponseExamples` should have no effects on the output of the
    // `getResponseExamples` call.
    expect(operation.getRequestBodyExamples()).toStrictEqual([
      {
        mediaType: 'application/json',
        examples: [
          {
            value: {
              product_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
              start_date: today,
              end_date: today,
            },
          },
        ],
      },
    ]);

    expect(operation.getResponseExamples()).toStrictEqual([
      {
        status: '201',
        mediaTypes: {
          'application/json': [
            {
              value: {
                id: 'string',
                product_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
                start_date: today,
                end_date: today,
                start_hour: 'string',
                end_hour: 'string',
              },
            },
          ],
        },
      },
    ]);
  });
});
