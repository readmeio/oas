/**
 * This file has been extracted and modified from Swagger UI.
 *
 * @license Apache-2.0
 * @see {@link https://github.com/swagger-api/swagger-ui/blob/master/test/unit/core/plugins/samples/fn.js}
 */
import type { OpenAPIDocument, SchemaObject } from '../../src/types.js';

import { describe, expect, it } from 'vitest';

import sampleFromSchema from '../../src/samples/index.js';

function withSchemas(schemas: Record<string, SchemaObject>): OpenAPIDocument {
  return { openapi: '3.1.0', info: { title: 'test', version: '1.0' }, paths: {}, components: { schemas } };
}

describe('sampleFromSchema', () => {
  it('returns object with no readonly fields for parameter', () => {
    const definition: SchemaObject = {
      type: 'object',
      properties: {
        id: {
          type: 'integer',
        },
        readOnlyDog: {
          readOnly: true,
          type: 'string',
        },
      },
    };

    const expected = {
      id: 0,
    };

    expect(sampleFromSchema(definition, { includeReadOnly: false })).toStrictEqual(expected);
  });

  it('returns object with readonly fields for parameter, with includeReadOnly', () => {
    const definition: SchemaObject = {
      type: 'object',
      properties: {
        id: {
          type: 'integer',
        },
        readOnlyDog: {
          readOnly: true,
          type: 'string',
          default: 'woof',
        },
      },
    };

    const expected = {
      id: 0,
      readOnlyDog: 'woof',
    };

    expect(sampleFromSchema(definition, { includeReadOnly: true })).toStrictEqual(expected);
  });

  it('returns object without deprecated fields for parameter', () => {
    const definition: SchemaObject = {
      type: 'object',
      properties: {
        id: {
          type: 'integer',
        },
        deprecatedProperty: {
          deprecated: true,
          type: 'string',
        },
      },
    };

    const expected = {
      id: 0,
    };

    expect(sampleFromSchema(definition)).toStrictEqual(expected);
  });

  it('returns object without writeonly fields for parameter', () => {
    const definition: SchemaObject = {
      type: 'object',
      properties: {
        id: {
          type: 'integer',
        },
        writeOnlyDog: {
          writeOnly: true,
          type: 'string',
        },
      },
    };

    const expected = {
      id: 0,
    };

    expect(sampleFromSchema(definition)).toStrictEqual(expected);
  });

  it('returns early if it find an examples property', () => {
    const definition: SchemaObject = {
      type: 'object',
      properties: {
        id: {
          type: 'integer',
          examples: [2, 3],
        },
        writeOnlyDog: {
          writeOnly: true,
          type: 'string',
        },
      },
    };

    const expected = {
      id: 2,
    };

    expect(sampleFromSchema(definition)).toStrictEqual(expected);
  });

  it('returns object with writeonly fields for parameter, with includeWriteOnly', () => {
    const definition: SchemaObject = {
      type: 'object',
      properties: {
        id: {
          type: 'integer',
        },
        writeOnlyDog: {
          writeOnly: true,
          type: 'string',
        },
      },
    };

    const expected = {
      id: 0,
      writeOnlyDog: 'string',
    };

    expect(sampleFromSchema(definition, { includeWriteOnly: true })).toStrictEqual(expected);
  });

  describe('primitive type handling', () => {
    it('should handle when an unknown type is detected', () => {
      const definition: SchemaObject = {
        type: 'array',
        // @ts-expect-error We're testing the failure case for `png` not being a valid type.
        items: {
          type: 'png',
        },
      };

      const expected = ['Unknown Type: png'];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('should return an undefined value for a `file` type', () => {
      const definition: SchemaObject = {
        type: 'array',
        // @ts-expect-error We're testing the failure case for `file` not being a valid type.
        items: {
          type: 'file',
        },
      };

      const expected = [undefined];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    describe('`type: mixed`', () => {
      it('returns a boolean for a `boolean` array type', () => {
        const definition: SchemaObject = {
          type: ['boolean'],
        };

        expect(sampleFromSchema(definition)).toBe(true);
      });

      it('returns a non-null example for a mixed type of two types', () => {
        const definition: SchemaObject = {
          type: ['null', 'boolean'],
        };

        expect(sampleFromSchema(definition)).toBe(true);
      });

      it('returns a non-null example for a mixed type of more than two types', () => {
        const definition: SchemaObject = {
          type: ['null', 'integer', 'boolean'],
        };

        // We're just picking whatever the first type we see and am generating an example for that.
        expect(sampleFromSchema(definition)).toBe(0);
      });

      it('should be able to handle a mixed `null` and `object` type', () => {
        const definition: SchemaObject = {
          anyOf: [
            {
              type: 'null',
            },
            {
              type: 'object',
              properties: {
                buster: {
                  type: 'string',
                },
              },
            },
          ],
        };

        expect(sampleFromSchema(definition)).toStrictEqual({
          buster: 'string',
        });
      });
    });

    describe('`type: null`', () => {
      it('returns a null for a null type', () => {
        const definition: SchemaObject = {
          type: 'null',
        };

        const expected = null;

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });
    });

    describe('`type: boolean`', () => {
      it('returns a boolean for a boolean', () => {
        const definition: SchemaObject = {
          type: 'boolean',
        };

        const expected = true;

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });

      it('returns a default value for a boolean with a default present', () => {
        const definition: SchemaObject = {
          type: 'boolean',
          default: false,
        };

        const expected = false;

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });
    });

    describe('`type: number`', () => {
      it('returns a number for a number with no format', () => {
        const definition: SchemaObject = {
          type: 'number',
        };

        const expected = 0;

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });

      it('returns a number for a number with format=float', () => {
        const definition: SchemaObject = {
          type: 'number',
          format: 'float',
        };

        const expected = 0.0;

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });

      it('returns a default value for a number with a default present', () => {
        const definition: SchemaObject = {
          type: 'number',
          default: 123,
        };

        const expected = 123;

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });
    });

    describe('`type: string`', () => {
      it('returns a date-time for a string with format=date-time', () => {
        const definition: SchemaObject = {
          type: 'string',
          format: 'date-time',
        };

        // 2022-01-24T21:26:50.058Z
        expect(sampleFromSchema(definition)).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}.\d{3}Z/);
      });

      it('returns a date for a string with format=date', () => {
        const definition: SchemaObject = {
          type: 'string',
          format: 'date',
        };

        const expected = new Date().toISOString().substring(0, 10);

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });

      it('returns a UUID for a string with format=uuid', () => {
        const definition: SchemaObject = {
          type: 'string',
          format: 'uuid',
        };

        const expected = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });

      it('returns a hostname for a string with format=hostname', () => {
        const definition: SchemaObject = {
          type: 'string',
          format: 'hostname',
        };

        const expected = 'example.com';

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });

      it('returns an IPv4 address for a string with format=ipv4', () => {
        const definition: SchemaObject = {
          type: 'string',
          format: 'ipv4',
        };

        const expected = '198.51.100.42';

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });

      it('returns an IPv6 address for a string with format=ipv6', () => {
        const definition: SchemaObject = {
          type: 'string',
          format: 'ipv6',
        };

        const expected = '2001:0db8:5b96:0000:0000:426f:8e17:642a';

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });

      it('returns an email for a string with format=email', () => {
        const definition: SchemaObject = {
          type: 'string',
          format: 'email',
        };

        const expected = 'user@example.com';

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });

      it('returns a default value for a string with a default present', () => {
        const definition: SchemaObject = {
          type: 'string',
          default: 'test',
        };

        const expected = 'test';

        expect(sampleFromSchema(definition)).toStrictEqual(expected);
      });
    });
  });

  describe('mising `type`', () => {
    it('should handle if an object is present but is missing `type: object`', () => {
      const definition: SchemaObject = {
        properties: {
          foo: {
            type: 'string',
          },
        },
      };

      const expected = {
        foo: 'string',
      };

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('should handle if an array is present but is missing `type: array`', () => {
      const definition: SchemaObject = {
        items: {
          type: 'string',
        },
      };

      const expected = ['string'];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    // Techncally this is a malformed schema, but we should do our best to support it.
    it('should handle if an array if present but is missing `items`', () => {
      const definition: SchemaObject = {
        type: 'array',
      };

      const expected = [];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it("should handle a case where no type is present and the schema can't be determined to be an object or array", () => {
      const definition: SchemaObject = {
        type: 'object',
        properties: {
          foo: {
            format: 'date',
          },
        },
      };

      const expected = {
        foo: undefined,
      };

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });
  });

  describe('`type: array`', () => {
    it('returns array with sample of array type', () => {
      const definition: SchemaObject = {
        type: 'array',
        items: {
          type: 'integer',
        },
      };

      const expected = [0];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns string for example for array that has example of type string', () => {
      const definition: SchemaObject = {
        type: 'array',
        items: {
          type: 'string',
        },
        example: 'dog',
      };

      const expected = 'dog';

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns array of examples for array that has examples', () => {
      const definition: SchemaObject = {
        type: 'array',
        items: {
          type: 'string',
        },
        example: ['dog', 'cat'],
      };

      const expected = ['dog', 'cat'];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns array of samples for oneOf type', () => {
      const definition: SchemaObject = {
        type: 'array',
        items: {
          type: 'string',
          oneOf: [
            {
              type: 'integer',
            },
          ],
        },
      };

      const expected = [0];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns array of samples for oneOf types', () => {
      const definition: SchemaObject = {
        type: 'array',
        items: {
          type: 'string',
          oneOf: [
            {
              type: 'string',
            },
            {
              type: 'integer',
            },
          ],
        },
      };

      const expected = ['string', 0];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns array of samples for oneOf examples', () => {
      const definition: SchemaObject = {
        type: 'array',
        items: {
          type: 'string',
          oneOf: [
            {
              type: 'string',
              example: 'dog',
            },
            {
              type: 'integer',
              example: 1,
            },
          ],
        },
      };

      const expected = ['dog', 1];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns array of samples for anyOf type', () => {
      const definition: SchemaObject = {
        type: 'array',
        items: {
          type: 'string',
          anyOf: [
            {
              type: 'integer',
            },
          ],
        },
      };

      const expected = [0];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns array of samples for anyOf types', () => {
      const definition: SchemaObject = {
        type: 'array',
        items: {
          type: 'string',
          anyOf: [
            {
              type: 'string',
            },
            {
              type: 'integer',
            },
          ],
        },
      };

      const expected = ['string', 0];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns array of samples for anyOf examples', () => {
      const definition: SchemaObject = {
        type: 'array',
        items: {
          type: 'string',
          anyOf: [
            {
              type: 'string',
              example: 'dog',
            },
            {
              type: 'integer',
              example: 1,
            },
          ],
        },
      };

      const expected = ['dog', 1];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns null for a null example', () => {
      const definition: SchemaObject = {
        type: 'object',
        properties: {
          foo: {
            type: 'string',
            nullable: true,
            example: null,
          },
        },
      };

      const expected = {
        foo: null,
      };

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns null for a null object-level example', () => {
      const definition: SchemaObject = {
        type: 'object',
        properties: {
          foo: {
            type: 'string',
            nullable: true,
          },
        },
        example: {
          foo: null,
        },
      };

      const expected = {
        foo: null,
      };

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });
  });

  describe('JSON-encoded string examples', () => {
    it.each<[string, SchemaObject, unknown]>([
      ['an array', { type: 'array', items: { type: 'integer' }, example: '[1]' }, [1]],
      ['an object', { type: 'object', example: '{"a": 1}' }, { a: 1 }],
      ['a nullable array', { type: ['array', 'null'], example: '["a"]' }, ['a']],
      ['an array with no `type`', { items: { type: 'string' }, example: '["a"]' }, ['a']],
    ])('parses the example for %s', (_, definition, expected) => {
      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it.each<[string, SchemaObject]>([
      ['a string', { type: 'string', example: '{ "some_key": "1" }' }],
      ['a string or object', { type: ['string', 'object'], example: '{"a": 1}' }],
      ['an array whose example parses to an object', { type: 'array', example: '{"a": 1}' }],
      ['an object whose example parses to an array', { type: 'object', example: '["a"]' }],
      ['an array whose example parses to a primitive', { type: 'array', example: '1' }],
      ['a schema with no type', { example: '["a"]' }],
      [
        'an `anyOf` that allows a string',
        { properties: {}, anyOf: [{ type: 'string' }, { type: 'object' }], example: '{"a": 1}' },
      ],
      [
        'a `oneOf` that allows a string',
        { type: 'object', oneOf: [{ type: 'string' }, { type: 'object' }], example: '{"a": 1}' },
      ],
      ['an `allOf` branch that allows a string', { allOf: [{ type: 'array' }, { type: 'string' }], example: '["a"]' }],
      [
        'an `allOf` branch with a `oneOf`',
        { allOf: [{ oneOf: [{ type: 'string' }, { type: 'array' }] }], example: '["a"]' },
      ],
    ])('keeps the example as a string for %s', (_, definition) => {
      expect(sampleFromSchema(definition)).toStrictEqual(definition.example);
    });

    it('parses the first `examples` entry of a property', () => {
      const definition: SchemaObject = {
        type: 'object',
        properties: {
          tags: { type: 'array', items: { type: 'string' }, examples: ['["a", "b"]'] },
          note: { type: 'string', examples: ['["a", "b"]'] },
        },
      };

      expect(sampleFromSchema(definition)).toStrictEqual({ tags: ['a', 'b'], note: '["a", "b"]' });
    });

    it('parses examples on `$ref` schemas', () => {
      const definition = withSchemas({
        Tags: { type: 'array', items: { type: 'string' }, example: '["a", "b"]' },
        Note: { type: 'string', example: '["a", "b"]' },
      });

      const schema: SchemaObject = {
        type: 'object',
        properties: {
          tags: { $ref: '#/components/schemas/Tags' },
          note: { $ref: '#/components/schemas/Note' },
        },
        additionalProperties: { $ref: '#/components/schemas/Tags' },
      };

      expect(sampleFromSchema(schema, { definition })).toStrictEqual({
        tags: ['a', 'b'],
        note: '["a", "b"]',
        additionalProp: ['a', 'b'],
      });
    });

    it('parses examples whose type comes from another `allOf` branch', () => {
      const definition: SchemaObject = {
        allOf: [{ type: 'array', items: { type: 'string' } }, { example: '["a", "b"]' }],
      };

      expect(sampleFromSchema(definition)).toStrictEqual(['a', 'b']);
    });

    it('parses examples on a schema whose type comes from its `allOf` branches', () => {
      const definition = withSchemas({
        Tags: { type: 'array', items: { type: 'string' } },
        // Refers back to itself through `allOf`.
        Loop: { allOf: [{ $ref: '#/components/schemas/Loop' }, { type: 'array' }] },
      });

      expect(sampleFromSchema({ allOf: [{ type: 'array' }], example: '["a"]' })).toStrictEqual(['a']);
      expect(
        sampleFromSchema({ allOf: [{ $ref: '#/components/schemas/Tags' }], example: '["a"]' }, { definition }),
      ).toStrictEqual(['a']);
      expect(
        sampleFromSchema({ allOf: [{ $ref: '#/components/schemas/Loop' }], example: '["a"]' }, { definition }),
      ).toStrictEqual(['a']);
    });

    it('parses `examples` set alongside a `$ref`', () => {
      const definition = withSchemas({ Tags: { type: 'array', items: { type: 'string' } } });

      expect(
        sampleFromSchema(
          { type: 'object', properties: { tags: { $ref: '#/components/schemas/Tags', examples: ['["a"]'] } } },
          { definition },
        ),
      ).toStrictEqual({ tags: ['a'] });
    });

    it('parses examples whose `anyOf`/`oneOf` variants are all arrays or objects', () => {
      const definition = withSchemas({
        Base: { type: 'object', properties: { id: { type: 'integer' } } },
        Cat: { allOf: [{ $ref: '#/components/schemas/Base' }, { properties: { meows: { type: 'boolean' } } }] },
        Dog: { allOf: [{ $ref: '#/components/schemas/Base' }, { properties: { barks: { type: 'boolean' } } }] },
      });

      expect(
        sampleFromSchema(
          { oneOf: [{ $ref: '#/components/schemas/Cat' }, { $ref: '#/components/schemas/Dog' }], example: '{"id": 1}' },
          { definition },
        ),
      ).toStrictEqual({ id: 1 });
      expect(sampleFromSchema({ anyOf: [{ type: 'array' }, { items: {} }], example: '["a"]' })).toStrictEqual(['a']);
    });

    it('keeps the example as a string when an `anyOf`/`oneOf` variant declares no type', () => {
      expect(sampleFromSchema({ oneOf: [{ type: 'object' }, {}], example: '{"a": 1}' })).toBe('{"a": 1}');
    });

    describe('deep schemas', () => {
      const chainLength = 200;
      const chainedDefinition = withSchemas(
        Object.fromEntries(
          Array.from({ length: chainLength }, (_, i) => [
            `Link${i}`,
            i === chainLength - 1 ? { type: 'array' } : { allOf: [{ $ref: `#/components/schemas/Link${i + 1}` }] },
          ]),
        ),
      );

      it('resolves a type declared at the end of a long `allOf` chain', () => {
        expect(
          sampleFromSchema(
            { allOf: [{ $ref: '#/components/schemas/Link0' }], example: '["a"]' },
            {
              definition: chainedDefinition,
            },
          ),
        ).toStrictEqual(['a']);
      });

      it('terminates on `allOf` branches that refer to each other', () => {
        const definition = withSchemas({
          A: { allOf: [{ $ref: '#/components/schemas/B' }] },
          B: { allOf: [{ $ref: '#/components/schemas/A' }, { type: 'object' }] },
        });

        expect(
          sampleFromSchema({ allOf: [{ $ref: '#/components/schemas/A' }], example: '{"a": 1}' }, { definition }),
        ).toStrictEqual({ a: 1 });
      });

      it('does not resolve `allOf` branches for examples that cannot be an array or object', () => {
        let reads = 0;
        const definition = new Proxy(chainedDefinition, {
          get: (target, key, receiver) => {
            reads += 1;
            return Reflect.get(target, key, receiver);
          },
        });

        ['plain text', '1', 'true', '[not json'].forEach(example => {
          expect(sampleFromSchema({ allOf: [{ $ref: '#/components/schemas/Link0' }], example }, { definition })).toBe(
            example,
          );
        });

        expect(reads).toBe(0);
      });

      it('parses examples at every level of a deeply nested schema', () => {
        const depth = 300;
        let schema: SchemaObject = { type: 'array', example: '["leaf"]' };
        let expected: unknown = ['leaf'];
        for (let i = 0; i < depth; i += 1) {
          schema = { type: 'object', properties: { child: schema, tags: { type: 'array', example: '["a"]' } } };
          expected = { child: expected, tags: ['a'] };
        }

        expect(sampleFromSchema(schema)).toStrictEqual(expected);
      });
    });
  });

  describe('additionalProperties', () => {
    it('returns object with additional props', () => {
      const definition: SchemaObject = {
        type: 'object',
        properties: {
          dog: {
            type: 'string',
          },
        },
        additionalProperties: {
          type: 'string',
        },
      };

      const expected = {
        additionalProp: 'string',
        dog: 'string',
      };

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns object with additional props=true', () => {
      const definition: SchemaObject = {
        type: 'object',
        properties: {
          dog: {
            type: 'string',
          },
        },
        additionalProperties: true,
      };

      const expected = {
        additionalProp: {},
        dog: 'string',
      };

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns object with 2 properties with no type passed but properties', () => {
      const definition: SchemaObject = {
        properties: {
          alien: {
            type: 'string',
          },
          dog: {
            type: 'integer',
          },
        },
      };

      const expected = {
        alien: 'string',
        dog: 0,
      };

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns object with additional props with no type passed', () => {
      const definition: SchemaObject = {
        additionalProperties: {
          type: 'string',
        },
      };

      const expected = {
        additionalProp: 'string',
      };

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });
  });

  describe('enums', () => {
    it('returns default value when enum provided', () => {
      const definition: SchemaObject = {
        type: 'string',
        default: 'one',
        enum: ['two', 'one'],
      };

      const expected = 'one';

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('returns example value when provided', () => {
      const definition: SchemaObject = {
        type: 'string',
        default: 'one',
        example: 'two',
        enum: ['two', 'one'],
      };

      const expected = 'two';

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('sets first enum if provided', () => {
      const definition: SchemaObject = {
        type: 'string',
        enum: ['one', 'two'],
      };

      const expected = 'one';

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    // @todo this should really return `['1', '2']` as the expected data
    it('returns array with default values', () => {
      const definition = {
        items: {
          enum: ['one', 'two'],
          type: 'string',
        },
        default: ['1', '2'],
      };

      const expected = ['one'];

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });
  });

  describe('polymorphism', () => {
    it('should handle an allOf schema', () => {
      const definition: SchemaObject = {
        allOf: [
          {
            type: 'object',
            properties: {
              name: {
                type: 'string',
              },
              tag: {
                type: 'string',
              },
            },
          },
          {
            type: 'object',
            properties: {
              id: {
                type: 'integer',
                format: 'int64',
              },
            },
          },
        ],
      };

      const expected = {
        name: 'string',
        tag: 'string',
        id: 0,
      };

      expect(sampleFromSchema(definition)).toStrictEqual(expected);
    });

    it('should grab properties from allOf polymorphism', () => {
      const polymorphismSchema: SchemaObject = {
        allOf: [
          {
            type: 'object',
            properties: {
              param1: {
                allOf: [
                  {
                    type: 'object',
                    properties: {
                      name: {
                        type: 'string',
                        example: 'Owlbert',
                      },
                    },
                  },
                ],
                type: 'object',
              },
              param2: {
                allOf: [
                  {
                    type: 'object',
                    properties: {
                      description: {
                        type: 'string',
                        example: 'Mascot of ReadMe',
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      };

      const expected = {
        param1: {
          name: 'Owlbert',
        },
        param2: {
          description: 'Mascot of ReadMe',
        },
      };

      expect(sampleFromSchema(polymorphismSchema)).toStrictEqual(expected);
    });

    it('should grab first property from anyOf/oneOf polymorphism', () => {
      const polymorphismSchema: SchemaObject = {
        allOf: [
          {
            type: 'object',
            properties: {
              param1: {
                allOf: [
                  {
                    type: 'object',
                    properties: {
                      name: {
                        type: 'string',
                        example: 'Owlbert',
                      },
                    },
                  },
                ],
                type: 'object',
              },
              param2: {
                anyOf: [
                  {
                    type: 'object',
                    properties: {
                      position: {
                        type: 'string',
                        example: 'Chief Whimsical Officer',
                      },
                    },
                  },
                  {
                    type: 'object',
                    properties: {
                      description: {
                        type: 'string',
                        example: 'Mascot of ReadMe',
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      };

      const expected = {
        param1: {
          name: 'Owlbert',
        },
        param2: {
          position: 'Chief Whimsical Officer',
        },
      };

      expect(sampleFromSchema(polymorphismSchema)).toStrictEqual(expected);
    });
  });
});
