// oxlint-disable vitest/expect-expect vitest/no-standalone-expect
import type { DataForHAR } from '../../../src/lib/types.js';

import toBeAValidHAR from 'jest-expect-har';
import { describe, expect, it, vi } from 'vitest';

import oasToHar from '../../../src/index.js';
import { createOas as oasFixture } from '../../__fixtures__/create-oas.js';
import {
  arrayInput,
  arrayInputEncoded,
  emptyInput,
  objectInput,
  objectInputEncoded,
  objectNestedObject,
  objectNestedObjectOfARidiculiousShape,
  stringInput,
  stringInputEncoded,
  undefinedArrayInput,
  undefinedInput,
  undefinedObjectInput,
} from '../../__fixtures__/style-data.js';

// oxlint-disable-next-line vitest/require-hook
expect.extend({ toBeAValidHAR });

const createOas = oasFixture('get');

const semicolon = ';'; // %3B when encoded, which we don't want
const equals = '='; // %3D when encoded, which we don't want
const comma = ','; // %2C when encoded, which we don't want

const assertMatrixPath = vi.defineHelper(async (operation, formData: DataForHAR, expected: string) => {
  const oas = createOas('/style-path/{color}', operation);
  const har = oasToHar(oas, oas.operation('/style-path/{color}', 'get'), formData);

  await expect(har).toBeAValidHAR();

  expect(har.log.entries[0].request.url).toBe(expected);
});

const assertLabelPath = vi.defineHelper(async (operation, formData: DataForHAR, expected: string) => {
  const oas = createOas('/style-path/{color}', operation);
  const har = oasToHar(oas, oas.operation('/style-path/{color}', 'get'), formData);

  await expect(har).toBeAValidHAR();

  expect(har.log.entries[0].request.url).toBe(expected);
});

const assertSimplePath = vi.defineHelper(async (operation, formData: DataForHAR, expected: string) => {
  const oas = createOas('/style-path/{color}', operation);
  const har = oasToHar(oas, oas.operation('/style-path/{color}', 'get'), formData);

  await expect(har).toBeAValidHAR();

  expect(har.log.entries[0].request.url).toBe(expected);
});

const assertFormStyle = vi.defineHelper(async (operation, formData: DataForHAR, expected: Request['queryString']) => {
  const oas = createOas('/query', operation);
  const har = oasToHar(oas, oas.operation('/query', 'get'), formData);

  await expect(har).toBeAValidHAR();

  expect(har.log.entries[0].request.queryString).toStrictEqual(expected);
});

