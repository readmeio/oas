import { describe, expect, it } from 'vitest';

import matchesMimeType from '../../src/lib/matches-mimetype.js';

describe('#formUrlEncoded', () => {
  it('should recognize `application/x-www-form-urlencoded`', () => {
    expect(matchesMimeType.formUrlEncoded('application/x-www-form-urlencoded')).toBe(true);
  });
});

describe('#json', () => {
  it.each([
    ['application/json'],
    ['application/x-json'],
    ['text/json'],
    ['text/x-json'],
    ['application/vnd.github.v3.star+json'],
    ['application/json; charset=utf-8'],
    ['Application/JSON'],
  ])('should recognize `%s`', contentType => {
    expect(matchesMimeType.json(contentType)).toBe(true);
  });

  it.each([
    ['application/jsonpath'],
    ['application/json-seq'],
    ['application/jsonl'],
    ['application/x-ndjson'],
    ['application/vnd.example+jsonl'],
    ['application/geo+json-seq'],
    ['text/plain'],
  ])('should not recognize `%s`', contentType => {
    expect(matchesMimeType.json(contentType)).toBe(false);
  });
});

describe('#jsonSequence', () => {
  it.each([
    ['application/jsonl'],
    ['application/x-ndjson'],
    ['application/json-seq'],
    ['application/geo+json-seq'],
    ['application/geo+json-seq; charset=utf-8'],
    ['application/vnd.example+jsonl'],
    ['application/jsonl; charset=utf-8'],
    ['application/json-seq;charset=utf-8'],
    ['Application/JSONL'],
    ['application/vnd.example+JSON-SEQ'],
  ])('should recognize `%s`', contentType => {
    expect(matchesMimeType.jsonSequence(contentType)).toBe(true);
  });

  it.each([
    ['application/json'],
    ['application/vnd.github.v3.star+json'],
    ['application/jsonpath'],
    ['application/jsonlines'],
    ['application/json-sequence'],
    ['text/event-stream'],
    ['text/plain'],
  ])('should not recognize `%s`', contentType => {
    expect(matchesMimeType.jsonSequence(contentType)).toBe(false);
  });
});

describe('#multipart', () => {
  it.each([['multipart/mixed'], ['multipart/related'], ['multipart/form-data'], ['multipart/alternative']])(
    'should recognize `%s`',
    contentType => {
      expect(matchesMimeType.multipart(contentType)).toBe(true);
    },
  );
});

describe('#wildcard', () => {
  it('should recognize `*/*`', () => {
    expect(matchesMimeType.wildcard('*/*')).toBe(true);
  });
});

describe('#xml', () => {
  it.each([
    ['application/xml'],
    ['application/xml-external-parsed-entity'],
    ['application/xml-dtd'],
    ['text/xml'],
    ['text/xml-external-parsed-entity'],
    ['application/vnd.github.v3.star+xml'],
  ])('should recognize `%s`', contentType => {
    expect(matchesMimeType.xml(contentType)).toBe(true);
  });
});
