import type { Language, LanguageConfig } from './languages.js';
import type { HarRequest } from './types.js';
import type { ClientId, ClientPlugin, TargetId } from '@readme/httpsnippet/targets';
import type { AuthForHAR, DataForHAR } from '@readme/oas-to-har/lib/types';
import type Oas from 'oas';
import type { Operation } from 'oas/operation';

import { addClientPlugin, HTTPSnippet } from '@readme/httpsnippet';
import generateHar from '@readme/oas-to-har';

import { getClientInstallationInstructions, getLanguageConfig, getSupportedLanguages } from './languages.js';

type HarForSnippet = HarRequest | ReturnType<typeof generateHar>;

function containsCurlGlobSyntax(value: string) {
  return value.includes('[') || value.includes(']') || value.includes('{') || value.includes('}');
}

function hasCurlGlobSyntax(har: HarForSnippet) {
  const requests = 'log' in har ? har.log.entries.map(entry => entry.request) : [har];

  return requests.some(request => {
    if (typeof request.url === 'string' && containsCurlGlobSyntax(request.url)) {
      return true;
    }

    return request.queryString?.some(
      ({ name, value }) => containsCurlGlobSyntax(name) || containsCurlGlobSyntax(value),
    );
  });
}

/**
 * `@readme/oas-to-har` writes the query string of an OpenAPI 3.2 `querystring` parameter that is
 * not form-urlencoded (`?%7B%22a%22%3A1%7D`) as an entry with an empty `name`. `@readme/httpsnippet`
 * always writes `name=value`, which would send `?=%7B%22a%22%3A1%7D`, so those entries are left
 * out of snippets until it can write a query value with no name.
 */
function withoutNamelessQueryValues(har: ReturnType<typeof generateHar>) {
  har.log.entries.forEach(({ request }) => {
    request.queryString = request.queryString.filter(({ name }) => name !== '');
  });

  return har;
}

export default function oasToSnippet(
  oas: Oas,
  operation: Operation,
  values: DataForHAR,
  auth: AuthForHAR,
  lang: Language,
  opts: {
    /**
     * If you already have a HAR and you just want to generate a code snippet for it then you should
     * supply that HAR to this option.
     *
     */
    harOverride?: HarRequest;

    /**
     * Various options that are required for generating `[node, api]` code snippets.
     *
     * @see {@link https://npm.im/httpsnippet-client-api}
     */
    openapi?: {
      /**
       * The ReadMe API Registry identifier for this OpenAPI definition.
       *
       * @example @developers/v2.0#17273l2glm9fq4l5
       */
      registryIdentifier?: string;

      /**
       * This is the primary variable name that will be used in the code snippet. If supplied this
       * will take precedence over any supplied `registryIdentifier`.
       *
       * @example developers
       */
      variableName?: string;
    };

    /**
     * `httpsnippet` plugins to extend snippet generation to.
     *
     */
    plugins?: ClientPlugin<any>[];
  } = {},
): {
  /**
   * The resulting code snippet. Returns `false` if a snippet could not be generated.
   *
   * @example ```sh
   * curl --request DELETE --url http://petstore.swagger.io/v2/pet/petId
   * ```
   */
  code: string | false;
  /**
   * The programming language (used for syntax highlighting).
   * Returns `false` if a language could not be determined.
   *
   * @example shell
   */
  highlightMode: string | false;
  /**
   * Installation instructions for using the snippet.
   * Returns `false` if the snippet does not have an installation step.
   *
   * @example ```sh
   * npm install node-fetch@2 --save
   * ```
   */
  install: string | false;
} {
  let config: LanguageConfig | undefined;
  let language: TargetId | undefined;
  let target: ClientId | undefined;

  const plugins = opts.plugins || [];

  const languages = getSupportedLanguages({
    plugins,
  });

  try {
    ({ config, language, target } = getLanguageConfig(languages, lang));
  } catch {
    if (!language || !target) {
      return { code: '', highlightMode: false, install: false };
    }
  }

  if (!config) {
    throw new Error(
      `The supplied language \`${lang.toString()}\` is not supported. If a plugin powers this language please initialize that plugin with the \`plugins\` option.`,
    );
  }

  if (!language || !target) {
    return { code: '', highlightMode: false, install: false };
  }

  const har = opts.harOverride || withoutNamelessQueryValues(generateHar(oas, operation, values, auth));
  const snippet = new HTTPSnippet(har as HarRequest, {
    // We should only expect HAR's generated with `@readme/oas-to-har` to already be encoded.
    harIsAlreadyEncoded: !opts.harOverride,
  });

  let targetOpts = { ...config.httpsnippet.targets[target].opts };
  const highlightMode = config.highlight;

  if (language === 'shell' && target === 'curl' && hasCurlGlobSyntax(har)) {
    // Generated snippets represent one literal request, so raw `[]` and `{}` should not be
    // interpreted by cURL as URL glob syntax.
    // https://everything.curl.dev/cmdline/urls/globbing.html
    targetOpts.globOff = true;
  }

  plugins.forEach(plugin => {
    addClientPlugin(plugin);

    // Our `httpsnippet-client-api` plugin uses these options so we need to pass them along.
    if (plugin.target === 'node' && plugin.client.info.key === 'api') {
      targetOpts.api = {
        definition: oas ? oas.getDefinition() : null,
        identifier: opts?.openapi?.variableName,
        registryURI: opts?.openapi?.registryIdentifier,
      };
    }
  });

  const install = getClientInstallationInstructions(languages, lang, opts?.openapi?.registryIdentifier) || false;

  try {
    const code = snippet.convert(language, target, targetOpts);

    return {
      code: code ? code[0] : false,
      highlightMode,
      install,
    };
  } catch (err) {
    if (language !== 'node' && target !== 'api') {
      throw err;
    }

    /**
     * Since `api` depends upon the API definition it's more subject to breakage than other snippet
     * targets, so if we failed when attempting to generate one for that let's instead render out a
     * `fetch` snippet.
     */
    targetOpts = config.httpsnippet.targets.fetch.opts || {};

    const code = snippet.convert(language, 'fetch', targetOpts);

    return {
      code: code ? code[0] : false,
      highlightMode,
      install: false,
    };
  }
}