const assertSpaceDelimitedStyle = vi.defineHelper(
  async (operation, formData: DataForHAR, expected: Request['queryString']) => {
    const oas = createOas('/query', operation);
    const har = oasToHar(oas, oas.operation('/query', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.queryString).toStrictEqual(expected);
  },
);

const assertPipeDelimitedStyle = vi.defineHelper(
  async (operation, formData: DataForHAR, expected: Request['queryString']) => {
    const oas = createOas('/query', operation);
    const har = oasToHar(oas, oas.operation('/query', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.queryString).toStrictEqual(expected);
  },
);

const assertDeepObjectStyle = vi.defineHelper(
  async (operation, formData: DataForHAR, expected: Request['queryString']) => {
    const oas = createOas('/query', operation);
    const har = oasToHar(oas, oas.operation('/query', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.queryString).toStrictEqual(expected);
  },
);

const assertContentBasedStyle = vi.defineHelper(
  async (operation, formData: DataForHAR, expected: Request['queryString']) => {
    const oas = createOas('/query', operation);
    const har = oasToHar(oas, oas.operation('/query', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.queryString).toStrictEqual(expected);
  },
);

const assertCookies = vi.defineHelper(async (operation, formData: DataForHAR, expected: Request['cookies']) => {
  const oas = createOas('/cookies', operation);
  const har = oasToHar(oas, oas.operation('/cookies', 'get'), formData);

  await expect(har).toBeAValidHAR();

  expect(har.log.entries[0].request.cookies).toStrictEqual(expected);
});

const assertHeaders = vi.defineHelper(async (operation, formData: DataForHAR, expected: Request['headers']) => {
  const oas = createOas('/header', operation);
  const har = oasToHar(oas, oas.operation('/header', 'get'), formData);

  await expect(har).toBeAValidHAR();

  expect(har.log.entries[0].request.headers).toStrictEqual(expected);
});

const assertContentBasedHeaders = vi.defineHelper(
  async (operation, formData: DataForHAR, expected: Request['headers']) => {
    const oas = createOas('/header', operation);
    const har = oasToHar(oas, oas.operation('/header', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.headers).toStrictEqual(expected);
  },
);

const assertSchemaBasedHeaders = vi.defineHelper(
  async (operation, formData: DataForHAR, expected: Request['headers']) => {
    const oas = createOas('/header', operation);
    const har = oasToHar(oas, oas.operation('/header', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.headers).toStrictEqual(expected);
  },
);

describe('style formatting', () => {
  it('should not crash on uri decoding errors', async () => {
    const oas = createOas('/query', {
      parameters: [
        {
          name: 'width',
          in: 'query',
        },
      ],
    });

    // `decodeURIComponent('20%')` will throw an exception that we don't want to crash the library.
    let formData = { query: { width: '20%' } };
    let har = oasToHar(oas, oas.operation('/query', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.queryString).toStrictEqual([{ name: 'width', value: '20%25' }]);

    // However if `20%` has been encoded we should still be able to determine that because it'll decode properly.
    formData = { query: { width: encodeURIComponent('20%') } };
    har = oasToHar(oas, oas.operation('/query', 'get'), formData);

    await expect(har).toBeAValidHAR();

    expect(har.log.entries[0].request.queryString).toStrictEqual([{ name: 'width', value: '20%25' }]);
  });

  it('should not crash for `explode: true` and `default: null` combinations', () => {
    const oas = createOas('/query', {
      parameters: [
        {
          in: 'query',
          name: 'pet_id',
          required: false,
          explode: true,
          schema: {
            type: 'string',
            default: null,
          },
        },
      ],
    });

    expect(() => {
      oasToHar(oas, oas.operation('/query', 'get'), { query: { pet_id: null } });
    }).not.toThrow(TypeError);
  });

  describe('path parameters', () => {
    it('default style (style=simple & explode=false)', () => {
      const param = {
        parameters: [
          {
            name: 'color',
            in: 'path',
          },
        ],
      };
      const oas = createOas('/{color}', param);
      const har = oasToHar(oas, oas.operation('/{color}', 'get'), { path: { color: 'red' } });

      expect(har.log.entries[0].request.url).toBe('https://example.com/red');
    });

    describe('matrix path', () => {
      const paramNoExplode = {
        parameters: [
          {
            name: 'color',
            in: 'path',
            style: 'matrix',
            explode: false,
          },
        ],
      };

      const paramExplode = {
        parameters: [
          {
            name: 'color',
            in: 'path',
            style: 'matrix',
            explode: true,
          },
        ],
      };

      it('should support matrix path styles non exploded empty input', async () => {
        await assertMatrixPath(
          paramNoExplode,
          { path: { color: emptyInput } },
          `https://example.com/style-path/${semicolon}color`,
        );
      });

      it('should support matrix path styles styles for exploded empty input', async () => {
        await assertMatrixPath(
          paramExplode,
          { path: { color: emptyInput } },
          `https://example.com/style-path/${semicolon}color`,
        );
      });

      it('should support matrix path styles non exploded undefined input', async () => {
        await assertMatrixPath(
          paramNoExplode,
          { path: { color: undefinedInput } },
          `https://example.com/style-path/${semicolon}color`,
        );
      });

      it('should support matrix path styles styles for exploded undefined input', async () => {
        await assertMatrixPath(
          paramExplode,
          { path: { color: undefinedInput } },
          `https://example.com/style-path/${semicolon}color`,
        );
      });

      it('should support matrix path styles non exploded undefined array input', async () => {
        await assertMatrixPath(
          paramNoExplode,
          { path: { color: undefinedArrayInput } },
          `https://example.com/style-path/${semicolon}color`,
        );
      });

      it('should support matrix path styles styles for exploded undefined array input', async () => {
        await assertMatrixPath(
          paramExplode,
          { path: { color: undefinedArrayInput } },
          `https://example.com/style-path/${semicolon}color`,
        );
      });

      it('should support matrix path styles non exploded undefined object input', async () => {
        await assertMatrixPath(
          paramNoExplode,
          { path: { color: undefinedObjectInput } },
          `https://example.com/style-path/${semicolon}color${equals}R${comma}`,
        );
      });

      it('should support matrix path styles styles for exploded undefined object input', async () => {
        await assertMatrixPath(
          paramExplode,
          { path: { color: undefinedObjectInput } },
          `https://example.com/style-path/${semicolon}R${equals}`,
        );
      });

      it('should support matrix path styles styles for non exploded string input', async () => {
        await assertMatrixPath(
          paramNoExplode,
          { path: { color: stringInput } },
          `https://example.com/style-path/${semicolon}color${equals}blue`,
        );
      });

      it('should support matrix path styles styles for exploded string input', async () => {
        await assertMatrixPath(
          paramExplode,
          { path: { color: stringInput } },
          `https://example.com/style-path/${semicolon}color${equals}blue`,
        );
      });

      it('should support matrix path styles styles for non exploded array input', async () => {
        await assertMatrixPath(
          paramNoExplode,
          { path: { color: arrayInput } },
          `https://example.com/style-path/${semicolon}color${equals}blue${comma}black${comma}brown`,
        );
      });

      it('should support matrix path styles styles for exploded array input', async () => {
        await assertMatrixPath(
          paramExplode,
          { path: { color: arrayInput } },
          `https://example.com/style-path/${semicolon}color${equals}blue${semicolon}color${equals}black${semicolon}color${equals}brown`,
        );
      });

      it('should support matrix path styles styles for non exploded object input', async () => {
        await assertMatrixPath(
          paramNoExplode,
          { path: { color: objectInput } },
          `https://example.com/style-path/${semicolon}color${equals}R${comma}100${comma}G${comma}200${comma}B${comma}150`,
        );
      });

      it('should support matrix path styles styles for exploded object input', async () => {
        await assertMatrixPath(
          paramExplode,
          { path: { color: objectInput } },
          `https://example.com/style-path/${semicolon}R${equals}100${semicolon}G${equals}200${semicolon}B${equals}150`,
        );
      });
    });

    describe('label path', () => {
      const paramNoExplode = {
        parameters: [
          {
            name: 'color',
            in: 'path',
            style: 'label',
            explode: false,
          },
        ],
      };

      const paramExplode = {
        parameters: [
          {
            name: 'color',
            in: 'path',
            style: 'label',
            explode: true,
          },
        ],
      };

      it('should support label path styles non exploded empty input', async () => {
        await assertLabelPath(paramNoExplode, { path: { color: emptyInput } }, 'https://example.com/style-path/.');
      });

      it('should support label path styles styles for exploded empty input', async () => {
        await assertLabelPath(paramExplode, { path: { color: emptyInput } }, 'https://example.com/style-path/.');
      });

      it('should support label path styles styles for non exploded string input', async () => {
        await assertLabelPath(paramNoExplode, { path: { color: stringInput } }, 'https://example.com/style-path/.blue');
      });

      it('should support label path styles styles for exploded string input', async () => {
        await assertLabelPath(paramExplode, { path: { color: stringInput } }, 'https://example.com/style-path/.blue');
      });

      it('should support label path styles styles for non exploded array input', async () => {
        await assertLabelPath(
          paramNoExplode,
          { path: { color: arrayInput } },
          'https://example.com/style-path/.blue.black.brown',
        );
      });

      it('should support label path styles styles for exploded array input', async () => {
        await assertLabelPath(
          paramExplode,
          { path: { color: arrayInput } },
          'https://example.com/style-path/.blue.black.brown',
        );
      });

      it('should support label path styles styles for non exploded object input', async () => {
        await assertLabelPath(
          paramNoExplode,
          { path: { color: objectInput } },
          'https://example.com/style-path/.R.100.G.200.B.150',
        );
      });

      it('should support label path styles styles for exploded object input', async () => {
        await assertLabelPath(
          paramExplode,
          { path: { color: objectInput } },
          `https://example.com/style-path/.R${equals}100.G${equals}200.B${equals}150`,
        );
      });
    });

    describe('simple path', () => {
      const paramNoExplode = {
        parameters: [
          {
            name: 'color',
            in: 'path',
            style: 'simple',
            explode: false,
          },
        ],
      };

      const paramExplode = {
        parameters: [
          {
            name: 'color',
            in: 'path',
            style: 'simple',
            explode: true,
          },
        ],
      };

      it('should NOT support simple path styles non exploded empty input', async () => {
        await assertSimplePath(paramNoExplode, { path: { color: emptyInput } }, 'https://example.com/style-path/');
      });

      it('should NOT support simple path styles styles for exploded empty input', async () => {
        await assertSimplePath(paramExplode, { path: { color: emptyInput } }, 'https://example.com/style-path/');
      });

      it('should support simple path styles styles for non exploded string input', async () => {
        await assertSimplePath(paramNoExplode, { path: { color: stringInput } }, 'https://example.com/style-path/blue');
      });

      it('should support simple path styles styles for exploded string input', async () => {
        await assertSimplePath(paramExplode, { path: { color: stringInput } }, 'https://example.com/style-path/blue');
      });

      it('should support simple path styles styles for non exploded array input', async () => {
        await assertSimplePath(
          paramNoExplode,
          { path: { color: arrayInput } },
          `https://example.com/style-path/blue${comma}black${comma}brown`,
        );
      });

      it('should support simple path styles styles for exploded array input', async () => {
        await assertSimplePath(
          paramExplode,
          { path: { color: arrayInput } },
          `https://example.com/style-path/blue${comma}black${comma}brown`,
        );
      });

      it('should support a `null` value for simple path styles', async () => {
        await assertSimplePath(paramNoExplode, { path: { color: null } }, 'https://example.com/style-path/null');
      });

      it('should not drop falsy array items for simple path styles', async () => {
        await assertSimplePath(
          paramNoExplode,
          { path: { color: [0, 1, false, 2] } },
          `https://example.com/style-path/0${comma}1${comma}false${comma}2`,
        );
      });

      it('should support simple path styles styles for non exploded object input', async () => {
        await assertSimplePath(
          paramNoExplode,
          { path: { color: objectInput } },
          `https://example.com/style-path/R${comma}100${comma}G${comma}200${comma}B${comma}150`,
        );
      });

      it('should support simple path styles styles for exploded object input', async () => {
        await assertSimplePath(
          paramExplode,
          { path: { color: objectInput } },
          `https://example.com/style-path/R${equals}100${comma}G${equals}200${comma}B${equals}150`,
        );
      });
    });

    describe('without an explicit `style`', () => {
      const paramNoStyle = { parameters: [{ name: 'color', in: 'path', required: true }] };
      const paramNoStyleExplode = { parameters: [{ name: 'color', in: 'path', required: true, explode: true }] };

      it.each([
        ['arrays', paramNoStyle, arrayInput, 'blue,black,brown'],
        ['array items with special characters', paramNoStyle, ['a b', 'c,d', 'e/f'], 'a%20b,c%2Cd,e%2Ff'],
        ['non exploded objects', paramNoStyle, objectInput, 'R,100,G,200,B,150'],
        ['exploded objects', paramNoStyleExplode, objectInput, 'R=100,G=200,B=150'],
      ])('should default to simple style for %s', async (_, operation, color, expected) => {
        await assertSimplePath(operation, { path: { color } }, `https://example.com/style-path/${expected}`);
      });

      it('should encode primitive values', async () => {
        await assertSimplePath(paramNoStyle, { path: { color: 'a b/c' } }, 'https://example.com/style-path/a%20b%2Fc');
        await assertSimplePath(paramNoStyle, { path: { color: 0 } }, 'https://example.com/style-path/0');
      });

      it('should use the default of a required array parameter', async () => {
        await assertSimplePath(
          {
            parameters: [{ name: 'color', in: 'path', required: true, schema: { type: 'array', default: ['a', 'b'] } }],
          },
          {},
          'https://example.com/style-path/a,b',
        );
      });

      it('should serialize objects of parameters with JSON `content` as JSON', async () => {
        await assertSimplePath(
          { parameters: [{ name: 'color', in: 'path', required: true, content: { 'application/json': {} } }] },
          { path: { color: { R: 100 } } },
          'https://example.com/style-path/%7B%22R%22%3A100%7D',
        );
      });

      it.each([
        ['parameters with JSON `content`', { content: { 'application/json': {} } }, '%7B%22R%22%3A100%7D'],
        ['parameters without a style', {}, 'R,100,G,'],
      ])('should not change the values that were passed in for %s', async (_, parameter, expected) => {
        const color = { R: 100, G: undefined };

        await assertSimplePath(
          { parameters: [{ name: 'color', in: 'path', required: true, ...parameter }] },
          { path: { color } },
          `https://example.com/style-path/${expected}`,
        );

        expect(color).toStrictEqual({ R: 100, G: undefined });
      });
    });
  });

  describe('query parameters', () => {
    it('default style (style=form & explode=true)', () => {
      const param = {
        parameters: [
          {
            name: 'color',
            in: 'query',
          },
        ],
      };
      const oas = createOas('/', param);
      const har = oasToHar(oas, oas.operation('/', 'get'), { query: { color: 'red' } });

      expect(har.log.entries[0].request.queryString).toStrictEqual([{ name: 'color', value: 'red' }]);
    });

    describe('form style', () => {
      const paramNoExplode = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'form',
            explode: false,
          },
        ],
      };

      const paramReserved = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'form',
            allowReserved: true,
          },
        ],
      };

      const paramExplode = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'form',
            explode: true,
          },
        ],
      };

      it('should support form delimited query styles for non exploded empty input', async () => {
        await assertFormStyle(paramNoExplode, { query: { color: emptyInput } }, [{ name: 'color', value: '' }]);
      });

      it('should support form delimited query styles for exploded empty input', async () => {
        await assertFormStyle(paramExplode, { query: { color: emptyInput } }, [{ name: 'color', value: '' }]);
      });

      it('should support form delimited query styles for non exploded string input', async () => {
        await assertFormStyle(paramNoExplode, { query: { color: stringInput } }, [{ name: 'color', value: 'blue' }]);
      });

      it('should support form delimited query styles for non exploded string input and NOT encode already encoded values', async () => {
        await assertFormStyle(paramNoExplode, { query: { color: stringInputEncoded } }, [
          { name: 'color', value: 'something%26nothing%3Dtrue' },
        ]);
      });

      it('should support form delimited query styles for exploded string input', async () => {
        await assertFormStyle(paramExplode, { query: { color: stringInput } }, [{ name: 'color', value: 'blue' }]);
      });

      it('should support form delimited query styles for exploded string input and NOT encode already encoded values', async () => {
        await assertFormStyle(paramExplode, { query: { color: stringInputEncoded } }, [
          { name: 'color', value: 'something%26nothing%3Dtrue' },
        ]);
      });

      it('should support form delimited query styles for non exploded array input', async () => {
        await assertFormStyle(paramNoExplode, { query: { color: arrayInput } }, [
          { name: 'color', value: 'blue,black,brown' },
        ]);
      });

      it('should support form delimited query styles for non exploded array input and NOT encode already encoded values', async () => {
        await assertFormStyle(paramNoExplode, { query: { color: arrayInputEncoded } }, [
          { name: 'color', value: 'something%26nothing%3Dtrue,hash%23data' },
        ]);
      });

      it('should support form delimited query styles for exploded array input', async () => {
        await assertFormStyle(paramExplode, { query: { color: arrayInput } }, [
          { name: 'color', value: 'blue' },
          { name: 'color', value: 'black' },
          { name: 'color', value: 'brown' },
        ]);
      });

      it('should support form delimited query styles for exploded array inpu and NOT encode already encoded values', async () => {
        await assertFormStyle(paramExplode, { query: { color: arrayInputEncoded } }, [
          { name: 'color', value: 'something%26nothing%3Dtrue' },
          { name: 'color', value: 'hash%23data' },
        ]);
      });

      it('should support form delimited query styles for non exploded object input', async () => {
        await assertFormStyle(paramNoExplode, { query: { color: objectInput } }, [
          { name: 'color', value: 'R,100,G,200,B,150' },
        ]);
      });

      it('should support form delimited query styles for non exploded object input and NOT encode already encoded values', async () => {
        await assertFormStyle(paramNoExplode, { query: { color: objectInputEncoded } }, [
          { name: 'color', value: 'pound,something%26nothing%3Dtrue,hash,hash%23data' },
        ]);
      });

      it('should support form delimited query styles for exploded object input', async () => {
        await assertFormStyle(paramExplode, { query: { color: objectInput } }, [
          { name: 'R', value: '100' },
          { name: 'G', value: '200' },
          { name: 'B', value: '150' },
        ]);
      });

      it('should support form delimited query styles for exploded object input and NOT encode already encoded values', async () => {
        await assertFormStyle(paramExplode, { query: { color: objectInputEncoded } }, [
          { name: 'pound', value: 'something%26nothing%3Dtrue' },
          { name: 'hash', value: 'hash%23data' },
        ]);
      });

      it('should support allowReserved for query parameters and not replace reserved characters', async () => {
        await assertFormStyle(paramReserved, { query: { color: objectInputEncoded } }, [
          { name: 'pound', value: 'something&nothing=true' },
          { name: 'hash', value: 'hash#data' },
        ]);
      });
    });

    describe('spaceDelimited style', () => {
      const paramNoExplode = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'spaceDelimited',
            explode: false,
          },
        ],
      };

      const paramExplode = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'spaceDelimited',
            explode: true,
          },
        ],
      };

      it('should NOT support space delimited query styles for non exploded empty input', async () => {
        await assertSpaceDelimitedStyle(paramNoExplode, { query: { color: emptyInput } }, []);
      });

      it('should NOT support space delimited query styles for exploded empty input', async () => {
        await assertSpaceDelimitedStyle(paramExplode, { query: { color: emptyInput } }, []);
      });

      it('should NOT support space delimited query styles for non exploded string input', async () => {
        await assertSpaceDelimitedStyle(paramNoExplode, { query: { color: stringInput } }, []);
      });

      it('should NOT support space delimited query styles for exploded string input', async () => {
        await assertSpaceDelimitedStyle(paramExplode, { query: { color: stringInput } }, []);
      });

      it('should support space delimited query styles for non exploded array input', async () => {
        await assertSpaceDelimitedStyle(paramNoExplode, { query: { color: arrayInput } }, [
          { name: 'color', value: 'blue black brown' },
        ]);
      });

      it('should support space delimited query styles for non exploded array input and NOT encode already encoded values', async () => {
        await assertSpaceDelimitedStyle(paramNoExplode, { query: { color: arrayInputEncoded } }, [
          { name: 'color', value: 'something%26nothing%3Dtrue hash%23data' },
        ]);
      });

      it('should NOT support space delimited query styles for exploded array input', async () => {
        await assertSpaceDelimitedStyle(paramExplode, { query: { color: arrayInput } }, []);
      });

      it('should support space delimited query styles for non exploded object input', async () => {
        await assertSpaceDelimitedStyle(paramNoExplode, { query: { color: objectInput } }, [
          { name: 'color', value: 'R 100 G 200 B 150' },
        ]);
      });

      it('should NOT support space delimited query styles for exploded object input', async () => {
        await assertSpaceDelimitedStyle(paramExplode, { query: { color: objectInput } }, []);
      });
    });

    describe('pipeDelimited style', () => {
      const paramNoExplode = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'pipeDelimited',
            explode: false,
          },
        ],
      };

      const paramExplode = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'pipeDelimited',
            explode: true,
          },
        ],
      };

      it('should NOT support pipe delimited query styles for non exploded empty input', async () => {
        await assertPipeDelimitedStyle(paramNoExplode, { query: { color: emptyInput } }, []);
      });

      it('should NOT support pipe delimited query styles for exploded empty input', async () => {
        await assertPipeDelimitedStyle(paramExplode, { query: { color: emptyInput } }, []);
      });

      it('should NOT support pipe delimited query styles for non exploded string input', async () => {
        await assertPipeDelimitedStyle(paramNoExplode, { query: { color: stringInput } }, []);
      });

      it('should NOT support pipe delimited query styles for exploded string input', async () => {
        await assertPipeDelimitedStyle(paramExplode, { query: { color: stringInput } }, []);
      });

      it('should support pipe delimited query styles for non exploded array input', async () => {
        await assertPipeDelimitedStyle(paramNoExplode, { query: { color: arrayInput } }, [
          { name: 'color', value: 'blue|black|brown' },
        ]);
      });

      it('should support pipe delimited query styles for non exploded array input and NOT encode already encoded values', async () => {
        await assertPipeDelimitedStyle(paramNoExplode, { query: { color: arrayInputEncoded } }, [
          { name: 'color', value: 'something%26nothing%3Dtrue|hash%23data' },
        ]);
      });

      it('should NOT support pipe delimited query styles for exploded array input', async () => {
        await assertPipeDelimitedStyle(paramExplode, { query: { color: arrayInput } }, []);
      });

      it('should support pipe delimited query styles for non exploded object input', async () => {
        await assertPipeDelimitedStyle(paramNoExplode, { query: { color: objectInput } }, [
          { name: 'color', value: 'R|100|G|200|B|150' },
        ]);
      });

      it('should NOT support pipe delimited query styles for exploded object input', async () => {
        await assertPipeDelimitedStyle(paramExplode, { query: { color: objectInput } }, []);
      });
    });

    describe('deepObject style', () => {
      const paramNoExplode = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'deepObject',
            explode: false,
          },
        ],
      };

      const paramExplode = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'deepObject',
            explode: true,
          },
        ],
      };

      const paramImplicitExplode = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'deepObject',
          },
        ],
      };

      const arrayParamExplode = {
        parameters: [
          {
            name: 'line_items',
            in: 'query',
            style: 'deepObject',
            explode: true,
            description: 'Line items of things',
            required: true,
            schema: {
              items: {
                properties: {
                  a_string: { type: 'string' },
                  quantity: { type: 'integer', format: 'int32' },
                },
                required: ['quantity'],
                type: 'object',
              },
              type: 'array',
            },
          },
        ],
      };

      it('should NOT support deepObject delimited query styles for non exploded empty input', async () => {
        await assertDeepObjectStyle(paramNoExplode, { query: { color: emptyInput } }, []);
      });

      it('should NOT support deepObject delimited query styles for exploded empty input', async () => {
        await assertDeepObjectStyle(paramExplode, { query: { color: emptyInput } }, []);
      });

      it('should NOT support deepObject delimited query styles for non exploded string input', async () => {
        await assertDeepObjectStyle(paramNoExplode, { query: { color: stringInput } }, []);
      });

      it('should NOT support deepObject delimited query styles for exploded string input', async () => {
        await assertDeepObjectStyle(paramExplode, { query: { color: stringInput } }, []);
      });

      it('should NOT support deepObject delimited query styles for non exploded array input', async () => {
        await assertDeepObjectStyle(paramNoExplode, { query: { color: arrayInput } }, []);
      });

      // This breaks from the spec, but we have had requests to support arrays as if they are numerically keyed objects, and this is the easiest way
      it('should support deepObject delimited query styles for exploded array input', async () => {
        await assertDeepObjectStyle(paramExplode, { query: { color: arrayInput } }, [
          {
            name: 'color',
            value: 'blue',
          },
          {
            name: 'color',
            value: 'black',
          },
          {
            name: 'color',
            value: 'brown',
          },
        ]);
      });

      it('should NOT support deepObject delimited query styles for non exploded object input', async () => {
        await assertDeepObjectStyle(paramNoExplode, { query: { color: objectInput } }, []);
      });

      it('should support deepObject delimited query styles for exploded object input', async () => {
        await assertDeepObjectStyle(paramExplode, { query: { color: objectInput } }, [
          { name: 'color[R]', value: '100' },
          { name: 'color[G]', value: '200' },
          { name: 'color[B]', value: '150' },
        ]);
      });

      it('should support deepObject delimited query styles for implicit exploded object input', async () => {
        await assertDeepObjectStyle(paramImplicitExplode, { query: { color: objectInput } }, [
          { name: 'color[R]', value: '100' },
          { name: 'color[G]', value: '200' },
          { name: 'color[B]', value: '150' },
        ]);
      });

      it('should NOT support deepObject delimited query styles for non exploded nested object input', async () => {
        await assertDeepObjectStyle(paramNoExplode, { query: { color: objectNestedObject } }, []);
      });

      it('should support deepObject delimited query styles for exploded nested object input', async () => {
        await assertDeepObjectStyle(paramExplode, { query: { color: objectNestedObject } }, [
          { name: 'color[id]', value: 'someID' },
          { name: 'color[child][name]', value: 'childName' },
          { name: 'color[child][age]', value: 'null' },
          { name: 'color[child][metadata][name]', value: 'meta' },
        ]);
      });

      it('should support deepObject delimited query styles for exploded nested object (of a ridiculious shape) input', async () => {
        await assertDeepObjectStyle(paramExplode, { query: { color: objectNestedObjectOfARidiculiousShape } }, [
          { name: 'color[id]', value: 'someID' },
          { name: 'color[petLicense]', value: 'null' },
          { name: 'color[dog][name]', value: 'buster' },
          { name: 'color[dog][age]', value: '18' },
          { name: 'color[dog][treats][0]', value: 'peanut%20butter' },
          { name: 'color[dog][treats][1]', value: 'apple' },
          { name: 'color[pets][0][name]', value: 'buster' },
          { name: 'color[pets][0][age]', value: 'null' },
          { name: 'color[pets][0][metadata][isOld]', value: 'true' },
        ]);
      });

      it('should support deepObject delimited query styles for exploded object input and NOT encode already encoded values', async () => {
        await assertDeepObjectStyle(paramExplode, { query: { color: objectInputEncoded } }, [
          { name: 'color[pound]', value: 'something%26nothing%3Dtrue' },
          { name: 'color[hash]', value: 'hash%23data' },
        ]);
      });

      it('should support `deepObject` with arrays of objects', async () => {
        await assertDeepObjectStyle(
          arrayParamExplode,
          {
            query: {
              line_items: [
                { a_string: 'abc', quantity: 1 },
                { a_string: 'def', quantity: 2 },
              ],
            },
          },
          [
            { name: 'line_items[0][a_string]', value: 'abc' },
            { name: 'line_items[0][quantity]', value: '1' },
            { name: 'line_items[1][a_string]', value: 'def' },
            { name: 'line_items[1][quantity]', value: '2' },
          ],
        );
      });
    });

    describe('content-based parameters', () => {
      const paramContentJson = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    R: { type: 'integer' },
                    G: { type: 'integer' },
                    B: { type: 'integer' },
                  },
                },
              },
            },
          },
        ],
      };

      const paramContentJsonWithStyle = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'form',
            explode: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    R: { type: 'integer' },
                    G: { type: 'integer' },
                    B: { type: 'integer' },
                  },
                },
              },
            },
          },
        ],
      };

      const paramContentJsonArray = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                },
              },
            },
          },
        ],
      };

      const paramContentJsonWithSpaceDelimited = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'spaceDelimited',
            explode: false,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    R: { type: 'integer' },
                    G: { type: 'integer' },
                    B: { type: 'integer' },
                  },
                },
              },
            },
          },
        ],
      };

      const paramContentJsonWithPipeDelimited = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'pipeDelimited',
            explode: false,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    R: { type: 'integer' },
                    G: { type: 'integer' },
                    B: { type: 'integer' },
                  },
                },
              },
            },
          },
        ],
      };

      const paramContentJsonWithDeepObject = {
        parameters: [
          {
            name: 'color',
            in: 'query',
            style: 'deepObject',
            explode: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    R: { type: 'integer' },
                    G: { type: 'integer' },
                    B: { type: 'integer' },
                  },
                },
              },
            },
          },
        ],
      };

      it('should JSON-encode object input and ignore style/explode settings', async () => {
        await assertContentBasedStyle(paramContentJson, { query: { color: objectInput } }, [
          { name: 'color', value: encodeURIComponent('{"R":100,"G":200,"B":150}') },
        ]);
      });

      it('should JSON-encode object input even when style and explode are set', async () => {
        await assertContentBasedStyle(paramContentJsonWithStyle, { query: { color: objectInput } }, [
          { name: 'color', value: encodeURIComponent('{"R":100,"G":200,"B":150}') },
        ]);
      });

      it('should JSON-encode array input', async () => {
        await assertContentBasedStyle(paramContentJsonArray, { query: { color: arrayInput } }, [
          { name: 'color', value: encodeURIComponent('["blue","black","brown"]') },
        ]);
      });

      it('should JSON-encode nested object input', async () => {
        await assertContentBasedStyle(paramContentJson, { query: { color: objectNestedObject } }, [
          {
            name: 'color',
            value: encodeURIComponent(
              '{"id":"someID","child":{"name":"childName","age":null,"metadata":{"name":"meta"}}}',
            ),
          },
        ]);
      });

      it('should JSON-encode complex nested object input', async () => {
        await assertContentBasedStyle(paramContentJson, { query: { color: objectNestedObjectOfARidiculiousShape } }, [
          {
            name: 'color',
            value: encodeURIComponent(
              '{"id":"someID","petLicense":null,"dog":{"name":"buster","age":18,"treats":["peanut butter","apple"]},"pets":[{"name":"buster","age":null,"metadata":{"isOld":true}}]}',
            ),
          },
        ]);
      });

      it('should JSON-encode string input', async () => {
        await assertContentBasedStyle(paramContentJsonArray, { query: { color: stringInput } }, [
          { name: 'color', value: encodeURIComponent('"blue"') },
        ]);
      });

      it('should JSON-encode empty object input', async () => {
        await assertContentBasedStyle(paramContentJson, { query: { color: {} } }, [
          { name: 'color', value: encodeURIComponent('{}') },
        ]);
      });

      it('should JSON-encode empty array input', async () => {
        await assertContentBasedStyle(paramContentJsonArray, { query: { color: [] } }, [
          { name: 'color', value: encodeURIComponent('[]') },
        ]);
      });

      it('should ignore spaceDelimited style when content is present', async () => {
        await assertContentBasedStyle(paramContentJsonWithSpaceDelimited, { query: { color: objectInput } }, [
          { name: 'color', value: encodeURIComponent('{"R":100,"G":200,"B":150}') },
        ]);
      });

      it('should ignore pipeDelimited style when content is present', async () => {
        await assertContentBasedStyle(paramContentJsonWithPipeDelimited, { query: { color: objectInput } }, [
          { name: 'color', value: encodeURIComponent('{"R":100,"G":200,"B":150}') },
        ]);
      });

      it('should ignore deepObject style when content is present', async () => {
        await assertContentBasedStyle(paramContentJsonWithDeepObject, { query: { color: objectInput } }, [
          { name: 'color', value: encodeURIComponent('{"R":100,"G":200,"B":150}') },
        ]);
      });

      it('should handle object with encoded values', async () => {
        await assertContentBasedStyle(paramContentJson, { query: { color: objectInputEncoded } }, [
          {
            name: 'color',
            value: encodeURIComponent('{"pound":"something&nothing=true","hash":"hash#data"}'),
          },
        ]);
      });

      it('should return undefined when content object is empty', async () => {
        await assertContentBasedStyle(
          {
            parameters: [
              {
                name: 'color',
                in: 'query',
                content: {},
              },
            ],
          },
          { query: { color: objectInput } },
          [],
        );
      });

      it('should handle non-application/json content type by stringifying the value', async () => {
        await assertContentBasedStyle(
          {
            parameters: [
              {
                name: 'color',
                in: 'query',
                content: {
                  'application/xml': {
                    schema: {
                      type: 'string',
                    },
                  },
                },
              },
            ],
          },
          { query: { color: objectInput } },
          [{ name: 'color', value: encodeURIComponent(String(objectInput)) }],
        );
      });

      it('should handle text/plain content type by stringifying the value', async () => {
        await assertContentBasedStyle(
          {
            parameters: [
              {
                name: 'color',
                in: 'query',
                content: {
                  'text/plain': {
                    schema: {
                      type: 'string',
                    },
                  },
                },
              },
            ],
          },
          { query: { color: stringInput } },
          [{ name: 'color', value: encodeURIComponent(stringInput) }],
        );
      });

      it('should handle non-application/json content type with array input', async () => {
        await assertContentBasedStyle(
          {
            parameters: [
              {
                name: 'color',
                in: 'query',
                content: {
                  'application/xml': {
                    schema: {
                      type: 'array',
                    },
                  },
                },
              },
            ],
          },
          { query: { color: arrayInput } },
          [{ name: 'color', value: encodeURIComponent(String(arrayInput)) }],
        );
      });
    });
  });

  describe('cookie parameters', () => {
    it('default style (style=form & explode=true)', () => {
      const param = {
        parameters: [
          {
            name: 'color',
            in: 'cookie',
          },
        ],
      };
      const oas = createOas('/', param);
      const har = oasToHar(oas, oas.operation('/', 'get'), { cookie: { color: 'red' } });

      expect(har.log.entries[0].request.cookies).toStrictEqual([{ name: 'color', value: 'red' }]);
    });

    const paramNoExplode = {
      parameters: [
        {
          name: 'color',
          in: 'cookie',
          style: 'form',
          explode: false,
        },
      ],
    };

    const paramExplode = {
      parameters: [
        {
          name: 'color',
          in: 'cookie',
          style: 'form',
          explode: true,
        },
      ],
    };

    it('should support form delimited cookie styles for non exploded empty input', async () => {
      await assertCookies(paramNoExplode, { cookie: { color: emptyInput } }, [{ name: 'color', value: '' }]);
    });

    it('should support form delimited cookie styles for exploded empty input', async () => {
      await assertCookies(paramExplode, { cookie: { color: emptyInput } }, [{ name: 'color', value: '' }]);
    });

    it('should support form delimited cookie styles for non exploded string input', async () => {
      await assertCookies(
        {
          parameters: [
            {
              name: 'color',
              in: 'cookie',
              style: 'form',
              explode: false,
            },
          ],
        },
        { cookie: { color: stringInput } },
        [{ name: 'color', value: 'blue' }],
      );
    });

    it('should support form delimited cookie styles for exploded string input', async () => {
      await assertCookies(paramExplode, { cookie: { color: stringInput } }, [{ name: 'color', value: 'blue' }]);
    });

    it('should support form delimited cookie styles for non exploded array input', async () => {
      await assertCookies(paramNoExplode, { cookie: { color: arrayInput } }, [
        { name: 'color', value: 'blue,black,brown' },
      ]);
    });

    it('should support form delimited cookie styles for exploded array input', async () => {
      await assertCookies(paramExplode, { cookie: { color: arrayInput } }, [
        { name: 'color', value: 'blue' },
        { name: 'color', value: 'black' },
        { name: 'color', value: 'brown' },
      ]);
    });

    it('should support form delimited cookie styles for non exploded object input', async () => {
      await assertCookies(paramNoExplode, { cookie: { color: objectInput } }, [
        { name: 'color', value: 'R,100,G,200,B,150' },
      ]);
    });

    it('should support form delimited cookie styles for exploded object input', async () => {
      await assertCookies(paramExplode, { cookie: { color: objectInput } }, [
        { name: 'R', value: '100' },
        { name: 'G', value: '200' },
        { name: 'B', value: '150' },
      ]);
    });
  });

  describe('header parameters', () => {
    it('default style (style=simple & explode=false)', () => {
      const param = {
        parameters: [
          {
            name: 'color',
            in: 'header',
          },
        ],
      };
      const oas = createOas('/', param);
      const har = oasToHar(oas, oas.operation('/', 'get'), { header: { color: 'red' } });

      expect(har.log.entries[0].request.headers).toStrictEqual([{ name: 'color', value: 'red' }]);
    });

    const paramNoExplode = {
      parameters: [
        {
          name: 'color',
          in: 'header',
          style: 'simple',
          explode: false,
        },
      ],
    };

    const paramExplode = {
      parameters: [
        {
          name: 'color',
          in: 'header',
          style: 'simple',
          explode: true,
        },
      ],
    };

    it('should NOT support simple header styles for non exploded empty input', async () => {
      await assertHeaders(paramNoExplode, { header: { color: emptyInput } }, []);
    });

    it('should NOT support simple header styles for exploded empty input', async () => {
      await assertHeaders(paramExplode, { header: { color: emptyInput } }, []);
    });

    it('should support simple header styles for non exploded string input', async () => {
      await assertHeaders(paramNoExplode, { header: { color: stringInput } }, [{ name: 'color', value: 'blue' }]);
    });

    it('should support simple header styles for exploded string input', async () => {
      await assertHeaders(paramExplode, { header: { color: stringInput } }, [{ name: 'color', value: 'blue' }]);
    });

    it('should support simple header styles for non exploded arrays', async () => {
      await assertHeaders(paramNoExplode, { header: { color: arrayInput } }, [
        { name: 'color', value: 'blue,black,brown' },
      ]);
    });

    it('should support simple header styles for exploded arrays', async () => {
      await assertHeaders(
        paramExplode,
        { header: { color: arrayInput } },
        /**
         * NOTE: The wording of explode sounds like exploding this object should lead to multiple
         * color headers, but the examples at show a single header. I believe this is because in
         * HTTP (https://tools.ietf.org/html/rfc7230#section-3.2.2), multiple identical headers are
         * represented by a comma separated list in a single header
         *
         * @see {@link https://swagger.io/docs/specification/serialization/#header}
         * */
        [{ name: 'color', value: 'blue,black,brown' }],
      );
    });

    it('should support simple header styles for non exploded objects', async () => {
      await assertHeaders(paramNoExplode, { header: { color: objectInput } }, [
        { name: 'color', value: 'R,100,G,200,B,150' },
      ]);
    });

    it('should support simple header styles for exploded objects', async () => {
      await assertHeaders(
        paramExplode,
        { header: { color: objectInput } },
        /**
         * NOTE: The wording of explode sounds like exploding this object should lead to an R, G
         * and B header, but the examples show a single header. I'm not sure why this is the case,
         * since explosion should push these values up one level. I would think that we would end
         * up with R, G and B headers. For some unclear reason we do not.
         *
         * @see {@link https://swagger.io/docs/specification/serialization/#header}
         */
        [{ name: 'color', value: 'R=100,G=200,B=150' }],
      );
    });

    describe('without an explicit `style`', () => {
      const paramNoStyle = {
        parameters: [
          {
            name: 'color',
            in: 'header',
          },
        ],
      };

      const paramNoStyleExplode = {
        parameters: [
          {
            name: 'color',
            in: 'header',
            explode: true,
          },
        ],
      };

      it('should default to simple style for arrays', async () => {
        await assertHeaders(paramNoStyle, { header: { color: arrayInput } }, [
          { name: 'color', value: 'blue,black,brown' },
        ]);
      });

      it('should default to simple style for non exploded objects', async () => {
        await assertHeaders(paramNoStyle, { header: { color: objectInput } }, [
          { name: 'color', value: 'R,100,G,200,B,150' },
        ]);
      });

      it('should default to simple style for exploded objects', async () => {
        await assertHeaders(paramNoStyleExplode, { header: { color: objectInput } }, [
          { name: 'color', value: 'R=100,G=200,B=150' },
        ]);
      });

      it('should not percent-encode array members', async () => {
        await assertHeaders(paramNoStyle, { header: { color: ['a b', 'c'] } }, [{ name: 'color', value: 'a b,c' }]);
        await assertHeaders(paramNoExplode, { header: { color: ['a b', 'c'] } }, [{ name: 'color', value: 'a b,c' }]);
      });

      it('should not encode primitive values', async () => {
        await assertHeaders(paramNoStyle, { header: { color: 'a b/c' } }, [{ name: 'color', value: 'a b/c' }]);
      });

      it('should not percent-encode object member values', async () => {
        await assertHeaders(paramNoStyle, { header: { color: { R: 'hello world' } } }, [
          { name: 'color', value: 'R,hello world' },
        ]);
      });

      it('should omit undefined object members', async () => {
        await assertHeaders(paramNoStyle, { header: { color: { a: 'x', b: undefined } } }, [
          { name: 'color', value: 'a,x' },
        ]);
      });

      it('should omit empty array items', async () => {
        await assertHeaders(paramNoStyle, { header: { color: ['a', '', 'b'] } }, [{ name: 'color', value: 'a,b' }]);
      });

      it('should omit empty objects', async () => {
        await assertHeaders(paramNoStyle, { header: { color: {} } }, []);
      });
    });

    /**
     * Eventhough `accept`, `authorization`, and `content-type` headers can be defined as path
     * parameters, they should be completely ignored when it comes to serialization.
     *
     *  > If `in` is "header" and the `name` field is "Accept", "Content-Type" or "Authorization",
     *  > the parameter definition SHALL be ignored.
     *
     * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/master/versions/3.0.3.md#fixed-fields-10
     */
    describe('content-based parameters', () => {
      const paramContentJson = {
        parameters: [
          {
            name: 'color',
            in: 'header',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    R: { type: 'integer' },
                    G: { type: 'integer' },
                    B: { type: 'integer' },
                  },
                },
              },
            },
          },
        ],
      };

      const paramContentJsonArray = {
        parameters: [
          {
            name: 'color',
            in: 'header',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: {
                    type: 'string',
                  },
                },
              },
            },
          },
        ],
      };

      const paramContentVendorJson = {
        parameters: [
          {
            name: 'color',
            in: 'header',
            content: {
              'application/vnd.api+json': {
                schema: {
                  type: 'object',
                  properties: {
                    R: { type: 'integer' },
                    G: { type: 'integer' },
                    B: { type: 'integer' },
                  },
                },
              },
            },
          },
        ],
      };

      const paramContentNonJson = {
        parameters: [
          {
            name: 'color',
            in: 'header',
            content: {
              'text/plain': {
                schema: {
                  type: 'string',
                },
              },
            },
          },
        ],
      };

      it('should JSON-encode object input', async () => {
        await assertContentBasedHeaders(paramContentJson, { header: { color: objectInput } }, [
          { name: 'color', value: '{"R":100,"G":200,"B":150}' },
        ]);
      });

      it('should JSON-encode array input', async () => {
        await assertContentBasedHeaders(paramContentJsonArray, { header: { color: arrayInput } }, [
          { name: 'color', value: '["blue","black","brown"]' },
        ]);
      });

      it('should JSON-encode empty object input', async () => {
        await assertContentBasedHeaders(paramContentJson, { header: { color: {} } }, [{ name: 'color', value: '{}' }]);
      });

      it('should JSON-encode empty array input', async () => {
        await assertContentBasedHeaders(paramContentJsonArray, { header: { color: [] } }, [
          { name: 'color', value: '[]' },
        ]);
      });

      it('should not URL-encode header values', async () => {
        await assertContentBasedHeaders(paramContentJson, { header: { color: objectInput } }, [
          { name: 'color', value: '{"R":100,"G":200,"B":150}' },
        ]);
      });

      it('should JSON-encode vendor +json content types', async () => {
        await assertContentBasedHeaders(paramContentVendorJson, { header: { color: objectInput } }, [
          { name: 'color', value: '{"R":100,"G":200,"B":150}' },
        ]);
      });

      it('should use String() for non-JSON content types', async () => {
        await assertContentBasedHeaders(paramContentNonJson, { header: { color: 'hello' } }, [
          { name: 'color', value: 'hello' },
        ]);
      });
    });

    describe('schema-based parameters (without content property)', () => {
      it('should not URL-encode schema-based string header values', async () => {
        await assertSchemaBasedHeaders(
          {
            parameters: [
              {
                name: 'x-custom',
                in: 'header',
                schema: {
                  type: 'string',
                },
              },
            ],
          },
          { header: { 'x-custom': 'value with spaces & special=chars' } },
          [{ name: 'x-custom', value: 'value with spaces & special=chars' }],
        );
      });

      it('should not URL-encode date-time format header values', async () => {
        await assertSchemaBasedHeaders(
          {
            parameters: [
              {
                name: 'If-Modified-Since',
                in: 'header',
                schema: {
                  type: 'string',
                  format: 'date-time',
                },
              },
            ],
          },
          { header: { 'If-Modified-Since': 'Wed, 21 Oct 2015 07:28:00 GMT' } },
          [{ name: 'If-Modified-Since', value: 'Wed, 21 Oct 2015 07:28:00 GMT' }],
        );
      });

      it('should preserve commas and colons in header values unencoded', async () => {
        await assertSchemaBasedHeaders(
          {
            parameters: [
              {
                name: 'x-timestamp',
                in: 'header',
                schema: {
                  type: 'string',
                },
              },
            ],
          },
          { header: { 'x-timestamp': 'Mon, 01 Jan 2024 12:00:00 GMT' } },
          [{ name: 'x-timestamp', value: 'Mon, 01 Jan 2024 12:00:00 GMT' }],
        );
      });
    });

    describe('should ignore styling definitions on OAS-level handled headers', () => {
      it.each([
        ['accept', 'application/json'],
        ['content-type', 'application/json'],
        ['authorization', 'scheme d9b23eb/0df'],
      ])('%s', async (headerName, value) => {
        const oas = createOas('/header', {
          parameters: [
            {
              name: headerName,
              in: 'header',
              style: 'simple',
              explode: false,
            },
          ],
        });

        const formData = { header: { [headerName]: value } };

        const har = oasToHar(oas, oas.operation('/header', 'get'), formData);

        await expect(har).toBeAValidHAR();

        expect(har.log.entries[0].request.headers).toStrictEqual([{ name: headerName, value }]);
      });
    });
  });
});
