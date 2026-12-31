/**
 * Offline trip packs on the phone: storage, validity, freshness and refresh rules.
 * No React Native imports, so it is unit-tested in Node with a memory store; the app plugs in
 * SecureStore (`offline-store.ts`). Packs are read-only copies: nothing is ever queued.
 */
import { ApiError, type AirportCard } from './api-core';

export const OFFLINE_PACK_VERSION = 3;
/** Versions this app can read (v1 / v2 packs saved by an older app build stay readable). */
export const OFFLINE_PACK_VERSIONS: readonly number[] = [1, 2, 3];
/** Every key this feature writes starts with this. */
export const PACK_PREFIX = 'offlinePack.';
export const INDEX_KEY = `${PACK_PREFIX}index`;
/** SecureStore values should stay under ~2 KB, so packs are split like the session. */
export const PACK_CHUNK = 1800;
/** Same cap as the server: a pack over 64 KB is never stored. */
export const PACK_MAX_BYTES = 65_536;
/** "May be out of date" after 72 h (owner decision 2026-12-27). */
export const PACK_STALE_HOURS = 72;
/** Removed 7 days after the trip's last day (owner decision 2026-12-27). */
export const PACK_KEEP_DAYS = 7;
/** Opening the trip screen online refreshes a pack at most this often. */
export const OPEN_REFRESH_MINUTES = 15;
/** App start / foreground refreshes packs older than this, at most `FOREGROUND_MAX` per run. */
export const FOREGROUND_REFRESH_HOURS = 6;
export const FOREGROUND_MAX = 5;

export interface PackStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

type Direction = 'owes' | 'owed' | 'settled';
export type PackLinkKind = 'visaSource' | 'evisa' | 'checklistSource' | 'appointment';

/** One read-only plan item in a v3 pack. */
export interface PackPlanItem {
  id: string;
  startTime: string | null;
  endTime: string | null;
  category: 'sight' | 'food' | 'transport' | 'stay' | 'other';
  categoryText: string;
  title: string;
  place: string | null;
  note: string | null;
  mapsUrl: string;
}

/** Gün-gün plan in a v3 pack. */
export interface PackPlan {
  days: {
    day: number;
    date: string;
    title: string;
    dateText: string;
    routeUrl: string | null;
    items: PackPlanItem[];
  }[];
  unplanned: PackPlanItem[];
  notesOmitted: boolean;
  itemsOmitted: number;
}

/** Mirror of the server's `offlinePackSchema` (packages/core/src/trips/offline-pack.ts). */
export interface OfflinePack {
  /** 2 adds the airport cards, 3 the day plan; a v1 pack (older save) has neither. */
  version: 1 | 2 | 3;
  plan?: PackPlan;
  airports?: AirportCard[];
  /** True when cards were left out to stay under 64 KB. */
  airportsOmitted?: boolean;
  tripId: string;
  userKey: string;
  generatedAt: string;
  locale: 'az' | 'en' | 'ru' | 'tr';
  trip: {
    destinationCode: string;
    name: string;
    flag: string;
    originAirport: string;
    startDate: string;
    endDate: string;
    nights: number;
    days: number;
    travelers: number;
    display: { range: string; nights: string; travelers: string };
  };
  flightHotel: {
    savedFlightText: string | null;
    savedHotelText: string | null;
    flightBought: boolean;
    hotelBooked: boolean;
    flightUrl: string | null;
    hotelUrl: string | null;
  };
  visa: {
    type: 'visa_free' | 'visa_on_arrival' | 'evisa' | 'eta' | 'visa_required' | null;
    visaFree: boolean;
    maxStayDays: number | null;
    maxStayText: string | null;
    notes: string | null;
    altEntry: { visas: string[]; maxStayText: string | null; conditions: string | null } | null;
    checklist: {
      items: {
        id: string;
        label: string;
        description: string | null;
        required: boolean;
        checked: boolean;
      }[];
      progress: {
        done: number;
        total: number;
        requiredDone: number;
        requiredTotal: number;
        ready: boolean;
      };
    } | null;
  };
  links: { kind: PackLinkKind; url: string; provider: string | null }[];
  country: {
    currency: string;
    currencyName: string | null;
    rate: {
      from: string;
      to: string;
      micros: number;
      value: string;
      date: string;
      source: string;
    } | null;
    plugType: string;
    language: string;
    tips: string[];
  } | null;
  budget: { totalCents: number; currency: string; total: string } | null;
  expenses: {
    currency: string;
    totalCents: number;
    total: string;
    count: number;
    summary: string;
    me: { balanceCents: number; balance: string; direction: Direction } | null;
    transfers: { from: string; to: string; amountCents: number; amount: string }[];
    balances: {
      name: string;
      isMe: boolean;
      balanceCents: number;
      balance: string;
      direction: Direction;
      word: string;
    }[];
  } | null;
  notes: string | null;
}

