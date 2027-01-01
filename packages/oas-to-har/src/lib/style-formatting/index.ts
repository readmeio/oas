import type { StylizerConfig } from './style-serializer.js';
import type { ParameterObject } from 'oas/types';

import { isRef } from 'oas/types';
import { matchesMimeType } from 'oas/utils';
import qs from 'qs';

import { getParameterContentType } from '../utils.js';

import { stylize } from './style-serializer.js';

// Certain styles don't support empty values.
function shouldNotStyleEmptyValues(parameter: ParameterObject) {
  return ['simple', 'spaceDelimited', 'pipeDelimited', 'deepObject'].includes(parameter.style || '');
}

function shouldNotStyleReservedHeader(parameter: ParameterObject) {
  return ['accept', 'authorization', 'content-type'].includes(parameter.name.toLowerCase());
}

/**
 * Note: This isn't necessarily part of the spec. Behavior for the value 'undefined' is, well,
 * undefined. This code makes our system look better. If we wanted to be more accurate, we might
 * want to remove this, restore the un-fixed behavior for undefined and have our UI pass in empty
 * string instead of undefined.
 */
function removeUndefinedForPath(value: any) {
  let finalValue = value;

  if (typeof finalValue === 'undefined') {
    return '';
  }

  if (Array.isArray(finalValue)) {
    finalValue = finalValue.filter(val => val !== undefined);

    if (finalValue.length === 0) {
      finalValue = '';
    }
  }

  if (typeof finalValue === 'object') {
    Object.keys(finalValue).forEach(key => {
      finalValue[key] = finalValue[key] === undefined ? '' : finalValue[key];
    });
  }

  return finalValue;
}

function stylizeValue(value: unknown, parameter: ParameterObject) {
  let finalValue = value;

  // Some styles don't work with empty values. We catch those there
  if (shouldNotStyleEmptyValues(parameter) && (typeof finalValue === 'undefined' || finalValue === '')) {
    // Paths need return an unstyled empty string instead of undefined so it's ignored in the final
    // path string.
    if (parameter.in === 'path') {
      return '';
    }

    // Everything but path should return undefined when unstyled so it's ignored in the final
    // parameter array.
    return;
  }

  // Every style that adds their style to empty values should use emptystring for path parameters
  // instead of undefined to avoid the string `undefined`.
  if (parameter.in === 'path') {
    finalValue = removeUndefinedForPath(finalValue);
  }

  /**
   * Eventhough `accept`, `authorization`, and `content-type` headers can be defined as parameters,
   * they should be completely ignored when it comes to serialization.
   *
   *  > If `in` is "header" and the `name` field is "Accept", "Content-Type" or "Authorization", the
   *  > parameter definition SHALL be ignored.
   *
   * @see {@link https://github.com/OAI/OpenAPI-Specification/blob/master/versions/3.0.3.md#fixed-fields-10}
   */
  if (parameter.in === 'header' && shouldNotStyleReservedHeader(parameter)) {
    return value;
  }

  /**
   * If content is present, we should use the content type to format the value. We also ignore the style and explode settings.
   *
   * @see {@link https://swagger.io/docs/specification/v3_0/describing-parameters/#schema-vs-content}
   */
  if (parameter.content && (parameter.in === 'query' || parameter.in === 'header')) {
    const contentType = getParameterContentType(parameter);
    if (!contentType) {
      return;
    }

    /**
     * @todo Handle other content types
     */
    let serialized: string;
    if (matchesMimeType.json(contentType)) {
      serialized = JSON.stringify(value);
    } else {
      serialized = String(value);
    }

    return parameter.in === 'query' ? encodeURIComponent(serialized) : serialized;
  }

  /**
   * All parameter types have a default `style` format so if they don't have one prescribed we
   * should still conform to what the spec defines.
   *
   * @see {@link https://spec.openapis.org/oas/v3.0.0.html#parameterStyle}
   * @see {@link https://spec.openapis.org/oas/v3.1.0.html#parameterStyle}
   * @see {@link https://spec.openapis.org/oas/v3.2.0.html#parameter-style}
   */
  let style = parameter.style;
  if (!style) {
    if (parameter.in === 'query') {
      style = 'form';
    } else if (parameter.in === 'path') {
      style = 'simple';
    } else if (parameter.in === 'header') {
      style = 'simple';
    } else if (parameter.in === 'cookie') {
      style = 'form';
    }
  }

  let explode = parameter.explode;
  if (explode === undefined && style === 'form') {
    /**
     * Per the spec if no `explode` is present but `style` is `form` then `explode` should default to `true`.
     *
     * @see {@link https://spec.openapis.org/oas/v3.0.0.html#parameterExplode}
     * @see {@link https://spec.openapis.org/oas/v3.1.0.html#parameterExplode}
     * @see {@link https://spec.openapis.org/oas/v3.2.0.html#parameter-explode}
     */
    explode = true;
  }

  const serialized = stylize({
    location: parameter.in as StylizerConfig['location'],
    value: finalValue,
    key: parameter.name,
    style: style as StylizerConfig['style'],
    explode,
    /**
     * Header values must not be percent-encoded. Query (and cookie/path) still escape reserved
     * characters. `stylize` also accepts falsy, truthy, or `"unsafe"` for `escape`.
     *
     * @see {@link https://spec.openapis.org/oas/v3.1.2.html#fixed-fields-for-use-with-schema}
     * @see {@link https://spec.openapis.org/oas/v3.1.2.html#percent-encoding-and-cookies}
     */
    escape: parameter.in !== 'header',
    ...(parameter.in === 'query' ? { isAllowedReserved: parameter.allowReserved || false } : {}),
  });

  // `simple` serialization of `{}` or `[]` is an empty string; omit the header instead of sending it.
  if (parameter.in === 'header' && (serialized === '' || serialized === undefined)) {
    return;
  }

  return serialized;
}

