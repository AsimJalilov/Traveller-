import { describe, expect, it } from 'vitest';
import { MockCurrencyRateProvider } from '../travel/currency';
import { REQUEST_LIMITS } from '../cache/request-limit';
import {
  OFFLINE_PACK_MAX_BYTES,
  OfflinePackError,
  buildOfflinePack,
  airportDropOrder,
  offlinePackSchema,
  offlinePackV1Schema,
  offlinePackV3Schema,
  packBytes,
  packRate,
  type OfflinePackInput,
} from './offline-pack';

const NOW = new Date('2026-12-27T10:05:00Z');
const KEY = 'a'.repeat(64);

async function input(over: Partial<OfflinePackInput> = {}): Promise<OfflinePackInput> {
  return {
    userKey: KEY,
    locale: 'az',
    now: NOW,
    trip: {
      id: 'trip1',
      destinationCode: 'GE',
      name: 'Gürcüstan',
      flag: '🇬🇪',
      originAirport: 'GYD',
      startDate: '2027-01-08',
      endDate: '2027-01-11',
      travelers: 2,
      flightBought: true,
      hotelBooked: false,
      savedFlightText: '212 AZN',
      savedHotelText: null,
      flightUrl: 'https://travelapp.test/go?k=flight',
      hotelUrl: 'javascript:alert(1)',
      notes: 'Pasport çantada',
    },
    display: { range: '8–11 yan', nights: '3 gecə', travelers: '2 nəfər' },
    visa: {
      type: 'visa_free',
      maxStayDays: 365,
      maxStayText: '365 günə qədər',
      notes: null,
      sourceUrl: 'https://geoconsul.gov.ge',
      evisaUrl: null,
      altEntry: null,
    },
    checklist: {
      items: [
        { id: 'i1', label: 'Pasport', description: null, required: true },
        { id: 'i2', label: 'Sığorta', description: 'Tövsiyə', required: false },
      ],
      checked: ['i1'],
      sourceUrl: 'https://geoconsul.gov.ge',
      appointmentUrl: 'https://appointment.example.gov',
      appointmentProvider: 'VFS Global',
    },
    guide: {
      currency: 'GEL',
      currencyName: 'Gürcüstan larisi',
      plugType: 'C, F',
      language: 'gürcü',
      tips: ['Nağd pul götürün'],
    },
    userCurrency: 'AZN',
    rates: await new MockCurrencyRateProvider().rates('2026-12-27'),
    formatRate: (m) => (m / 1_000_000).toFixed(4).replace('.', ','),
    budget: { totalCents: 61_200, currency: 'AZN', total: '612 ₼' },
    ledger: null,
    ...over,
  };
}

