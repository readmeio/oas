import type { OpenAPIDocument } from '../../src/types.js';

import petstore from '@readme/oas-examples/3.0/json/petstore.json' with { type: 'json' };
import trainTravel from '@readme/oas-examples/3.1/json/train-travel.json' with { type: 'json' };
import { describe, test } from 'vitest';

import { OpenAPIReducer } from '../../src/reducer/index.js';
import docusign from '../__datasets__/docusign.json' with { type: 'json' };

describe('OpenAPIReducer', () => {
  test('petstore', async ({ bench }) => {
    await bench('petstore', async () => {
      OpenAPIReducer.init(structuredClone(petstore) as OpenAPIDocument)
        .byOperation('/store/order/{orderId}', 'Get')
        .reduce();
    }).run({ iterations: 5 });
  });

  test('docusign (operation without circular refs)', async ({ bench }) => {
    await bench('docusign (operation without circular refs)', async () => {
      OpenAPIReducer.init(docusign as OpenAPIDocument)
        .byOperation('/v2.1/accounts/{accountId}/envelopes/{envelopeId}/views/edit', 'post')
        .reduce();
    }).run({ iterations: 5 });
  });

  test('docusign (operation with circular refs)', async ({ bench }) => {
    await bench('docusign (operation with circular refs)', async () => {
      OpenAPIReducer.init(docusign as OpenAPIDocument)
        .byOperation('/v2.1/accounts/{accountId}/envelopes/{envelopeId}', 'get')
        .reduce();
    }).run({ iterations: 5 });
  });

  test('train-travel (webhook operation)', async ({ bench }) => {
    await bench('train-travel (webhook operation)', async () => {
      OpenAPIReducer.init(structuredClone(trainTravel) as unknown as OpenAPIDocument)
        .byWebhook('newBooking')
        .reduce();
    }).run({ iterations: 5 });
  });
});
