import { describe, expect, it } from 'vitest';
import { ApiError } from './api-core';
import {
  FOREGROUND_MAX,
  INDEX_KEY,
  PACK_CHUNK,
  PACK_PREFIX,
  PackSaveError,
  checkUser,
  cleanupPacks,
  formatPackSize,
  isValidPack,
  listPacks,
  loadPack,
  needsRefresh,
  packAge,
  packCountdown,
  packRemovalDate,
  refreshDuePacks,
  refreshPack,
  removePack,
  savePack,
  startMode,
  utf8Bytes,
  wipePacks,
  type OfflinePack,
  type PackStore,
} from './offline-pack';

function memoryStore(opts: { failAfter?: number } = {}) {
  const map = new Map<string, string>();
  let writes = 0;
  const store: PackStore & { map: Map<string, string> } = {
    map,
    get: async (k) => map.get(k) ?? null,
    set: async (k, v) => {
      writes++;
      if (opts.failAfter !== undefined && writes > opts.failAfter) throw new Error('disk full');
      if (v.length > 2048) throw new Error('value too large for SecureStore');
      map.set(k, v);
    },
    remove: async (k) => {
      map.delete(k);
    },
  };
  return store;
}

const KEY_A = 'a'.repeat(64);
const KEY_B = 'b'.repeat(64);

function pack(
  over: Partial<OfflinePack> = {},
  trip: Partial<OfflinePack['trip']> = {},
): OfflinePack {
  return {
    version: 1,
    tripId: 'trip1',
    userKey: KEY_A,
    generatedAt: '2026-12-27T10:05:00.000Z',
    locale: 'az',
    trip: {
      destinationCode: 'GE',
      name: 'Gürcüstan',
      flag: '🇬🇪',
      originAirport: 'GYD',
      startDate: '2027-01-08',
      endDate: '2027-01-11',
      nights: 3,
      days: 4,
      travelers: 2,
      display: { range: '8–11 yan', nights: '3 gecə', travelers: '2 nəfər' },
      ...trip,
    },
    flightHotel: {
      savedFlightText: '212 ₼',
      savedHotelText: null,
      flightBought: true,
      hotelBooked: false,
      flightUrl: 'https://site.test/go?k=flight',
      hotelUrl: null,
    },
    visa: {
      type: 'visa_free',
      visaFree: true,
      maxStayDays: 365,
      maxStayText: '365 günə qədər',
      notes: null,
      altEntry: null,
      checklist: {
        items: [{ id: 'i1', label: 'Pasport', description: null, required: true, checked: true }],
        progress: { done: 1, total: 1, requiredDone: 1, requiredTotal: 1, ready: true },
      },
    },
    links: [{ kind: 'visaSource', url: 'https://geoconsul.gov.ge', provider: null }],
    country: null,
    budget: { totalCents: 61_200, currency: 'AZN', total: '612 ₼' },
    expenses: null,
    notes: 'Pasport çantada',
    ...over,
  };
}

const packKeys = (s: { map: Map<string, string> }) =>
  [...s.map.keys()].filter((k) => k.startsWith(PACK_PREFIX));

