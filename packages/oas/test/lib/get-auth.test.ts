import { describe, expect, it } from 'vitest';

import Oas from '../../src/index.js';
import { getAuth, getByScheme } from '../../src/lib/get-auth.js';
import invalidComponentSchemaNames from '../__datasets__/invalid-component-schema-names.json' with { type: 'json' };
import multipleSecurities from '../__datasets__/multiple-securities.json' with { type: 'json' };

// We need to forcetype this definition to an OpenAPIDocument because it's got weird use cases in it
// and isn't actually a valid to the spec.
const oas = Oas.init(multipleSecurities);

describe('#getAuth()', () => {
  it('should not throw on an empty or null API definitions', () => {
    // @ts-expect-error -- mistyping test case
    expect(Oas.init().getAuth({ oauthScheme: 'oauth' })).toStrictEqual({});
    // @ts-expect-error -- mistyping test case
    expect(Oas.init(null).getAuth({ oauthScheme: 'oauth' })).toStrictEqual({});
    // @ts-expect-error -- mistyping test case
    expect(getAuth(Oas.init().api, { oauthScheme: 'oauth' })).toStrictEqual({});
    // @ts-expect-error -- mistyping test case
    expect(getAuth(Oas.init(null).api, { oauthScheme: 'oauth' })).toStrictEqual({});
  });

  it('should fetch all auths from the OAS files', () => {
    expect(oas.getAuth({ oauthScheme: 'oauth', apiKeyScheme: 'apikey' })).toStrictEqual({
      apiKeyScheme: 'apikey',
      apiKeySignature: null,
      basicAuth: {
        pass: null,
        user: null,
      },
      httpBearer: null,
      oauthDiff: null,
      oauthScheme: 'oauth',
      unknownAuthType: null,
    });
  });

  it('should fetch auths from selected app', () => {
    const user = {
      keys: [
        { oauthScheme: '111', name: 'app-1' },
        { oauthScheme: '222', name: 'app-2' },
      ],
    };

    expect(oas.getAuth(user, 'app-2').oauthScheme).toBe('222');
  });

  it('should not error if oas.components is not set', () => {
    const user = { oauthScheme: 'oauth', apiKeyScheme: 'apikey' };

    expect(() => {
      Oas.init({}).getAuth(user);
    }).not.toThrow();

    expect(() => {
      Oas.init({ components: {} }).getAuth(user);
    }).not.toThrow();

    expect(() => {
      Oas.init({ components: { schemas: {} } }).getAuth(user);
    }).not.toThrow();
  });

  it('should be able to handle a schema with specification-invalid component names without erroring', () => {
    const quirkyAPI = Oas.init(structuredClone(invalidComponentSchemaNames));

    expect(quirkyAPI.getAuth({ 'petstore auth': 'oauth' })).toStrictEqual({
      'petstore auth': 'oauth',
    });
  });
});