function handleDeepObject(value: any, parameter: ParameterObject) {
  // The query string that `qs` builds isn't used because its values can't always be told apart again:
  // `&` and `=` are left as they are with `allowReserved` or in a value that is already encoded.
  const entries: { label: string; value: string | null }[] = [];

  qs.stringify(value, {
    // With this `qs` encodes only the key of a `null`. Otherwise it would be an empty string.
    strictNullHandling: true,
    encoder(str, defaultEncoder, charset, type) {
      if (type === 'key') {
        // `str` will be here as `dog[treats][0]` but because the `qs` library doesn't have any
        // awareness of our OpenAPI parameters we need to rewrite it to slap the `parameter.name`
        // to the top, like `pets[dog][treats][0]`.
        const prefixedKey = str
          .split(/[[\]]/g)
          .filter(Boolean)
          .map((k: string) => `[${k}]`)
          .join('');

        entries.push({ label: `${parameter.name}${prefixedKey}`, value: null });
      } else {
        // `stylizeValue` leaves out a parameter that is empty, but this is only one of its properties.
        entries[entries.length - 1].value = str === '' ? '' : String(stylizeValue(str, parameter));
      }

      return str;
    },
  });

  return entries;
}

// Explode is handled on its own, because style-serializer doesn't return what we expect for proper
// HAR output.
function handleExplode(value: any, parameter: ParameterObject) {
  // This is to handle the case of arrays of objects in the querystring
  // which is something that's not technically in the spec but since we're
  // using the `qs` module already, it's fairly easy for us to add support
  // for this use case.
  //
  // An example URL would be something like this:
  // https://example.com/?line_items[0][a_string]=abc&line_items[0][quantity]=1&line_items[1][a_string]=def&line_items[1][quantity]=2
  //
  // Some open issues discussing this here:
  // https://github.com/OAI/OpenAPI-Specification/issues/1706
  // https://github.com/OAI/OpenAPI-Specification/issues/1006
  //
  // Link to the spec for this:
  // https://github.com/OAI/OpenAPI-Specification/blob/36a3a67264cc1c4f1eff110cea3ebfe679435108/versions/3.1.0.md#style-examples
  if (
    Array.isArray(value) &&
    parameter.schema &&
    typeof parameter.schema === 'object' &&
    !isRef(parameter.schema) &&
    parameter.schema.type === 'array' &&
    parameter.style === 'deepObject'
  ) {
    const newObj: Record<string, unknown> = {};
    const deepObjs = handleDeepObject(value, parameter);
    deepObjs.forEach(obj => {
      newObj[obj.label] = obj.value;
    });
    return newObj;
  }

  if (Array.isArray(value)) {
    return value.map(val => {
      return stylizeValue(val, parameter);
    });
  }

  if (typeof value === 'object' && value !== null) {
    const newObj: Record<string, unknown> = {};

    Object.keys(value).forEach(key => {
      if (parameter.style === 'deepObject') {
        const deepObjs = handleDeepObject(value, parameter);
        deepObjs.forEach(obj => {
          newObj[obj.label] = obj.value;
        });
      } else {
        newObj[key] = stylizeValue(value[key], parameter);
      }
    });

    return newObj;
  }

  return stylizeValue(value, parameter);
}

