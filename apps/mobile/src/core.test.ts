import { describe, expect, it } from 'vitest';
import {
  ApiError,
  appRouteForUrl,
  createApi,
  createFeatureApi,
  createGuideApi,
  createMoreApi,
  filterGuideFields,
  errorMessageKey,
  saveTrip,
} from './api-core';
import {
  MESSAGES,
  LOCALES,
  format,
  formatMoney,
  formatSignedMoney,
  formatDate,
  pickLocale,
  plural,
  pluralCategory,
} from './i18n-core';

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

describe('10b endpoints', () => {
  it('sends ticks and guest checklist requests correctly', async () => {
    const seen: { url: string; method?: string; auth?: string; body?: string }[] = [];
    let token: string | null = null;
    const api = createApi({
      baseUrl: 'https://x.test',
      getToken: async () => token,
      fetch: async (url, init) => {
        seen.push({
          url,
          method: init?.method,
          auth: (init?.headers as Record<string, string>).Authorization,
          body: init?.body as string | undefined,
        });
        return init?.method === 'DELETE'
          ? new Response(null, { status: 204 })
          : json(200, { items: [] });
      },
    });
    const f = createFeatureApi(api.raw);
    await f.checklists('AZ', 'az');
    expect(seen[0]).toMatchObject({
      url: 'https://x.test/api/v1/visa?passport=AZ&locale=az',
      auth: undefined,
    });
    await expect(f.tick('i1', true)).rejects.toMatchObject({ status: 401 });
    token = 't';
    await f.tick('i1', true);
    expect(seen.at(-1)).toMatchObject({
      method: 'PUT',
      auth: 'Bearer t',
      body: '{"checked":true}',
    });
    await expect(f.deleteAlert('a1')).resolves.toBeNull();
  });
  it('keeps form errors', async () => {
    const api = createApi({
      baseUrl: 'https://x.test',
      getToken: async () => 't',
      fetch: async () => json(400, { error: 'invalid', errors: { departTo: 'window_invalid' } }),
    });
    const e = await createFeatureApi(api.raw)
      .createReminder({
        destinationCode: 'DE',
        daysOfWeek: [],
        timeOfDay: '',
        timezone: '',
        channels: [],
      })
      .catch((x: unknown) => x);
    expect((e as ApiError).errors).toEqual({ departTo: 'window_invalid' });
  });
  it('maps notification links to app screens only for known sections', () => {
    expect(appRouteForUrl('https://travel.az/az/alerts/ck123')).toBe('/alerts/ck123');
    expect(appRouteForUrl('https://travel.az/ru/visa/germany')).toBe('/visa/germany');
    expect(appRouteForUrl('https://travel.az/en/passport')).toBe('/passport');
    // Holiday reminders open the holiday screen.
    expect(appRouteForUrl('https://travel.az/az/holidays/holiday-2027-novruz')).toBe(
      '/holidays/holiday-2027-novruz',
    );
    expect(appRouteForUrl('https://travel.az/az/holidays')).toBe('/holidays');
    expect(appRouteForUrl('https://travel.az/en/reminders')).toBe('/reminders');
    expect(appRouteForUrl('https://travel.az/az/buddy/chat/1')).toBe('/buddy/chat/1');
    expect(appRouteForUrl('https://travel.az/az/buddy/members/m1')).toBe('/buddy/members/m1');
    expect(appRouteForUrl('https://travel.az/az/buddy/verify')).toBe('/buddy');
    expect(appRouteForUrl('https://travel.az/az/buddy/plans/p1')).toBe('/buddy/plans/p1');
    expect(appRouteForUrl('https://travel.az/az/compensation/claims/c1')).toBe('/claims/c1');
    expect(appRouteForUrl('https://travel.az/az/compensation')).toBeNull();
    // Trip expense split: ledger pages and invite links.
    expect(appRouteForUrl('https://travel.az/az/trips/t1/expenses')).toBe('/trips/t1/expenses');
    expect(appRouteForUrl('https://travel.az/en/buddy/plans/p1/expenses')).toBe(
      '/buddy/plans/p1/expenses',
    );
    expect(appRouteForUrl(`https://travel.az/az/expenses/join/${'a'.repeat(43)}`)).toBe(
      `/expenses/join?token=${'a'.repeat(43)}`,
    );
    expect(appRouteForUrl('https://travel.az/az/expenses/join')).toBe('/expenses/join');
    expect(appRouteForUrl('https://travel.az/az/expenses/join/bad%20token')).toBe('/expenses/join');
    expect(appRouteForUrl('https://travel.az/az/alerts/..%2F..')).toBe('/alerts');
    expect(appRouteForUrl(42)).toBeNull();
  });
});

