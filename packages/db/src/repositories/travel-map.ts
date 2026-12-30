import { randomBytes } from 'node:crypto';
import {
  MAX_DAYS,
  isoDay,
  storedMapOptions,
  tripDays,
  type TravelMapOptions,
  type TravelMapVisibility,
  type VisitSource,
  type VisitedEntry,
} from '@travelapp/core';
import { fieldCipher } from '../crypto';
import type { Prisma, PrismaClient, VisitedCountry } from '../generated/prisma/client';

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

/**
 * Səyahət xəritəm (spec docs/specs/2026-12-31-travel-map.md). The visited-country list is
 * personal data and is encrypted at field level (owner decision 9): `countryCode` and `days` are
 * AES-GCM; one row per user and country is enforced by a per-user HMAC blind index, so no
 * plaintext code is stored. Stats decrypt the user's rows (≤ ~195) in memory.
 */

export type TravelMapErrorCode =
  | 'country_unknown'
  | 'home_country'
  | 'days_invalid'
  | 'not_found'
  | 'trip_not_ended'
  | 'already_answered'
  | 'not_marked';

export class TravelMapError extends Error {
  constructor(readonly code: TravelMapErrorCode) {
    super(code);
  }
}

export const countryKey = (userId: string, code: string) =>
  fieldCipher().blindIndex(`visited:${userId}:${code}`);

const encDays = (days: number | null) =>
  days === null ? null : fieldCipher().encrypt(String(days));

function decDays(stored: string | null): number | null {
  if (stored === null) return null;
  const n = Number(fieldCipher().decrypt(stored));
  return Number.isInteger(n) && n >= 1 && n <= MAX_DAYS ? n : null;
}

const SOURCES = new Set<VisitSource>(['manual', 'trip', 'country_page']);
const sourceOf = (s: string): VisitSource =>
  SOURCES.has(s as VisitSource) ? (s as VisitSource) : 'manual';

function decrypt(row: VisitedCountry): VisitedEntry & { createdAt: Date } {
  return {
    code: fieldCipher().decrypt(row.countryCode),
    days: decDays(row.days),
    source: sourceOf(row.source),
    createdAt: row.createdAt,
  };
}

/** The user's visited countries, decrypted, sorted by code. */
export async function listVisited(
  db: Db | Tx,
  userId: string,
): Promise<(VisitedEntry & { createdAt: Date })[]> {
  const rows = await db.visitedCountry.findMany({ where: { userId } });
  return rows.map(decrypt).sort((a, b) => a.code.localeCompare(b.code));
}

/** Number of marked countries, without the home country (nav rows). */
export async function countVisited(db: Db | Tx, userId: string, homeCode: string | null) {
  const n = await db.visitedCountry.count({ where: { userId } });
  if (!homeCode || n === 0) return n;
  const home = await db.visitedCountry.count({
    where: { userId, countryKey: countryKey(userId, homeCode) },
  });
  return n - home;
}

export async function isVisited(db: Db | Tx, userId: string, code: string) {
  const row = await db.visitedCountry.findUnique({
    where: { userId_countryKey: { userId, countryKey: countryKey(userId, code) } },
  });
  return row ? decrypt(row) : null;
}

async function knownCodes(db: Db | Tx): Promise<Set<string>> {
  return new Set((await db.country.findMany({ select: { code: true } })).map((c) => c.code));
}

export interface BatchInput {
  add: readonly { code: string; days?: number | null }[];
  remove: readonly string[];
}

/**
 * Picker batch: adds new countries (days optional; an already marked country keeps its row and
 * days unless `days` is given) and removes unticked ones, in one transaction. Throws
 * `country_unknown`, `home_country` or `days_invalid` before writing anything.
 */
