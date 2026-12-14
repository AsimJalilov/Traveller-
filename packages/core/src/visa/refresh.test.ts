import { describe, expect, it } from 'vitest';
import { altConditions, parseAltEntry } from './alt-entry';
import {
  EvisasVisaRuleSource,
  evisasOptionsToRule,
  evisasOptionType,
  isAutoManaged,
  MockVisaRuleSource,
  parseStay,
  planVisaRefresh,
  sourceLooksBroken,
  VisaSourceUnavailableError,
  type StoredRule,
} from './refresh';

describe('labels and stays', () => {
  it.each([
    ['Visa-free', 'visa_free'],
    ['Visa not required', 'visa_free'],
    ['eVisa', 'evisa'],
    ['Online visa', 'evisa'],
    ['Visa on arrival', 'visa_on_arrival'],
    ['ETA', 'eta'],
    ['Electronic Travel Authorization', 'eta'],
    ['Embassy visa', 'visa_required'],
    ['Something else', null],
  ])('%s → %s', (label, type) => expect(evisasOptionType(label)).toBe(type));
  it('picks the easiest option and reads its stay and link', () => {
    expect(
      evisasOptionsToRule('TH', {
        options: [
          { type: 'eVisa', max_stay: '60 days', apply_url: 'https://thaievisa.go.th' },
          { type: 'Visa on arrival', max_stay_days: 15 },
        ],
      }),
    ).toEqual({ destinationCode: 'TH', type: 'visa_on_arrival', maxStayDays: 15, evisaUrl: null });
    expect(
      evisasOptionsToRule('IN', { options: [{ type: 'eVisa', stay: '30', url: 'https://x.in' }] }),
    ).toEqual({ destinationCode: 'IN', type: 'evisa', maxStayDays: 30, evisaUrl: 'https://x.in' });
    expect(evisasOptionsToRule('XX', { options: [] })).toBeNull();
    expect(evisasOptionsToRule('XX', null)).toBeNull();
  });
  it('parses stays', () => {
    expect(parseStay('90 days')).toBe(90);
    expect(parseStay('3 months')).toBe(90);
    expect(parseStay('')).toBeNull();
  });
});

describe('planVisaRefresh', () => {
  const auto = 'Auto: Wikipedia 2026-12-01';
  const stored: StoredRule[] = [
    { destinationCode: 'AL', type: 'visa_free', maxStayDays: 90, evisaUrl: null, verifiedBy: auto },
    {
      destinationCode: 'TH',
      type: 'evisa',
      maxStayDays: 60,
      evisaUrl: null,
      verifiedBy: 'Import: Wikipedia',
    },
    {
      destinationCode: 'GE',
      type: 'visa_free',
      maxStayDays: 90,
      evisaUrl: null,
      verifiedBy: 'Owner list 2026-12-14',
    },
    {
      destinationCode: 'TR',
      type: 'visa_free',
      maxStayDays: 90,
      evisaUrl: null,
      verifiedBy: 'admin@example.com',
    },
    {
      destinationCode: 'KP',
      type: 'visa_required',
      maxStayDays: null,
      evisaUrl: null,
      verifiedBy: auto,
    },
  ];
  const plan = planVisaRefresh(stored, [
    { destinationCode: 'AL', type: 'visa_free', maxStayDays: 90, evisaUrl: null },
    { destinationCode: 'TH', type: 'visa_on_arrival', maxStayDays: 15, evisaUrl: null },
    { destinationCode: 'GE', type: 'visa_free', maxStayDays: 365, evisaUrl: null },
    { destinationCode: 'TR', type: 'visa_free', maxStayDays: 90, evisaUrl: 'https://x.example' },
    { destinationCode: 'HK', type: 'evisa', maxStayDays: 30, evisaUrl: null },
  ]);
  it('updates auto-managed rules and confirms unchanged ones', () => {
    expect(plan.confirmed).toEqual(['AL']);
    expect(plan.updates.map((u) => [u.destinationCode, u.after.type, u.after.maxStayDays])).toEqual(
      [['TH', 'visa_on_arrival', 15]],
    );
  });
  it('never overwrites a rule a person entered; differences go to review', () => {
    expect(plan.conflicts.map((c) => c.destinationCode)).toEqual(['GE']);
    expect(plan.updates.some((u) => u.destinationCode === 'TR')).toBe(false);
  });
  it('reports rules the source no longer lists and new destinations', () => {
    expect(plan.missing).toEqual(['KP']);
    expect(plan.added.map((a) => a.destinationCode)).toEqual(['HK']);
  });
  it('knows which rules are managed by the job', () => {
    expect(isAutoManaged('Import: Wikipedia (Timatic)')).toBe(true);
    expect(isAutoManaged(auto)).toBe(true);
    expect(isAutoManaged('Owner list 2026-12-14')).toBe(false);
  });
  it('treats a suspiciously small source as broken', () => {
    expect(sourceLooksBroken(190, 20)).toBe(true);
    expect(sourceLooksBroken(190, 185)).toBe(false);
    expect(sourceLooksBroken(0, 0)).toBe(false);
  });
});