describe('offline pack storage', () => {
  it('stores a pack in chunks under offlinePack. only, and reads it back', async () => {
    const s = memoryStore();
    const big = pack({ notes: 'ə'.repeat(1000), country: null });
    const entry = await savePack(s, big);
    expect(entry).toMatchObject({ tripId: 'trip1', title: 'Gürcüstan', gen: 1 });
    expect(entry.bytes).toBe(utf8Bytes(JSON.stringify(big)));
    expect(entry.chunks).toBe(Math.ceil(JSON.stringify(big).length / PACK_CHUNK));
    expect(entry.chunks).toBeGreaterThan(1);
    expect([...s.map.keys()].every((k) => k.startsWith(PACK_PREFIX))).toBe(true);
    expect([...s.map.values()].every((v) => v.length <= PACK_CHUNK || v.startsWith('{'))).toBe(
      true,
    );
    expect(await loadPack(s, 'trip1')).toEqual(big);
    expect((await listPacks(s)).map((p) => p.tripId)).toEqual(['trip1']);
  });

  it('a new save swaps the entry and deletes the old chunks', async () => {
    const s = memoryStore();
    await savePack(s, pack());
    const before = packKeys(s);
    const e2 = await savePack(s, pack({ generatedAt: '2026-12-28T10:00:00.000Z' }));
    expect(e2.gen).toBe(2);
    const after = packKeys(s);
    expect(after.some((k) => before.includes(k) && k !== INDEX_KEY)).toBe(false);
    expect((await loadPack(s, 'trip1'))?.generatedAt).toBe('2026-12-28T10:00:00.000Z');
  });

  it('a failed write keeps the old pack and leaves no partial chunks', async () => {
    const ok = memoryStore();
    await savePack(ok, pack());
    const keysBefore = packKeys(ok);
    const failing: PackStore = { ...ok, set: async () => Promise.reject(new Error('full')) };
    await expect(
      savePack(failing, pack({ generatedAt: '2026-12-29T00:00:00.000Z' })),
    ).rejects.toMatchObject({ code: 'storage_error' });
    expect(packKeys(ok)).toEqual(keysBefore);
    expect((await loadPack(ok, 'trip1'))?.generatedAt).toBe('2026-12-27T10:05:00.000Z');
  });

  it('refuses invalid packs and packs over 64 KB', async () => {
    const s = memoryStore();
    await expect(savePack(s, { version: 3 })).rejects.toBeInstanceOf(PackSaveError);
    await expect(savePack(s, pack({ notes: 'x'.repeat(70_000) }))).rejects.toMatchObject({
      code: 'pack_too_large',
    });
    expect(packKeys(s)).toEqual([]);
  });

  it('a corrupted chunk or unknown version removes the pack', async () => {
    const s = memoryStore();
    await savePack(s, pack());
    const chunk = packKeys(s).find((k) => k.endsWith('.1.0')) ?? '';
    s.map.set(chunk, '{"version":9');
    expect(await loadPack(s, 'trip1')).toBeNull();
    expect(packKeys(s)).toEqual([INDEX_KEY]);
    expect(await listPacks(s)).toEqual([]);
    s.map.set(INDEX_KEY, 'not json');
    expect(await listPacks(s)).toEqual([]);
  });

  it('validates the pack shape', () => {
    expect(isValidPack(pack())).toBe(true);
    expect(isValidPack({ ...pack(), version: 3 })).toBe(false);
    // v2 needs the airport list; v1 must not carry one.
    expect(isValidPack({ ...pack(), version: 2 })).toBe(false);
    expect(isValidPack({ ...pack(), version: 2, airports: [], airportsOmitted: false })).toBe(true);
    expect(isValidPack({ ...pack(), airports: [] })).toBe(false);
    expect(
      isValidPack({
        ...pack(),
        version: 2,
        airportsOmitted: true,
        airports: [
          {
            code: 'IST',
            role: 'transit',
            name: 'İstanbul',
            city: null,
            countryCode: 'TR',
            terminals: null,
            cityNote: null,
            officialUrl: null,
            transport: [],
            transportTotal: 0,
            transit: { kind: 'unknown' },
          },
        ],
      }),
    ).toBe(true);
    // v3 adds the day plan; v1 / v2 must not carry one.
    const plan = {
      days: [
        {
          day: 1,
          date: '2027-01-05',
          title: 'Gün 1',
          dateText: '5 yanvar, çərşənbə',
          routeUrl: null,
          items: [
            {
              id: 'i1',
              startTime: '10:00',
              endTime: null,
              category: 'sight',
              categoryText: 'Görməli yer',
              title: 'Narikala',
              place: null,
              note: null,
              mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Narikala',
            },
          ],
        },
      ],
      unplanned: [],
      notesOmitted: false,
      itemsOmitted: 0,
    };
    const v3 = { ...pack(), version: 3, airports: [], airportsOmitted: false, plan };
    expect(isValidPack(v3)).toBe(true);
    expect(isValidPack({ ...v3, plan: undefined })).toBe(false);
    expect(isValidPack({ ...v3, version: 2 })).toBe(false);
    const badTime = { ...plan.days[0], items: [{ ...plan.days[0]?.items[0], startTime: '9am' }] };
    expect(isValidPack({ ...v3, plan: { ...plan, days: [badTime] } })).toBe(false);
    const badUrl = {
      ...plan.days[0],
      items: [{ ...plan.days[0]?.items[0], mapsUrl: 'javascript:x' }],
    };
    expect(isValidPack({ ...v3, plan: { ...plan, days: [badUrl] } })).toBe(false);
    expect(isValidPack({ ...pack(), tripId: '../x' })).toBe(false);
    expect(isValidPack({ ...pack(), userKey: 'user-123' })).toBe(false);
    expect(isValidPack({ ...pack(), trip: { ...pack().trip, startDate: 'soon' } })).toBe(false);
    expect(isValidPack(null)).toBe(false);
  });
});

