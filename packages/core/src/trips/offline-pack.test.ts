import { describe, expect, it } from 'vitest';
import { MockCurrencyRateProvider } from '../travel/currency';
import { REQUEST_LIMITS } from '../cache/request-limit';
import {
  OFFLINE_PACK_MAX_BYTES,
  OfflinePackError,
  buildOfflinePack,
  offlinePackSchema,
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
    expect(offlinePackSchema.safeParse(p).success).toBe(true);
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
    expect(offlinePackSchema.safeParse(p).success).toBe(true);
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