describe('reminder days', async () => {
  const { daysLabel, isTime } = await import('./reminder-days');
  it('names common sets and lists the rest Monday first', () => {
    expect(daysLabel(MESSAGES.en, [0, 1, 2, 3, 4, 5, 6])).toBe('Every day');
    expect(daysLabel(MESSAGES.en, [5, 1, 2, 3, 4])).toBe('Weekdays');
    expect(daysLabel(MESSAGES.en, [0, 1])).toBe('Mon, Sun');
    expect(isTime('08:55')).toBe(true);
    expect(isTime('8:55')).toBe(false);
  });
});

describe('formatDate', () => {
  it('always prints Azerbaijani month names', () => {
    expect(formatDate('az', '2026-12-13T00:00:00Z')).toMatch(/13 dekabr 2026/);
    expect(formatDate('az', 'not a date')).toBe('not a date');
  });
});

describe('formatMoney (alerts in the user currency)', () => {
  const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
  it('formats AZN, USD and EUR with signs', () => {
    expect(plain(formatMoney('az', 45_000, 'AZN'))).toBe('450 ₼');
    expect(plain(formatMoney('en', 9_050, 'USD'))).toBe('$90.50');
    expect(plain(formatSignedMoney('az', -6_800, 'AZN'))).toBe('−68 ₼');
    expect(plain(formatSignedMoney('en', 1_500, 'EUR'))).toBe('+€15');
  });
});

describe('weekend trips endpoint', () => {
  it('needs a token and calls /weekend-trips with the locale', async () => {
    const seen: { url: string; auth?: string }[] = [];
    const make = (token: string | null) =>
      createMoreApi(
        createApi({
          baseUrl: 'https://x.test',
          getToken: async () => token,
          fetch: async (url, init) => {
            seen.push({ url, auth: (init?.headers as Record<string, string>).Authorization });
            return json(200, { origin: 'GYD', weekends: [] });
          },
        }).raw,
      );
    await expect(make(null).weekendTrips('az')).rejects.toMatchObject({ status: 401 });
    expect(seen).toHaveLength(0);
    await expect(make('tok').weekendTrips('en')).resolves.toMatchObject({ origin: 'GYD' });
    expect(seen[0]).toEqual({
      url: 'https://x.test/api/v1/weekend-trips?locale=en',
      auth: 'Bearer tok',
    });
  });
});

describe('weekend date labels', () => {
  it('formats a range and a weekday in every locale', async () => {
    const { formatDayRange, formatWeekdayDayMonth } = await import('./i18n-core');
    expect(formatDayRange('en', '2027-01-01', '2027-01-03').replace(/\s/g, ' ')).toBe('Jan 1 – 3');
    expect(formatDayRange('az', '2027-01-01', '2027-01-03').replace(/\s/g, ' ')).toMatch(
      /^1\s?–\s?3 yan/,
    );
    expect(formatWeekdayDayMonth('en', '2027-01-01')).toBe('Fri, Jan 1');
    for (const l of LOCALES) expect(formatWeekdayDayMonth(l, '2027-01-01')).toMatch(/1/);
  });
});

describe('budget calculator endpoint', () => {
  it('works without a token and sends inputs, locale and passport', async () => {
    const seen: { url: string; auth?: string }[] = [];
    const make = (token: string | null) =>
      createMoreApi(
        createApi({
          baseUrl: 'https://x.test',
          getToken: async () => token,
          fetch: async (url, init) => {
            seen.push({ url, auth: (init?.headers as Record<string, string>).Authorization });
            return json(200, { totalCents: 100 });
          },
        }).raw,
      );
    const q = { days: 5, travelers: 2, style: 'comfort' as const, startDate: '2027-03-01' };
    await expect(make(null).estimate('georgia', q, 'az', 'AZ')).resolves.toMatchObject({
      totalCents: 100,
    });
    expect(seen[0]).toEqual({
      url: 'https://x.test/api/v1/countries/georgia/estimate?days=5&travelers=2&style=comfort&startDate=2027-03-01&locale=az&passport=AZ',
      auth: undefined,
    });
    await make('tok').estimate('georgia', q, 'en', 'AZ');
    expect(seen[1]?.auth).toBe('Bearer tok');
  });

  it('lists travel styles in the owner order', async () => {
    const { TRAVEL_STYLES } = await import('./api-core');
    expect(TRAVEL_STYLES).toEqual(['budget', 'standard', 'comfort']);
  });
});