describe('removal', () => {
  it('removePack (manual / trip deleted) and wipePacks (sign-out, account deletion)', async () => {
    const s = memoryStore();
    await savePack(s, pack());
    await savePack(s, pack({ tripId: 'trip2' }));
    expect(await removePack(s, 'trip1')).toBe(true);
    expect((await listPacks(s)).map((p) => p.tripId)).toEqual(['trip2']);
    await wipePacks(s);
    expect(packKeys(s)).toEqual([]);
  });

  it('a different account on the phone wipes all packs', async () => {
    const s = memoryStore();
    await savePack(s, pack());
    expect(await checkUser(s, KEY_A)).toBe(false);
    expect(packKeys(s).length).toBeGreaterThan(0);
    expect(await checkUser(s, KEY_B)).toBe(true);
    expect(packKeys(s)).toEqual([]);
    // Saving another account's pack also wipes the old account's packs first.
    await savePack(s, pack({ tripId: 'old' }));
    await savePack(s, pack({ tripId: 'new', userKey: KEY_B }));
    expect((await listPacks(s)).map((p) => p.tripId)).toEqual(['new']);
  });

  it('removes packs 7 days after the trip ends', async () => {
    const s = memoryStore();
    await savePack(s, pack({}, { endDate: '2027-01-11' }));
    expect(packRemovalDate('2027-01-11')).toBe('2027-01-18');
    expect(await cleanupPacks(s, '2027-01-17')).toEqual([]);
    expect(await cleanupPacks(s, '2027-01-18')).toEqual(['trip1']);
    expect(packKeys(s)).toEqual([INDEX_KEY]);
  });

  it('a refresh answered 404 removes the pack; 401 wipes everything', async () => {
    const s = memoryStore();
    await savePack(s, pack());
    await savePack(s, pack({ tripId: 'trip2' }));
    const notFound = async () => Promise.reject(new ApiError('not_found', 404));
    expect(await refreshPack(s, 'trip1', notFound)).toBe('removed');
    expect((await listPacks(s)).map((p) => p.tripId)).toEqual(['trip2']);
    const gone = async () => Promise.reject(new ApiError('unauthorized', 401));
    expect(await refreshPack(s, 'trip2', gone)).toBe('signedOut');
    expect(packKeys(s)).toEqual([]);
  });
});