describe('#getByScheme', () => {
  const topLevelUser = { apiKey: '123456', user: 'user', pass: 'pass' };
  const keysUser = {
    keys: [
      { apiKey: '123456', name: 'app-1' },
      { apiKey: '7890', name: 'app-2' },
    ],
  };

  const topLevelSchemeUser = { schemeName: 'scheme-key' };
  const keysSchemeUser = {
    keys: [
      { schemeName: 'scheme-key-1', name: 'app-1' },
      { schemeName: 'scheme-key-2', name: 'app-2' },
      { schemeName: { user: 'user', pass: 'pass' }, name: 'app-3' },
    ],
  };

  it('should return apiKey property for oauth', () => {
    expect(getByScheme(topLevelUser, { type: 'oauth2', flows: {}, _key: 'authscheme' })).toBe('123456');
  });

  it('should return default property for oauth', () => {
    expect(getByScheme({}, { type: 'oauth2', flows: {}, _key: 'authscheme', 'x-default': 'default' })).toBe('default');
  });

  it('should not return OAuth client credential defaults as an auth token', () => {
    expect(
      getByScheme(
        {},
        {
          type: 'oauth2',
          flows: {},
          _key: 'authscheme',
          'x-default': { client_id: 'default-client-id', client_secret: 'default-client-secret' },
        },
      ),
    ).toBeNull();
  });

  it('should return apiKey property for apiKey', () => {
    expect(getByScheme(topLevelUser, { type: 'oauth2', flows: {}, _key: 'authscheme' })).toBe('123456');
  });

  it('should return a default value if scheme is sec0 and default auth provided', () => {
    expect(
      getByScheme(
        {},
        {
          type: 'apiKey',
          name: 'apiKey',
          in: 'query',
          'x-default': 'default',
          _key: 'authscheme',
        },
      ),
    ).toBe('default');
  });

  it('should return apiKey property for bearer', () => {
    expect(getByScheme(topLevelUser, { type: 'http', scheme: 'bearer', _key: 'authscheme' })).toBe('123456');
  });

  it('should return default property for bearer', () => {
    expect(getByScheme({}, { type: 'http', scheme: 'bearer', _key: 'authscheme', 'x-default': 'default' })).toBe(
      'default',
    );
  });

  it('should treat http scheme names as case-insensitive', () => {
    expect(getByScheme(topLevelUser, { type: 'http', scheme: 'Bearer', _key: 'authscheme' })).toBe('123456');
    expect(getByScheme(topLevelUser, { type: 'http', scheme: 'BASIC', _key: 'authscheme' })).toStrictEqual({
      user: 'user',
      pass: 'pass',
    });
  });

  it('should return user/pass properties for basic auth', () => {
    expect(getByScheme(topLevelUser, { type: 'http', scheme: 'basic', _key: 'authscheme' })).toStrictEqual({
      user: 'user',
      pass: 'pass',
    });
  });

  it('should return default user/pass properties for basic auth', () => {
    expect(
      getByScheme(
        {},
        {
          type: 'http',
          scheme: 'basic',
          _key: 'authscheme',
          'x-default': { user: 'default-user', pass: 'default-pass' },
        },
      ),
    ).toStrictEqual({
      user: 'default-user',
      pass: 'default-pass',
    });
  });

  it('should prefer user data over default user/pass properties for basic auth', () => {
    expect(
      getByScheme(topLevelUser, {
        type: 'http',
        scheme: 'basic',
        _key: 'authscheme',
        'x-default': { user: 'default-user', pass: 'default-pass' },
      }),
    ).toStrictEqual({
      user: 'user',
      pass: 'pass',
    });
  });

  it('should return first item from keys array if no app selected', () => {
    expect(getByScheme(keysUser, { type: 'oauth2', flows: {}, _key: 'authscheme' })).toBe('123456');
  });

  it('should return selected app from keys array if app provided', () => {
    expect(getByScheme(keysUser, { type: 'oauth2', flows: {}, _key: 'authscheme' }, 'app-2')).toBe('7890');
  });

  it('should return item by scheme name if no apiKey/user/pass', () => {
    expect(getByScheme(topLevelSchemeUser, { type: 'oauth2', flows: {}, _key: 'schemeName' })).toBe('scheme-key');
    expect(getByScheme(topLevelSchemeUser, { type: 'http', scheme: 'bearer', _key: 'schemeName' })).toBe('scheme-key');
    expect(getByScheme(keysSchemeUser, { type: 'oauth2', flows: {}, _key: 'schemeName' })).toBe('scheme-key-1');
    expect(getByScheme(keysSchemeUser, { type: 'oauth2', flows: {}, _key: 'schemeName' }, 'app-2')).toBe(
      'scheme-key-2',
    );

    expect(getByScheme(keysSchemeUser, { type: 'http', scheme: 'basic', _key: 'schemeName' }, 'app-3')).toStrictEqual({
      user: 'user',
      pass: 'pass',
    });
  });

  it('should return null for anything else', () => {
    expect(getByScheme({}, { type: 'http', scheme: 'basic', _key: 'schemeName' })).toStrictEqual({
      user: null,
      pass: null,
    });

    expect(getByScheme({}, { type: 'http', scheme: 'bearer', _key: 'schemeName' })).toBeNull();
    expect(getByScheme({}, { type: 'http', scheme: 'unknown', _key: 'schemeName' })).toBeNull();

    expect(getByScheme({ keys: [] }, { type: 'http', scheme: 'bearer', _key: 'schemeName' })).toBeNull();
    expect(getByScheme({ keys: [] }, { type: 'http', scheme: 'unknown', _key: 'schemeName' })).toBeNull();

    // @ts-expect-error -- mistyping test case
    expect(getByScheme(topLevelUser, { type: 'unknown' })).toBeNull();
    // @ts-expect-error -- mistyping test case
    expect(getByScheme(keysUser, { type: 'unknown' })).toBeNull();
    // @ts-expect-error -- mistyping test case
    expect(getByScheme(keysUser, { type: 'unknown' }, 'app-2')).toBeNull();
  });

  it('should allow scheme to be undefined', () => {
    expect(getByScheme(topLevelUser)).toBeNull();
  });
});