describe('budget calculator inputs', () => {
  it('validates the own daily cost and sends it only when given', async () => {
    const { isValidDailyInput } = await import('./api-core');
    expect(isValidDailyInput('35')).toBe(true);
    expect(isValidDailyInput(' 12,5 ')).toBe(true);
    expect(isValidDailyInput('0')).toBe(false);
    expect(isValidDailyInput('-3')).toBe(false);
    expect(isValidDailyInput('abc')).toBe(false);
    const seen: string[] = [];
    const api = createMoreApi(
      createApi({
        baseUrl: 'https://x.test',
        getToken: async () => null,
        fetch: async (url) => {
          seen.push(url);
          return json(200, {});
        },
      }).raw,
    );
    const q = { days: 3, travelers: 1, style: 'budget' as const, startDate: '2027-03-01' };
    await api.estimate('india', { ...q, dailyCustom: '40' }, 'az', 'AZ');
    await api.estimate('india', { ...q, dailyCustom: '' }, 'az', 'AZ');
    expect(seen[0]).toContain('dailyCustom=40');
    expect(seen[1]).not.toContain('dailyCustom');
  });
});

describe('trips (Səfərlərim)', () => {
  it('calls /trips with the bearer token and maps the trip limit', async () => {
    const seen: { url: string; method?: string; body?: string }[] = [];
    const api = createApi({
      baseUrl: 'https://x.test',
      getToken: async () => 'tok',
      fetch: async (url, init) => {
        seen.push({ url, method: init?.method, body: init?.body as string | undefined });
        if (init?.method === 'POST') return json(403, { error: 'trip_limit', limit: 3 });
        if (init?.method === 'DELETE') return new Response(null, { status: 204 });
        return json(200, {
          upcoming: [],
          past: [],
          usage: { used: 3, limit: 3, premium: false, full: true },
        });
      },
    });
    const more = createMoreApi(api.raw);
    expect((await more.trips('az')).usage.full).toBe(true);
    const trip = {
      destinationCode: 'GE',
      startDate: '2027-01-08',
      endDate: '2027-01-10',
      travelers: 1,
      style: 'budget' as const,
    };
    const r = await saveTrip(more.createTrip, trip, async () => (await more.trips('az')).usage);
    expect(r).toEqual({ status: 'limit', limit: 3, premium: false });
    await more.updateTrip('t1', { flightBought: true });
    await more.deleteTrip('t1');
    expect(seen.map((s) => `${s.method ?? 'GET'} ${s.url}`)).toEqual([
      'GET https://x.test/api/v1/trips?locale=az',
      'POST https://x.test/api/v1/trips',
      'GET https://x.test/api/v1/trips?locale=az',
      'PATCH https://x.test/api/v1/trips/t1',
      'DELETE https://x.test/api/v1/trips/t1',
    ]);
    expect(JSON.parse(seen[3]?.body ?? '{}')).toEqual({ flightBought: true });
  });

  it('save returns the id, and other errors as errors', async () => {
    expect(await saveTrip(async () => ({ id: 'abc' }), {} as never)).toEqual({
      status: 'saved',
      id: 'abc',
    });
    const failed = await saveTrip(async () => {
      throw new ApiError('network', 0);
    }, {} as never);
    expect(failed.status).toBe('error');
  });

  it('opens trip notifications on the trip screen', () => {
    expect(appRouteForUrl('https://travel.test/az/trips/ck123')).toBe('/trips/ck123');
    expect(appRouteForUrl('/en/trips')).toBe('/trips');
    expect(appRouteForUrl('/az/trips/new')).toBe('/trips');
  });
});