describe('freshness and refresh rules', () => {
  const at = (iso: string) => new Date(iso);

  it('stale after 72 h, fresh before', () => {
    const g = '2026-12-27T10:00:00.000Z';
    expect(packAge(g, at('2026-12-30T09:59:00Z')).state).toBe('fresh');
    expect(packAge(g, at('2026-12-30T10:00:00Z')).state).toBe('fresh');
    const old = packAge(g, at('2026-12-30T10:01:00Z'));
    expect(old.state).toBe('stale');
    expect(old.days).toBe(3);
  });

  it('countdown from the pack dates and the device date', () => {
    expect(packCountdown('2027-01-08', '2027-01-11', '2026-12-27')).toEqual({
      kind: 'upcoming',
      days: 12,
    });
    expect(packCountdown('2027-01-08', '2027-01-11', '2027-01-08')).toEqual({ kind: 'today' });
    expect(packCountdown('2027-01-08', '2027-01-11', '2027-01-11')).toEqual({ kind: 'ongoing' });
    expect(packCountdown('2027-01-08', '2027-01-11', '2027-01-12')).toEqual({ kind: 'ended' });
  });

  it('open: at most every 15 min; foreground: older than 6 h; edit: always', () => {
    const e = { generatedAt: '2026-12-27T10:00:00.000Z', endDate: '2027-01-11' };
    expect(needsRefresh(e, at('2026-12-27T10:14:00Z'), 'open')).toBe(false);
    expect(needsRefresh(e, at('2026-12-27T10:15:00Z'), 'open')).toBe(true);
    // A failed attempt 5 min ago blocks another one.
    const attempt = at('2026-12-27T10:20:00Z').getTime();
    expect(needsRefresh(e, at('2026-12-27T10:25:00Z'), 'open', attempt)).toBe(false);
    expect(needsRefresh(e, at('2026-12-27T15:59:00Z'), 'foreground')).toBe(false);
    expect(needsRefresh(e, at('2026-12-27T16:00:00Z'), 'foreground')).toBe(true);
    expect(needsRefresh(e, at('2026-12-27T10:01:00Z'), 'edit')).toBe(true);
    // Ended trips are not refreshed (the server answers 409).
    expect(needsRefresh({ ...e, endDate: '2026-12-20' }, at('2026-12-28T10:00:00'), 'edit')).toBe(
      false,
    );
  });

  it('foreground refresh: oldest first, at most 5, a failure keeps the old pack and time', async () => {
    const s = memoryStore();
    for (let i = 0; i < 7; i++)
      await savePack(s, pack({ tripId: `t${i}`, generatedAt: `2026-12-2${i}T00:00:00.000Z` }));
    const asked: string[] = [];
    const failing = async (id: string) => {
      asked.push(id);
      throw new ApiError('network', 0);
    };
    const now = new Date('2026-12-29T12:00:00Z');
    const r = await refreshDuePacks(s, failing, now);
    expect(asked).toEqual(['t0', 't1', 't2', 't3', 't4']);
    expect(asked).toHaveLength(FOREGROUND_MAX);
    expect([...r.values()].every((v) => v === 'failed')).toBe(true);
    expect((await loadPack(s, 't0'))?.generatedAt).toBe('2026-12-20T00:00:00.000Z');

    const fresh = async (id: string) => pack({ tripId: id, generatedAt: now.toISOString() });
    expect(await refreshPack(s, 't0', fresh)).toBe('saved');
    expect((await loadPack(s, 't0'))?.generatedAt).toBe(now.toISOString());
    expect(
      await refreshPack(s, 't1', async () => Promise.reject(new ApiError('trip_ended', 409))),
    ).toBe('ended');
    expect(await loadPack(s, 't1')).not.toBeNull();
  });

  it('formats the size in KB', () => {
    expect(formatPackSize('en', 18_400)).toMatch(/^18\s?kB$/i);
    expect(formatPackSize('az', 10)).toMatch(/^1\s?\S+$/);
  });
});

describe('offline start mode (session)', () => {
  const net = new ApiError('network', 0);
  it('network failure on config or me → offline on a phone (not signed out)', () => {
    expect(startMode({ configError: net, meError: null, packsSupported: true })).toBe('offline');
    expect(startMode({ configError: null, meError: net, packsSupported: true })).toBe('offline');
    expect(startMode({ configError: net, meError: null, packsSupported: false })).toBe('error');
  });
  it('401 from me → signed out (packs are wiped); other errors stay errors', () => {
    expect(
      startMode({
        configError: null,
        meError: new ApiError('unauthorized', 401),
        packsSupported: true,
      }),
    ).toBe('signedOut');
    expect(
      startMode({ configError: new ApiError('x', 500), meError: null, packsSupported: true }),
    ).toBe('error');
    expect(
      startMode({ configError: null, meError: new ApiError('x', 503), packsSupported: true }),
    ).toBe('error');
    expect(startMode({ configError: null, meError: null, packsSupported: true })).toBe('online');
  });
});
