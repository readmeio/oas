import { describe, expect, it } from 'vitest';

import { validate } from '../../../src/index.js';

describe('no-slash-paths', () => {
  it('should accept extensions under paths without validating their contents as operations', async () => {
    const result = await validate({
      openapi: '3.2.0',
      info: { title: 'Orders', version: '1' },
      paths: {
        '/orders': {},
        'x-defaults': { additionalOperations: { GET: {} } },
      },
    });

    expect(result.valid).toBe(true);
  });

  it('should provide clear error message for paths missing leading slashes', async () => {
    await expect(validate(require.resolve('./invalid-no-slash-paths.json'))).resolves.toMatchSnapshot();
  });
});