describe('buildOfflinePack', () => {
  it('builds a valid version 1 pack with ticks, links and notes', async () => {
    const p = buildOfflinePack(await input());
    expect(offlinePackV1Schema.safeParse(p).success).toBe(true);
    expect(p).toMatchObject({
      version: 1,
      tripId: 'trip1',
      userKey: KEY,
      generatedAt: NOW.toISOString(),
      trip: { startDate: '2027-01-08', endDate: '2027-01-11', nights: 3, days: 4 },
      flightHotel: { flightBought: true, hotelBooked: false, savedFlightText: '212 AZN' },
      notes: 'Pasport çantada',
    });
    // Unsafe link schemes never reach the device.
    expect(p.flightHotel.hotelUrl).toBeNull();
    expect(p.visa.checklist?.items.map((i) => i.checked)).toEqual([true, false]);
    expect(p.visa.checklist?.progress).toEqual({
      done: 1,
      total: 2,
      requiredDone: 1,
      requiredTotal: 1,
      ready: true,
    });
    // Same URL for rule and checklist source appears once.
    expect(p.links.map((l) => l.kind)).toEqual(['visaSource', 'appointment']);
    expect(p.links[1]?.provider).toBe('VFS Global');
  });

  it('never contains verification dates, offers or buy advice', async () => {
    const json = JSON.stringify(buildOfflinePack(await input()));
    for (const k of [
      'lastVerifiedAt',
      'stale',
      'freshness',
      'esim',
      'insurance',
      'tours',
      'buyAdvice',
    ])
      expect(json).not.toContain(`"${k}"`);
  });

  it('rate line: GEL → AZN with the mock table', async () => {
    const p = buildOfflinePack(await input());
    expect(p.country?.rate).toEqual({
      from: 'GEL',
      to: 'AZN',
      micros: 631_200,
      value: '0,6312',
      date: '2026-12-27',
      source: 'mock',
    });
  });

  it('no rate when the local currency is the user currency or missing from the table', async () => {
    expect(buildOfflinePack(await input({ userCurrency: 'GEL' })).country?.rate).toBeNull();
    const guide = { currency: 'XAF', currencyName: null, plugType: 'C', language: 'fr', tips: [] };
    expect(buildOfflinePack(await input({ guide })).country?.rate).toBeNull();
    expect(buildOfflinePack(await input({ rates: null })).country?.rate).toBeNull();
    expect(packRate('AZN', 'AZN', null)).toBeNull();
  });

  it('no guide, checklist or notes → those sections are empty', async () => {
    const p = buildOfflinePack(
      await input({
        guide: null,
        checklist: null,
        trip: { ...(await input()).trip, notes: '   ' },
      }),
    );
    expect(p.country).toBeNull();
    expect(p.visa.checklist).toBeNull();
    expect(p.notes).toBeNull();
  });

  it('expenses: balances and transfers by display name only, extra fields dropped', async () => {
    const ledger = {
      currency: 'AZN',
      totalCents: 41_260,
      total: 'Cəmi: 412,60 ₼ · 9 xərc',
      count: 9,
      summary: 'Siz Leyla-ya 18,40 ₼ borclusunuz',
      me: {
        balanceCents: -1840,
        balance: '−18,40 ₼',
        direction: 'owes' as const,
        participantId: 'p1',
      },
      transfers: [
        {
          from: 'Siz',
          to: 'Leyla',
          amountCents: 1840,
          amount: '18,40 ₼',
          fromId: 'p1',
          toId: 'p2',
        },
      ],
      balances: [
        {
          name: 'Leyla',
          isMe: false,
          balanceCents: 1840,
          balance: '18,40 ₼',
          direction: 'owed' as const,
          word: 'alacaqlıdır',
          participantId: 'p2',
          email: 'leyla@example.test',
        },
      ],
      expenses: [{ description: 'Şam yeməyi' }],
      history: [{ id: 's1' }],
    };
    const p = buildOfflinePack(await input({ ledger }));
    expect(offlinePackV1Schema.safeParse(p).success).toBe(true);
    const json = JSON.stringify(p.expenses);
    for (const s of ['Şam yeməyi', 'leyla@example.test', 'participantId', 'fromId', 'history'])
      expect(json).not.toContain(s);
    expect(p.expenses).toMatchObject({ count: 9, totalCents: 41_260, me: { direction: 'owes' } });
    expect(p.expenses?.transfers).toEqual([
      { from: 'Siz', to: 'Leyla', amountCents: 1840, amount: '18,40 ₼' },
    ]);
    expect(buildOfflinePack(await input()).expenses).toBeNull();
  });

  it('refuses a pack over 64 KB (never trims)', async () => {
    const tips = Array.from({ length: 30 }, (_, i) => `${i} ${'x'.repeat(2500)}`);
    const guide = { currency: 'GEL', currencyName: null, plugType: 'C', language: 'ka', tips };
    const big = await input({ guide });
    try {
      buildOfflinePack(big);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(OfflinePackError);
      expect((e as OfflinePackError).code).toBe('pack_too_large');
      expect((e as OfflinePackError).bytes).toBeGreaterThan(OFFLINE_PACK_MAX_BYTES);
    }
  });

  it('a typical pack is small, measured in UTF-8 bytes', async () => {
    const p = buildOfflinePack(await input());
    expect(packBytes(p)).toBeLessThan(5_000);
    expect(packBytes({ a: 'ə' })).toBe(JSON.stringify({ a: 'ə' }).length + 1);
  });

  it('refuses ended trips; today as the last day still works', async () => {
    const base = (await input()).trip;
    const ended = { ...base, startDate: '2026-12-20', endDate: '2026-12-26' };
    try {
      buildOfflinePack(await input({ trip: ended }));
      expect.unreachable();
    } catch (e) {
      expect((e as OfflinePackError).code).toBe('trip_ended');
    }
    const lastDay = { ...base, startDate: '2026-12-20', endDate: '2026-12-27' };
    expect(buildOfflinePack(await input({ trip: lastDay })).trip.endDate).toBe('2026-12-27');
  });

  it('has its own request limit (30 per 10 min)', () => {
    expect(REQUEST_LIMITS.offlinePack).toMatchObject({ max: 30, windowSeconds: 600 });
  });
});