export async function saveBatch(
  db: Db,
  userId: string,
  input: BatchInput,
  opts: { homeCode: string | null; source: VisitSource },
): Promise<{ added: number; removed: number }> {
  const known = await knownCodes(db);
  for (const a of input.add) {
    if (!known.has(a.code)) throw new TravelMapError('country_unknown');
    if (a.code === opts.homeCode) throw new TravelMapError('home_country');
    if (
      a.days !== undefined &&
      a.days !== null &&
      !(Number.isInteger(a.days) && a.days >= 1 && a.days <= MAX_DAYS)
    )
      throw new TravelMapError('days_invalid');
  }
  for (const code of input.remove)
    if (!known.has(code)) throw new TravelMapError('country_unknown');
  return db.$transaction(async (tx) => {
    let added = 0;
    for (const a of input.add) {
      const key = countryKey(userId, a.code);
      const existing = await tx.visitedCountry.findUnique({
        where: { userId_countryKey: { userId, countryKey: key } },
      });
      if (existing) {
        if (a.days !== undefined)
          await tx.visitedCountry.update({
            where: { id: existing.id },
            data: { days: encDays(a.days ?? null) },
          });
        continue;
      }
      await tx.visitedCountry.create({
        data: {
          userId,
          countryKey: key,
          countryCode: fieldCipher().encrypt(a.code),
          days: encDays(a.days ?? null),
          source: opts.source,
        },
      });
      added += 1;
    }
    const keys = input.remove.map((c) => countryKey(userId, c));
    const removed = keys.length
      ? (await tx.visitedCountry.deleteMany({ where: { userId, countryKey: { in: keys } } })).count
      : 0;
    return { added, removed };
  });
}

/** Sets or clears the day count of a marked country; false when the country is not marked. */
export async function setDays(db: Db | Tx, userId: string, code: string, days: number | null) {
  if (days !== null && !(Number.isInteger(days) && days >= 1 && days <= MAX_DAYS))
    throw new TravelMapError('days_invalid');
  const res = await db.visitedCountry.updateMany({
    where: { userId, countryKey: countryKey(userId, code) },
    data: { days: encDays(days) },
  });
  return res.count > 0;
}

export async function removeCountry(db: Db | Tx, userId: string, code: string) {
  const res = await db.visitedCountry.deleteMany({
    where: { userId, countryKey: countryKey(userId, code) },
  });
  return res.count > 0;
}

export async function removeAll(db: Db | Tx, userId: string) {
  return (await db.visitedCountry.deleteMany({ where: { userId } })).count;
}

// ---------- Trips → map (consent only) ----------

export interface PromptTrip {
  id: string;
  destinationCode: string;
  startDate: string;
  endDate: string;
  travelMapPrompt: string | null;
}

/** Ended trips not answered yet (input for core `tripSuggestions`). */
export async function unansweredTrips(db: Db | Tx, userId: string, today = isoDay(new Date())) {
  const trips = await db.trip.findMany({
    where: { userId, travelMapPrompt: null, endDate: { lt: new Date(`${today}T00:00:00Z`) } },
    select: {
      id: true,
      destinationCode: true,
      startDate: true,
      endDate: true,
      travelMapPrompt: true,
    },
    orderBy: { endDate: 'desc' },
  });
  return trips.map((t): PromptTrip => ({
    ...t,
    startDate: isoDay(t.startDate),
    endDate: isoDay(t.endDate),
  }));
}

export type TripAnswer = 'add' | 'dismiss' | 'extend';
export type TripAnswerResult =
  | { status: 'added'; code: string; days: number }
  | { status: 'already_marked'; code: string; extendBy: number }
  | { status: 'extended'; code: string; days: number }
  | { status: 'dismissed' };

/**
 * The user's answer to "Səyahət xəritənizə əlavə edək?" for one ended trip. `add` marks the
 * country with days = trip length (source `trip`); if it is already marked nothing changes and
 * the caller offers "Günləri artır? +N" (`extend`, once). `dismiss` hides it for good.
 */
export async function answerTrip(
  db: Db,
  userId: string,
  tripId: string,
  answer: TripAnswer,
  opts: { homeCode: string | null; today?: string },
): Promise<TripAnswerResult> {
  const today = opts.today ?? isoDay(new Date());
  return db.$transaction(async (tx) => {
    const trip = await tx.trip.findFirst({ where: { id: tripId, userId } });
    if (!trip) throw new TravelMapError('not_found');
    if (isoDay(trip.endDate) >= today) throw new TravelMapError('trip_not_ended');
    const code = trip.destinationCode;
    const days = tripDays({ startDate: isoDay(trip.startDate), endDate: isoDay(trip.endDate) });
    const setPrompt = (v: string) =>
      tx.trip.update({ where: { id: trip.id }, data: { travelMapPrompt: v } });
    const key = countryKey(userId, code);
    const existing = await tx.visitedCountry.findUnique({
      where: { userId_countryKey: { userId, countryKey: key } },
    });

    if (answer === 'dismiss') {
      if (trip.travelMapPrompt !== null) throw new TravelMapError('already_answered');
      await setPrompt('dismissed');
      return { status: 'dismissed' };
    }
    if (answer === 'extend') {
      if (trip.travelMapPrompt !== null && trip.travelMapPrompt !== 'marked')
        throw new TravelMapError('already_answered');
      if (!existing) throw new TravelMapError('not_marked');
      const total = Math.min(MAX_DAYS, (decDays(existing.days) ?? 0) + days);
      await tx.visitedCountry.update({
        where: { id: existing.id },
        data: { days: encDays(total) },
      });
      await setPrompt('extended');
      return { status: 'extended', code, days: total };
    }
    if (trip.travelMapPrompt !== null) throw new TravelMapError('already_answered');
    if (code === opts.homeCode) throw new TravelMapError('home_country');
    if (existing) {
      // Days are not changed automatically; "Günləri artır? +N" stays possible once.
      await setPrompt('marked');
      return { status: 'already_marked', code, extendBy: days };
    }
    await setPrompt('added');
    if (!(await tx.country.findUnique({ where: { code } })))
      throw new TravelMapError('country_unknown');
    await tx.visitedCountry.create({
      data: {
        userId,
        countryKey: key,
        countryCode: fieldCipher().encrypt(code),
        days: encDays(days),
        source: 'trip',
      },
    });
    return { status: 'added', code, days };
  });
}