function shouldExplode(parameter: ParameterObject, value: unknown) {
  // An object query parameter defaults to form style, so its properties must be separate entries.
  const implicitQueryForm =
    parameter.in === 'query' &&
    parameter.style === undefined &&
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value);

  return (
    (parameter.explode ||
      (parameter.explode !== false && (parameter.style === 'form' || implicitQueryForm)) ||
      // style: deepObject && explode: false doesn't exist so explode it always
      // https://github.com/OAI/OpenAPI-Specification/blob/main/versions/3.1.0.md#style-examples
      parameter.style === 'deepObject') &&
    // header and path doesn't explode into separate parameters like query and cookie do
    parameter.in !== 'header' &&
    parameter.in !== 'path' &&
    !parameter.content
  );
}

export function formatStyle(value: unknown, parameter: ParameterObject): any {
  // Deep object style only works on objects and arrays, and only works with explode=true.
  if (
    !parameter.content &&
    parameter.style === 'deepObject' &&
    (!value || typeof value !== 'object' || parameter.explode === false)
  ) {
    return undefined;
  }

  // This custom explode logic allows us to bubble up arrays and objects to be handled differently
  // by our HAR transformer. We need this because the `stylizeValue` function assumes we're building
  // strings, not richer data types.
  //
  // The first part of this conditional checks if `explode` is enabled. Explode is disabled for
  // everything by default except for forms.
  //
  // The second part of this conditional bypasses the custom explode logic for headers, because they
  // work differently, and `stylizeValue` is accurate.
  if (shouldExplode(parameter, value)) {
    return handleExplode(value, parameter);
  }

  return stylizeValue(value, parameter);
}

/**
 * The parts of an Encoding Object that affect a form-urlencoded property.
 *
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#encoding-object}
 */
export interface FormPropertyEncoding {
  allowReserved?: boolean;
  contentType?: string;
  explode?: boolean;
  style?: string;
}

function formatFormValue(name: string, value: unknown, contentType: string | undefined): any {
  // Left undefined so the property, or this array item, is not written at all.
  if (value === undefined) {
    return undefined;
  }

  if ((value !== null && typeof value === 'object') || (contentType && matchesMimeType.json(contentType))) {
    return encodeURIComponent(JSON.stringify(value));
  }

  return formatStyle(value, { name, in: 'query', style: 'form' });
}

/**
 * Serialize one property of an OpenAPI 3.2 form-urlencoded `querystring` object.
 *
 * When its Encoding Object sets `style`, `explode`, or `allowReserved`, the property is serialized
 * like a query parameter with those settings and `contentType` is ignored. Otherwise each value
 * (each item, for an array, which repeats its key) is encoded by content type: JSON for objects or
 * a JSON `contentType`, and plain form encoding for everything else.
 *
 * @see {@link https://spec.openapis.org/oas/v3.2.0.html#encoding-the-x-www-form-urlencoded-media-type}
 */
export function formatFormUrlEncodedProperty(
  name: string,
  value: unknown,
  { allowReserved, contentType, explode, style }: FormPropertyEncoding = {},
): any {
  if (style !== undefined || explode !== undefined || allowReserved !== undefined) {
    return formatStyle(value, {
      name,
      in: 'query',
      style: (style ?? 'form') as ParameterObject['style'],
      explode,
      allowReserved,
    });
  }

  if (Array.isArray(value)) {
    return value.map(item => formatFormValue(name, item, contentType));
  }

  return formatFormValue(name, value, contentType);
}