const C = (...codes: string[]) => codes.map((code) => ({ code, iso3: `${code}X` }));

describe('sources', () => {
  it('mock source can fail', async () => {
    await expect(new MockVisaRuleSource([], true).fetchRules()).rejects.toBeInstanceOf(
      VisaSourceUnavailableError,
    );
  });
  it('evisas source needs the partner API settings', async () => {
    await expect(new EvisasVisaRuleSource().fetchRules('AZ', C('TR'))).rejects.toThrow(
      /not configured/,
    );
  });
  it('evisas source asks per destination through the partner API', async () => {
    const calls: { url: string; body: Record<string, unknown>; auth: string | null }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      calls.push({ url, body, auth: new Headers(init.headers).get('Authorization') });
      if (body.destination === 'ZZ') return new Response('', { status: 404 });
      return Response.json({
        options: [{ type: body.destination === 'TR' ? 'Visa-free' : 'eVisa', max_stay_days: 30 }],
      });
    }) as unknown as typeof fetch;
    const source = new EvisasVisaRuleSource({
      baseUrl: 'https://partner.example/',
      apiKey: 'k',
      fetchImpl,
      now: () => new Date('2026-12-14T00:00:00Z'),
    });
    const rules = await source.fetchRules('AZ', C('AZ', 'TR', 'IN', 'ZZ'));
    expect(rules.map((r) => [r.destinationCode, r.type])).toEqual([
      ['TR', 'visa_free'],
      ['IN', 'evisa'],
    ]);
    expect(calls).toHaveLength(3); // own country is skipped
    expect(calls[0]).toMatchObject({
      url: 'https://partner.example/v1/visa-options',
      auth: 'Bearer k',
      body: { destination: 'TR', nationality: 'AZ', travel_date: '2027-01-13', purpose: 'tourism' },
    });
    expect(source.sourceUrl('AZ')).toBe('https://evisas.io/visa-requirements/AZ');
  });
  it('evisas source stops on a rejected key and on mostly failing requests', async () => {
    const denied = new EvisasVisaRuleSource({
      baseUrl: 'https://p.example',
      apiKey: 'bad',
      fetchImpl: (async () => new Response('', { status: 401 })) as unknown as typeof fetch,
    });
    await expect(denied.fetchRules('AZ', C('TR'))).rejects.toThrow(/rejected the API key/);
    const down = new EvisasVisaRuleSource({
      baseUrl: 'https://p.example',
      apiKey: 'k',
      fetchImpl: (async () => new Response('', { status: 503 })) as unknown as typeof fetch,
    });
    await expect(down.fetchRules('AZ', C('TR', 'GE'))).rejects.toBeInstanceOf(
      VisaSourceUnavailableError,
    );
  });
});

describe('alt entry', () => {
  it('parses stored JSON, sorts visas and falls back on language', () => {
    const e = parseAltEntry({
      visas: ['US', 'SCHENGEN'],
      maxStayDays: 30,
      conditions: { az: 'Şərt', en: 'Condition' },
    });
    expect(e?.visas).toEqual(['SCHENGEN', 'US']);
    if (!e) throw new Error('expected an entry');
    expect(altConditions(e, 'ru')).toBe('Condition');
    expect(altConditions(e, 'az')).toBe('Şərt');
    expect(parseAltEntry({ visas: [], maxStayDays: 1, conditions: {} })).toBeNull();
    expect(parseAltEntry(null)).toBeNull();
  });
});