describe('insurance comparison and tours endpoints', () => {
  it('sends the window and filters; works signed out', async () => {
    const { DEFAULT_INSURANCE_FILTERS, activeInsuranceFilters, insuranceQuery } =
      await import('./api-core');
    expect(activeInsuranceFilters(DEFAULT_INSURANCE_FILTERS)).toBe(0);
    const f = {
      schengenOnly: true,
      minCover: { amount: 30_000, currency: 'EUR' },
      sort: 'cover' as const,
    };
    expect(activeInsuranceFilters(f)).toBe(3);
    expect(insuranceQuery({}, DEFAULT_INSURANCE_FILTERS, 'az', 'AZ')).toBe(
      'locale=az&passport=AZ&sort=price',
    );
    const seen: { url: string; auth?: string }[] = [];
    const api = createMoreApi(
      createApi({
        baseUrl: 'https://x.test',
        getToken: async () => null,
        fetch: async (url, init) => {
          seen.push({ url, auth: (init?.headers as Record<string, string>).Authorization });
          return json(200, { items: [] });
        },
      }).raw,
    );
    await api.insurance(
      'germany',
      { start: '2027-03-01', end: '2027-03-07', travelers: 2 },
      f,
      'en',
      'AZ',
    );
    expect(seen[0]).toEqual({
      url: 'https://x.test/api/v1/countries/germany/insurance?locale=en&passport=AZ&sort=cover&start=2027-03-01&end=2027-03-07&travelers=2&schengenOnly=1&minCover=30000&minCoverCurrency=EUR',
      auth: undefined,
    });
    await api.tours('georgia', 'az');
    expect(seen[1]?.url).toBe('https://x.test/api/v1/countries/georgia/tours?locale=az');
  });

  it('has insurance and tours texts in every language', () => {
    for (const l of LOCALES) {
      expect(MESSAGES[l].insurance.disclaimer.length).toBeGreaterThan(20);
      expect(MESSAGES[l].tours.title.length).toBeGreaterThan(3);
    }
  });
});

describe('visa guide API (mobile)', () => {
  it('asks for the published tourist guide and filters form fields', async () => {
    const calls: string[] = [];
    const api = createApi({
      baseUrl: 'https://site.test',
      getToken: async () => 'tok',
      fetch: async (url) => {
        calls.push(String(url));
        return new Response(JSON.stringify({ guide: null, preparing: true }), { status: 200 });
      },
    });
    const g = createGuideApi(api.raw);
    const r = await g.guide('germany', 'az', 'AZ');
    expect(r.preparing).toBe(true);
    expect(calls[0]).toBe(
      'https://site.test/api/v1/visa/germany/guide?kind=tourist&locale=az&passport=AZ',
    );
    const fields = [
      {
        section: null,
        fieldRef: '1',
        officialLabel: 'Surname',
        meaning: 'Soyad',
        whatToWrite: 'x',
        sampleValue: null,
        tip: null,
      },
      {
        section: null,
        fieldRef: '2',
        officialLabel: 'Date of birth',
        meaning: 'Doğum tarixi',
        whatToWrite: 'y',
        sampleValue: null,
        tip: null,
      },
    ];
    expect(filterGuideFields(fields, 'dogum').map((f) => f.fieldRef)).toEqual(['2']);
    expect(filterGuideFields(fields, '').length).toBe(2);
  });
});

describe('live Google routes (airport)', () => {
  it('asks /airports/{code}/routes with the locale and direction, without a key', async () => {
    const seen: string[] = [];
    const api = createMoreApi(
      createApi({
        baseUrl: 'https://x.test',
        getToken: async () => null,
        fetch: async (url) => {
          seen.push(url);
          return json(200, { status: 'unavailable' });
        },
      }).raw,
    );
    expect(await api.airportRoutes('ist', 'tr', 'from_city')).toEqual({ status: 'unavailable' });
    const u = new URL(seen[0] ?? '');
    expect(u.pathname).toMatch(/\/airports\/ist\/routes$/);
    expect(u.searchParams.get('locale')).toBe('tr');
    expect(u.searchParams.get('dir')).toBe('from_city');
    expect(u.searchParams.has('key')).toBe(false);
  });

  it('has the live block strings in every language', () => {
    for (const l of LOCALES) {
      const live = MESSAGES[l].airportGuide.live;
      expect(live.title).toContain('Google');
      expect(live.empty.length).toBeGreaterThan(5);
      expect(format(live.total, { n: 40 })).toContain('40');
    }
    expect(MESSAGES.az.airportGuide.live.empty).toBe('Google bu marşrut üçün məlumat vermədi');
  });
});
