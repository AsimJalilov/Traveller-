import { describe, expect, it } from 'vitest';
import { ApiError, createApi, errorMessageKey } from './api-core';
import { MESSAGES, LOCALES, format, pickLocale, plural, pluralCategory } from './i18n-core';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('i18n', () => {
  it('picks a supported device language, else az', () => {
    expect(pickLocale(['ru-RU', 'en'])).toBe('ru');
    expect(pickLocale(['de-DE', 'tr_TR'])).toBe('tr');
    expect(pickLocale(['fr', null])).toBe('az');
  });
  it('uses Russian plural forms without Intl', () => {
    expect([1, 2, 5, 11, 21, 22, 25, 112].map((n) => pluralCategory('ru', n))).toEqual([
      'one',
      'few',
      'many',
      'many',
      'one',
      'few',
      'many',
      'many',
    ]);
    expect(plural('ru', MESSAGES.ru.mobile.explore.count, 21)).toBe('21 страна');
    expect(plural('en', MESSAGES.en.mobile.explore.count, 1)).toBe('1 country');
  });
  it('has the mobile strings in every language', () => {
    for (const l of LOCALES)
      expect(Object.keys(MESSAGES[l].mobile)).toEqual(Object.keys(MESSAGES.az.mobile));
    expect(format('{a} {b}', { a: 1 })).toBe('1 {b}');
  });
});

describe('api client', () => {
  it('sends the bearer token and parses JSON', async () => {
    const seen: { url: string; auth?: string }[] = [];
    const api = createApi({
      baseUrl: 'https://x.test/',
      getToken: async () => 'tok',
      fetch: async (url, init) => {
        seen.push({ url, auth: (init?.headers as Record<string, string>).Authorization });
        return json(200, { id: 'u1' });
      },
    });
    await expect(api.me()).resolves.toEqual({ id: 'u1' });
    expect(seen[0]).toEqual({ url: 'https://x.test/api/v1/me', auth: 'Bearer tok' });
  });
  it('does not call the server without a token', async () => {
    let called = false;
    const api = createApi({
      baseUrl: 'https://x.test',
      getToken: async () => null,
      fetch: async () => ((called = true), json(200, {})),
    });
    await expect(api.me()).rejects.toMatchObject({ code: 'unauthorized', status: 401 });
    expect(called).toBe(false);
  });
  it('maps errors to user messages', async () => {
    const api = createApi({
      baseUrl: 'https://x.test',
      getToken: async () => 't',
      fetch: async () => json(429, { error: 'rate_limited' }),
    });
    const e = await api.destinations('AZ', 'az', 'all').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(errorMessageKey(e)).toBe('rateLimited');
    const offline = createApi({
      baseUrl: 'https://x.test',
      getToken: async () => null,
      fetch: async () => {
        throw new TypeError('fail');
      },
    });
    expect(errorMessageKey(await offline.config().catch((x: unknown) => x))).toBe('networkError');
    expect(errorMessageKey(new ApiError('invalid', 400))).toBeNull();
  });
  it('keeps field errors from a 400', async () => {
    const api = createApi({
      baseUrl: 'https://x.test',
      getToken: async () => 't',
      fetch: async () => json(400, { error: 'invalid', fields: ['homeAirport'] }),
    });
    await expect(api.updateMe({ homeAirport: 'X' })).rejects.toMatchObject({
      fields: ['homeAirport'],
    });
  });
});