// ---------- Visibility and options ----------

export interface MapSettings {
  visibility: TravelMapVisibility;
  publicId: string | null;
  options: TravelMapOptions;
}

const newPublicId = () => randomBytes(16).toString('base64url'); // 128-bit, 22 chars

export async function getSettings(db: Db | Tx, userId: string): Promise<MapSettings> {
  const s = await db.travelMapSettings.findUnique({ where: { userId } });
  return {
    visibility: s?.visibility === 'public' ? 'public' : 'private',
    publicId: s?.publicId ?? null,
    options: storedMapOptions(s?.options),
  };
}

/** Saves visibility and / or options; the first switch to public creates the link id once. */
export async function updateSettings(
  db: Db,
  userId: string,
  input: { visibility?: TravelMapVisibility; options?: TravelMapOptions },
): Promise<MapSettings> {
  const current = await getSettings(db, userId);
  const visibility = input.visibility ?? current.visibility;
  const options = input.options ?? current.options;
  const publicId = current.publicId ?? (visibility === 'public' ? newPublicId() : null);
  await db.travelMapSettings.upsert({
    where: { userId },
    create: { userId, visibility, options: { ...options }, publicId },
    update: { visibility, options: { ...options }, publicId },
  });
  return { visibility, options, publicId };
}

/** "Yeni link yarat": a new id; the old link 404s for good. Null when there is no link yet. */
export async function replacePublicId(db: Db, userId: string): Promise<MapSettings | null> {
  const current = await getSettings(db, userId);
  if (!current.publicId) return null;
  const publicId = newPublicId();
  await db.travelMapSettings.update({ where: { userId }, data: { publicId } });
  return { ...current, publicId };
}

export interface PublicMapOwner {
  userId: string;
  displayName: string | null;
  passportCode: string | null;
  options: TravelMapOptions;
}

/** The owner of a public map, or null when unknown, private or the account is being deleted. */
export async function findPublicMap(db: Db | Tx, publicId: string): Promise<PublicMapOwner | null> {
  if (!/^[A-Za-z0-9_-]{10,32}$/.test(publicId)) return null;
  const s = await db.travelMapSettings.findUnique({
    where: { publicId },
    include: {
      user: {
        select: {
          displayName: true,
          deletedAt: true,
          passports: { where: { isPrimary: true }, take: 1, select: { countryCode: true } },
        },
      },
    },
  });
  if (!s || s.visibility !== 'public' || s.user.deletedAt) return null;
  return {
    userId: s.userId,
    displayName: s.user.displayName,
    passportCode: s.user.passports[0]?.countryCode ?? null,
    options: storedMapOptions(s.options),
  };
}

/** Data export: decrypted rows and the settings (public link path only while public). */
export async function exportTravelMap(db: Db | Tx, userId: string) {
  const [visited, settings] = await Promise.all([
    listVisited(db, userId),
    db.travelMapSettings.findUnique({ where: { userId } }),
  ]);
  return {
    visitedCountries: visited.map((v) => ({
      code: v.code,
      days: v.days,
      source: v.source,
      createdAt: v.createdAt,
    })),
    travelMapSettings: settings
      ? {
          visibility: settings.visibility,
          options: storedMapOptions(settings.options),
          publicPath:
            settings.visibility === 'public' && settings.publicId
              ? `/map/${settings.publicId}`
              : null,
          createdAt: settings.createdAt,
        }
      : null,
  };
}
