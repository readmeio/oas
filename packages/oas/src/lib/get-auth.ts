import type {
  AuthForHAR,
  KeyedSecuritySchemeObject,
  OpenAPIDocument,
  SecuritySchemeDefaultAuthPrimitive,
  User,
} from '../types.js';

import { isRef } from '../types.js';

import { dereferenceRef } from './refs.js';

type authKey = unknown | { password: number | string; user: number | string } | null;

function getPrimitiveDefaultAuth(scheme: KeyedSecuritySchemeObject): SecuritySchemeDefaultAuthPrimitive | null {
  // For OAuth, primitive `x-default` values are token defaults. Object-shaped defaults
  // are reserved for API Explorer client credentials and should not be sent as auth.
  return typeof scheme['x-default'] === 'number' || typeof scheme['x-default'] === 'string'
    ? scheme['x-default']
    : null;
}

/**
 * @param user User to retrieve retrieve an auth key for.
 * @param scheme The type of security scheme that we want a key for.
 */
function getKey(user: User, scheme: KeyedSecuritySchemeObject): authKey {
  switch (scheme.type) {
    case 'oauth2':
      return user[scheme._key] || user.apiKey || getPrimitiveDefaultAuth(scheme) || null;

    case 'apiKey':
      return user[scheme._key] || user.apiKey || scheme['x-default'] || null;

    case 'http': {
      // HTTP authentication scheme names are case-insensitive (RFC 7235).
      const httpScheme = scheme.scheme?.toLowerCase();
      if (httpScheme === 'basic') {
        return (
          user[scheme._key] ||
          (user.user || user.pass ? { user: user.user || null, pass: user.pass || null } : scheme['x-default']) || {
            user: null,
            pass: null,
          }
        );
      }

      if (httpScheme === 'bearer') {
        return user[scheme._key] || user.apiKey || scheme['x-default'] || null;
      }
      return null;
    }

    default:
      return null;
  }
}

/**
 * Retrieve auth keys for a specific security scheme for a given user for a specific "app" that
 * they have configured.
 *
 * For `scheme` we're typing it to a union of `SecurityScheme` and `any` because we have handling
 * and tests for an unknown or unrecognized `type` and though it's not possible with the
 * `SecurityScheme.type` to be unrecognized it may still be possible to get an unrecognized scheme
 * with this method in the wild as we have API definitions in our database that were ingested
 * before we had good validation in place.
 *
 * @param user User
 * @param scheme Security scheme to get auth keys for.
 * @param selectedApp The user app to retrieve an auth key for.
 */
export function getByScheme(
  user: User,
  scheme = {} as KeyedSecuritySchemeObject,
  selectedApp?: number | string,
): authKey {
  if (user?.keys?.length) {
    if (selectedApp) {
      const userKey = user.keys.find(k => k.name === selectedApp);
      if (!userKey) {
        return null;
      }

      return getKey(userKey, scheme);
    }

    return getKey(user.keys[0], scheme);
  }

  return getKey(user, scheme);
}

/**
 * Retrieve auth keys for an API definition from a given user for a specific "app" that they have
 * configured.
 *
 * @param api API definition
 * @param user User
 * @param selectedApp The user app to retrieve an auth key for.
 */
export function getAuth(api: OpenAPIDocument, user: User, selectedApp?: number | string): AuthForHAR {
  return Object.keys(api?.components?.securitySchemes || {})
    .map(scheme => {
      const securityScheme = dereferenceRef(api.components?.securitySchemes?.[scheme], api);
      if (!securityScheme || isRef(securityScheme)) {
        // If this security scheme is invalid or an unresolvable `$ref` pointer then we should skip
        // it.
        return false;
      }

      return {
        [scheme]: getByScheme(
          user,
          {
            ...securityScheme,
            _key: scheme,
          },
          selectedApp,
        ),
      };
    })
    .filter((item): item is AuthForHAR => item !== undefined)
    .reduce((prev, next) => Object.assign(prev, next), {});
}