describe('offline pack v2 (airport cards)', () => {
  const card = (code: string, role: 'departure' | 'transit' | 'arrival', pad = 0) => ({
    code,
    role,
    name: `${code} airport`,
    city: null,
    countryCode: 'TR',
    terminals: pad ? 'x'.repeat(pad) : null,
    cityNote: null,
    officialUrl: 'https://www.airport.example/',
    transport: [],
    transportTotal: 0,
    transit: { kind: 'unknown' as const },
  });

  it('v1 stays as it was; v2 adds the cards and the omitted flag', async () => {
    const v1 = buildOfflinePack(await input({ airports: [card('GYD', 'departure')] }));
    expect(v1.version).toBe(1);
    expect('airports' in v1).toBe(false);
    const v2 = buildOfflinePack({
      ...(await input()),
      version: 2,
      airports: [card('GYD', 'departure')],
    });
    expect(offlinePackSchema.safeParse(v2).success).toBe(true);
    expect(v2.airports.map((a) => a.code)).toEqual(['GYD']);
    expect(v2.airportsOmitted).toBe(false);
    expect(JSON.stringify(v2)).not.toMatch(/lastVerifiedAt|verifiedBy|reviewNote/);
  });

  it('keeps at most 5 cards', async () => {
    const cards = ['GYD', 'DOH', 'DXB', 'IST', 'SAW', 'TBS'].map((c) => card(c, 'transit'));
    const v2 = buildOfflinePack({ ...(await input()), version: 2, airports: cards });
    expect(v2.airports).toHaveLength(5);
    expect(v2.airportsOmitted).toBe(true);
  });

  it('drop order: second arrival, departure, first arrival, then transits (later first)', () => {
    const order = airportDropOrder([
      card('GYD', 'departure'),
      card('DOH', 'transit'),
      card('DXB', 'transit'),
      card('IST', 'arrival'),
      card('SAW', 'arrival'),
    ]);
    expect(order).toEqual([4, 0, 3, 2, 1]);
  });

  it('over 64 KB drops airport cards instead of refusing the pack', async () => {
    // Each card is ~14 KB, so only some fit; transits are kept the longest.
    const cards = [
      card('GYD', 'departure', 14_000),
      card('DOH', 'transit', 14_000),
      card('DXB', 'transit', 14_000),
      card('IST', 'arrival', 14_000),
      card('SAW', 'arrival', 14_000),
    ].map((c) => ({ ...c, terminals: (c.terminals ?? '').slice(0, 1500), cityNote: null }));
    // Make cards big through transport rows within the admin limits.
    const row = {
      kind: 'bus' as const,
      title: 't'.repeat(120),
      text: 'y'.repeat(600),
      price: null,
      durationMin: null,
      officialUrl: null,
      sourceUrl: 'https://www.airport.example/bus',
    };
    const big = cards.map((c) => ({ ...c, transport: Array.from({ length: 6 }, () => row) }));
    const tips = Array.from({ length: 12 }, () => 'z'.repeat(2500));
    const guide = { currency: 'GEL', currencyName: null, plugType: 'C', language: 'ka', tips };
    const v2 = buildOfflinePack({ ...(await input({ guide })), version: 2, airports: big });
    expect(packBytes(v2)).toBeLessThanOrEqual(OFFLINE_PACK_MAX_BYTES);
    expect(v2.airportsOmitted).toBe(true);
    const kept = v2.airports.map((a) => a.code);
    expect(kept).toContain('DOH');
    expect(kept).not.toContain('SAW');
    expect(kept.length).toBeLessThan(5);
  });

  it('still refuses (413) when the pack is too large without any card', async () => {
    const tips = Array.from({ length: 30 }, (_, i) => `${i} ${'x'.repeat(2500)}`);
    const guide = { currency: 'GEL', currencyName: null, plugType: 'C', language: 'ka', tips };
    const base = await input({ guide });
    expect(() =>
      buildOfflinePack({ ...base, version: 2, airports: [card('GYD', 'departure')] }),
    ).toThrow(OfflinePackError);
  });
});