/** What the index keeps per pack (enough for lists without reading the pack). */
export interface PackEntry {
  tripId: string;
  title: string;
  flag: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  bytes: number;
  locale: string;
  version: number;
  /** Chunk set generation: a new save writes a new set, then swaps the entry. */
  gen: number;
  chunks: number;
}

interface PackIndex {
  /** SHA-256 of the account id the packs belong to (from the server, never the raw id). */
  userKey: string | null;
  packs: PackEntry[];
}

// ---------- validation ----------

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const strOrNull = (v: unknown) => v === null || isStr(v);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const TIME = /^\d{2}:\d{2}$/;
const timeOrNull = (v: unknown) => v === null || (isStr(v) && TIME.test(v));
const isPlanItem = (i: unknown) =>
  isObj(i) &&
  isStr(i.id) &&
  isStr(i.title) &&
  isStr(i.categoryText) &&
  isStr(i.category) &&
  timeOrNull(i.startTime) &&
  timeOrNull(i.endTime) &&
  strOrNull(i.place) &&
  strOrNull(i.note) &&
  isStr(i.mapsUrl) &&
  /^https:\/\//.test(i.mapsUrl);

function isValidPlan(p: unknown): p is PackPlan {
  if (!isObj(p) || !Array.isArray(p.days) || !Array.isArray(p.unplanned)) return false;
  if (!isBool(p.notesOmitted) || !isNum(p.itemsOmitted)) return false;
  const okDay = (d: unknown) =>
    isObj(d) &&
    isNum(d.day) &&
    isStr(d.date) &&
    DAY.test(d.date) &&
    isStr(d.title) &&
    isStr(d.dateText) &&
    strOrNull(d.routeUrl) &&
    Array.isArray(d.items) &&
    d.items.every(isPlanItem);
  return p.days.every(okDay) && p.unplanned.every(isPlanItem);
}

/** Version + shape check; anything else is treated as corrupt (and removed). */
export function isValidPack(v: unknown): v is OfflinePack {
  if (!isObj(v) || !OFFLINE_PACK_VERSIONS.includes(Number(v.version))) return false;
  if (v.version === 3) {
    if (!isValidPlan(v.plan)) return false;
  } else if ('plan' in v) return false;
  if (v.version === 2 || v.version === 3) {
    if (!Array.isArray(v.airports) || v.airports.length > 5) return false;
    if (!isBool(v.airportsOmitted)) return false;
    const okCard = (a: unknown) =>
      isObj(a) &&
      isStr(a.code) &&
      /^[A-Z]{3}$/.test(a.code) &&
      isStr(a.name) &&
      Array.isArray(a.transport) &&
      isObj(a.transit) &&
      isStr(a.transit.kind);
    if (!v.airports.every(okCard)) return false;
  } else if ('airports' in v) return false;
  if (!isStr(v.tripId) || !ID.test(v.tripId)) return false;
  if (!isStr(v.userKey) || !HEX64.test(v.userKey)) return false;
  if (!isStr(v.generatedAt) || Number.isNaN(Date.parse(v.generatedAt))) return false;
  if (!['az', 'en', 'ru', 'tr'].includes(String(v.locale))) return false;
  const t = v.trip;
  if (!isObj(t) || !isStr(t.name) || !isStr(t.flag) || !isStr(t.originAirport)) return false;
  if (!isStr(t.startDate) || !DAY.test(t.startDate)) return false;
  if (!isStr(t.endDate) || !DAY.test(t.endDate)) return false;
  if (!isNum(t.nights) || !isNum(t.days) || !isNum(t.travelers)) return false;
  if (!isObj(t.display) || !isStr(t.display.range)) return false;
  const f = v.flightHotel;
  if (!isObj(f) || !isBool(f.flightBought) || !isBool(f.hotelBooked)) return false;
  if (!strOrNull(f.flightUrl) || !strOrNull(f.hotelUrl)) return false;
  const visa = v.visa;
  if (!isObj(visa) || !isBool(visa.visaFree)) return false;
  if (visa.checklist !== null) {
    const c = visa.checklist;
    if (!isObj(c) || !Array.isArray(c.items) || !isObj(c.progress)) return false;
    if (!c.items.every((i) => isObj(i) && isStr(i.id) && isStr(i.label) && isBool(i.checked)))
      return false;
  }
  if (!Array.isArray(v.links) || !v.links.every((l) => isObj(l) && isStr(l.url))) return false;
  if (v.country !== null && !(isObj(v.country) && Array.isArray(v.country.tips))) return false;
  if (v.budget !== null && !(isObj(v.budget) && isStr(v.budget.total))) return false;
  if (v.expenses !== null) {
    const e = v.expenses;
    if (!isObj(e) || !Array.isArray(e.transfers) || !Array.isArray(e.balances)) return false;
  }
  return strOrNull(v.notes);
}