describe('offline pack v3 (Gün-gün plan)', () => {
  const planItem = (id: string, note: string | null = null) => ({
    id,
    startTime: '10:00',
    endTime: null,
    category: 'sight' as const,
    categoryText: 'Görməli yer',
    title: `Yer ${id}`,
    place: 'Narikala',
    note,
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Narikala',
  });
  const plan = (
    items: ReturnType<typeof planItem>[],
    unplanned: ReturnType<typeof planItem>[] = [],
  ) => ({
    days: [
      {
        day: 1,
        date: '2027-01-05',
        title: 'Gün 1',
        dateText: 'çərşənbə, 5 yanvar',
        routeUrl: null,
        items,
      },
    ],
    unplanned,
  });

  it('v3 adds the plan; v1 and v2 never carry it', async () => {
    const p = plan([planItem('a', 'qeyd')], [planItem('b')]);
    const v3 = buildOfflinePack({ ...(await input()), version: 3, plan: p });
    expect(offlinePackV3Schema.safeParse(v3).success).toBe(true);
    expect(v3.plan.days[0]?.items.map((i) => i.id)).toEqual(['a']);
    expect(v3.plan.unplanned.map((i) => i.id)).toEqual(['b']);
    expect(v3.plan).toMatchObject({ notesOmitted: false, itemsOmitted: 0 });
    const v2 = buildOfflinePack({ ...(await input()), version: 2, plan: p });
    expect('plan' in v2).toBe(false);
    const v1 = buildOfflinePack({ ...(await input()), plan: p });
    expect('plan' in v1).toBe(false);
    const empty = buildOfflinePack({ ...(await input()), version: 3 });
    expect(empty.plan.days).toEqual([]);
  });

  it('over 64 KB drops notes first, then items from the end', async () => {
    const withNotes = Array.from({ length: 100 }, (_, i) => planItem(`n${i}`, 'q'.repeat(500)));
    const v3 = buildOfflinePack({ ...(await input()), version: 3, plan: plan(withNotes) });
    expect(packBytes(v3)).toBeLessThanOrEqual(OFFLINE_PACK_MAX_BYTES);
    expect(v3.plan.notesOmitted).toBe(true);
    expect(v3.plan.itemsOmitted).toBe(0);
    const huge = Array.from({ length: 300 }, (_, i) => ({
      ...planItem(`h${i}`),
      title: 't'.repeat(80),
      place: 'p'.repeat(160),
    }));
    const big = buildOfflinePack({
      ...(await input()),
      version: 3,
      plan: plan(huge.slice(0, 200), huge.slice(200)),
    });
    expect(packBytes(big)).toBeLessThanOrEqual(OFFLINE_PACK_MAX_BYTES);
    expect(big.plan.itemsOmitted).toBeGreaterThan(0);
    // Plansız goes before the days.
    expect(big.plan.unplanned).toHaveLength(Math.max(0, 300 - big.plan.itemsOmitted - 200));
  });
});