// ---------- sizes, dates ----------

/** UTF-8 length of a string (no TextEncoder needed). */
export function utf8Bytes(s: string): number {
  let n = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

/** "18 KB" / "18 КБ" (at least 1 KB): Intl unit names where the engine has them. */
export function formatPackSize(locale: string, bytes: number): string {
  const kb = Math.max(1, Math.round(bytes / 1024));
  try {
    return new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilobyte' }).format(kb);
  } catch {
    return `${kb} KB`;
  }
}

/** A calendar day (YYYY-MM-DD) as local noon, so formatting never shifts it by a time zone. */
export const dayAsLocalNoon = (iso: string) => `${iso}T12:00:00`;

/** YYYY-MM-DD plus `days` (UTC calendar arithmetic). */
export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The day a pack is removed from the phone: 7 days after the trip ends. */
export const packRemovalDate = (endDate: string) => addDaysIso(endDate, PACK_KEEP_DAYS);

export type PackCountdown =
  { kind: 'upcoming'; days: number } | { kind: 'today' } | { kind: 'ongoing' } | { kind: 'ended' };

/** Countdown from the pack's dates and the device's date (never stored text). */
export function packCountdown(startDate: string, endDate: string, today: string): PackCountdown {
  if (today < startDate) {
    const days = Math.round(
      (Date.parse(`${startDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
    );
    return { kind: 'upcoming', days };
  }
  if (today === startDate) return { kind: 'today' };
  if (today <= endDate) return { kind: 'ongoing' };
  return { kind: 'ended' };
}

/** Age of the device copy: stale after 72 h ("Son yenilənmə" is shown either way). */
export function packAge(
  generatedAt: string,
  now: Date,
): { state: 'fresh' | 'stale'; hours: number; days: number } {
  const hours = Math.max(0, (now.getTime() - Date.parse(generatedAt)) / 3_600_000);
  return {
    state: hours > PACK_STALE_HOURS ? 'stale' : 'fresh',
    hours,
    days: Math.floor(hours / 24),
  };
}

export type RefreshTrigger = 'open' | 'foreground' | 'edit';

/**
 * Whether a saved pack should be fetched again: opening the trip screen at most every 15 min
 * (counting the last attempt too, so a failing network is not hammered), app start /
 * foreground for packs older than 6 h, and always after an edit. Ended trips are not refreshed.
 */
export function needsRefresh(
  entry: Pick<PackEntry, 'generatedAt' | 'endDate'>,
  now: Date,
  trigger: RefreshTrigger,
  lastAttemptAt?: number,
): boolean {
  if (entry.endDate < localDay(now)) return false;
  if (trigger === 'edit') return true;
  const minutes = trigger === 'open' ? OPEN_REFRESH_MINUTES : FOREGROUND_REFRESH_HOURS * 60;
  const since = (t: number) => (now.getTime() - t) / 60_000;
  if (since(Date.parse(entry.generatedAt)) < minutes) return false;
  return lastAttemptAt === undefined || since(lastAttemptAt) >= minutes;
}

/** The device's local date as YYYY-MM-DD. */
export function localDay(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

// ---------- start mode ----------

export const isNetworkError = (e: unknown) => e instanceof ApiError && e.status === 0;
export const isSignedOutError = (e: unknown) => e instanceof ApiError && e.status === 401;

/**
 * How the app starts: `offline` when the network failed (config or me) on a device that keeps
 * packs (the session is then not shown as signed out), `signedOut` when the server said there
 * is no session (packs are wiped), `error` for other failures, else `online`.
 */
export function startMode(r: {
  configError: unknown;
  meError: unknown;
  /** False on web builds (feature hidden). */
  packsSupported: boolean;
}): 'online' | 'offline' | 'signedOut' | 'error' {
  const net = isNetworkError(r.configError) || isNetworkError(r.meError);
  if (net) return r.packsSupported ? 'offline' : 'error';
  if (r.configError) return 'error';
  if (isSignedOutError(r.meError)) return 'signedOut';
  return r.meError ? 'error' : 'online';
}

// ---------- storage ----------

const chunkKey = (tripId: string, gen: number, i: number | 'n') =>
  `${PACK_PREFIX}${tripId}.${gen}.${i}`;

const locks = new WeakMap<PackStore, Promise<unknown>>();
/** One storage operation at a time per store (refreshes and saves must not race the index). */
function locked<T>(store: PackStore, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(store) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  locks.set(
    store,
    next.catch(() => undefined),
  );
  return next;
}

async function readIndex(store: PackStore): Promise<PackIndex> {
  const raw = await store.get(INDEX_KEY).catch(() => null);
  if (!raw) return { userKey: null, packs: [] };
  try {
    const v = JSON.parse(raw) as unknown;
    if (!isObj(v) || !Array.isArray(v.packs)) return { userKey: null, packs: [] };
    const packs = v.packs.filter(
      (p): p is PackEntry =>
        isObj(p) &&
        isStr(p.tripId) &&
        ID.test(p.tripId) &&
        isNum(p.gen) &&
        isNum(p.chunks) &&
        isStr(p.generatedAt) &&
        isStr(p.endDate),
    );
    return { userKey: isStr(v.userKey) ? v.userKey : null, packs };
  } catch {
    return { userKey: null, packs: [] };
  }
}

const writeIndex = (store: PackStore, index: PackIndex) =>
  store.set(INDEX_KEY, JSON.stringify(index));

async function removeChunks(store: PackStore, tripId: string, gen: number, chunks: number) {
  for (let i = 0; i < chunks; i++) await store.remove(chunkKey(tripId, gen, i)).catch(() => {});
  await store.remove(chunkKey(tripId, gen, 'n')).catch(() => {});
}

async function wipeIndex(store: PackStore, index: PackIndex) {
  for (const p of index.packs) await removeChunks(store, p.tripId, p.gen, p.chunks);
  await store.remove(INDEX_KEY).catch(() => {});
}

export class PackSaveError extends Error {
  constructor(readonly code: 'invalid_pack' | 'pack_too_large' | 'storage_error') {
    super(code);
    this.name = 'PackSaveError';
  }
}

/**
 * Stores a pack: validates it, writes a new chunk set, swaps the index entry, then deletes the
 * old chunks (a failed write removes its partial chunks and keeps the old pack). A pack of a
 * different account wipes all packs first.
 */
export function savePack(store: PackStore, raw: unknown): Promise<PackEntry> {
  return locked(store, async () => {
    if (!isValidPack(raw)) throw new PackSaveError('invalid_pack');
    const json = JSON.stringify(raw);
    const bytes = utf8Bytes(json);
    if (bytes > PACK_MAX_BYTES) throw new PackSaveError('pack_too_large');
    let index = await readIndex(store);
    if (index.userKey && index.userKey !== raw.userKey) {
      await wipeIndex(store, index);
      index = { userKey: null, packs: [] };
    }
    const old = index.packs.find((p) => p.tripId === raw.tripId);
    const gen = (old?.gen ?? 0) + 1;
    const chunks = Math.ceil(json.length / PACK_CHUNK);
    try {
      for (let i = 0; i < chunks; i++)
        await store.set(
          chunkKey(raw.tripId, gen, i),
          json.slice(i * PACK_CHUNK, (i + 1) * PACK_CHUNK),
        );
      await store.set(chunkKey(raw.tripId, gen, 'n'), String(chunks));
      const entry: PackEntry = {
        tripId: raw.tripId,
        title: raw.trip.name,
        flag: raw.trip.flag,
        startDate: raw.trip.startDate,
        endDate: raw.trip.endDate,
        generatedAt: raw.generatedAt,
        bytes,
        locale: raw.locale,
        version: raw.version,
        gen,
        chunks,
      };
      await writeIndex(store, {
        userKey: raw.userKey,
        packs: [...index.packs.filter((p) => p.tripId !== raw.tripId), entry],
      });
      if (old) await removeChunks(store, old.tripId, old.gen, old.chunks);
      return entry;
    } catch {
      await removeChunks(store, raw.tripId, gen, chunks);
      throw new PackSaveError('storage_error');
    }
  });
}

/** The saved packs (from the index), soonest trip first. */
export async function listPacks(store: PackStore): Promise<PackEntry[]> {
  const { packs } = await readIndex(store);
  return [...packs].sort((a, b) => a.startDate.localeCompare(b.startDate));
}

async function removeLocked(store: PackStore, tripId: string) {
  const index = await readIndex(store);
  const entry = index.packs.find((p) => p.tripId === tripId);
  if (!entry) return false;
  await writeIndex(store, { ...index, packs: index.packs.filter((p) => p.tripId !== tripId) });
  await removeChunks(store, entry.tripId, entry.gen, entry.chunks);
  return true;
}

export const removePack = (store: PackStore, tripId: string) =>
  locked(store, () => removeLocked(store, tripId));

/** Reads one pack; a missing chunk, bad JSON or unknown version removes it and returns null. */
export function loadPack(store: PackStore, tripId: string): Promise<OfflinePack | null> {
  return locked(store, async () => {
    const index = await readIndex(store);
    const entry = index.packs.find((p) => p.tripId === tripId);
    if (!entry) return null;
    const parts: string[] = [];
    for (let i = 0; i < entry.chunks; i++) {
      const part = await store.get(chunkKey(tripId, entry.gen, i)).catch(() => null);
      if (part === null) {
        await removeLocked(store, tripId);
        return null;
      }
      parts.push(part);
    }
    try {
      const v = JSON.parse(parts.join('')) as unknown;
      if (isValidPack(v) && v.tripId === tripId && v.userKey === index.userKey) return v;
    } catch {
      /* corrupt */
    }
    await removeLocked(store, tripId);
    return null;
  });
}

/** Removes every pack (sign-out, account deletion, another account on this phone). */
export const wipePacks = (store: PackStore) =>
  locked(store, async () => wipeIndex(store, await readIndex(store)));

/** After sign-in: packs of another account are wiped. Returns true when it wiped. */
export function checkUser(store: PackStore, userKey: string): Promise<boolean> {
  return locked(store, async () => {
    const index = await readIndex(store);
    if (!index.userKey || index.userKey === userKey) return false;
    await wipeIndex(store, index);
    return true;
  });
}

/** Removes packs whose trip ended 7 or more days ago (app start). Returns removed trip ids. */
export function cleanupPacks(store: PackStore, today: string): Promise<string[]> {
  return locked(store, async () => {
    const index = await readIndex(store);
    const gone = index.packs.filter((p) => today >= packRemovalDate(p.endDate));
    for (const p of gone) await removeLocked(store, p.tripId);
    return gone.map((p) => p.tripId);
  });
}

export type RefreshResult =
  | 'saved'
  | 'removed' // trip deleted or not this user's (404)
  | 'signedOut' // 401: the session is gone, all packs wiped
  | 'ended' // 409: the trip ended, the pack stays until cleanup
  | 'tooLarge'
  | 'failed'; // network or storage: the old pack and its time stay

/** Fetches and stores one pack; failures keep the old pack. */
export async function refreshPack(
  store: PackStore,
  tripId: string,
  fetchPack: (tripId: string) => Promise<unknown>,
): Promise<RefreshResult> {
  let raw: unknown;
  try {
    raw = await fetchPack(tripId);
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 404) return (await removePack(store, tripId), 'removed');
      if (e.status === 401) return (await wipePacks(store), 'signedOut');
      if (e.status === 409) return 'ended';
      if (e.status === 413) return 'tooLarge';
    }
    return 'failed';
  }
  try {
    await savePack(store, raw);
    return 'saved';
  } catch (e) {
    return e instanceof PackSaveError && e.code === 'pack_too_large' ? 'tooLarge' : 'failed';
  }
}

/**
 * App start / foreground: refreshes the oldest packs older than 6 h, one after another, at
 * most 5 per run. Stops early when the session is gone. Returns the results per trip.
 */
export async function refreshDuePacks(
  store: PackStore,
  fetchPack: (tripId: string) => Promise<unknown>,
  now: Date,
  attempts: Map<string, number> = new Map(),
): Promise<Map<string, RefreshResult>> {
  const due = (await listPacks(store))
    .filter((p) => needsRefresh(p, now, 'foreground', attempts.get(p.tripId)))
    .sort((a, b) => a.generatedAt.localeCompare(b.generatedAt))
    .slice(0, FOREGROUND_MAX);
  const out = new Map<string, RefreshResult>();
  for (const p of due) {
    attempts.set(p.tripId, now.getTime());
    const r = await refreshPack(store, p.tripId, fetchPack);
    out.set(p.tripId, r);
    if (r === 'signedOut') break;
  }
  return out;
}
