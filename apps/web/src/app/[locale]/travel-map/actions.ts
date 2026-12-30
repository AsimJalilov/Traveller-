'use server';
import { revalidatePath } from 'next/cache';
import { MAX_BATCH, parseMapOptions, type TravelMapOptions } from '@travelapp/core';
import {
  TravelMapError,
  getPrisma,
  travelMapRepo,
  type TripAnswer,
  type TripAnswerResult,
} from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { publicUrl } from '@/lib/travel-map/api';
import { travelMapEnabled } from '@/lib/travel-map/flag';
import { parseBatch, parseCode, parseDaysText } from '@/lib/travel-map/input';

/** Səyahət xəritəm server actions (web). The same repository calls as /api/v1/travel-map. */

export type MapActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function viewer() {
  if (!travelMapEnabled()) return null;
  return getCurrentUser().catch(() => null);
}

function refresh() {
  revalidatePath('/[locale]/travel-map', 'page');
}

const fail = (e: unknown): { ok: false; error: string } => {
  if (e instanceof TravelMapError) return { ok: false, error: e.code };
  console.error('[travel-map] action failed', (e as Error).message);
  return { ok: false, error: 'generic' };
};

export async function saveCountriesAction(
  add: string[],
  remove: string[],
  source: 'manual' | 'country_page' = 'manual',
): Promise<MapActionResult<{ added: number; removed: number }>> {
  const user = await viewer();
  if (!user) return { ok: false, error: 'unauthorized' };
  const input = parseBatch({ add: add.map((code) => ({ code })), remove }, MAX_BATCH);
  if (typeof input === 'string') return { ok: false, error: input };
  try {
    const r = await travelMapRepo.saveBatch(getPrisma(), user.id, input, {
      homeCode: user.passports[0]?.countryCode ?? null,
      source,
    });
    refresh();
    return { ok: true, ...r };
  } catch (e) {
    return fail(e);
  }
}

export async function setDaysAction(code: string, daysText: string): Promise<MapActionResult> {
  const user = await viewer();
  if (!user) return { ok: false, error: 'unauthorized' };
  const c = parseCode(code);
  const days = parseDaysText(daysText);
  if (!c) return { ok: false, error: 'country_unknown' };
  if (days === 'invalid') return { ok: false, error: 'days_invalid' };
  try {
    if (!(await travelMapRepo.setDays(getPrisma(), user.id, c, days)))
      return { ok: false, error: 'not_found' };
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function removeCountryAction(code: string): Promise<MapActionResult> {
  const user = await viewer();
  const c = parseCode(code);
  if (!user || !c) return { ok: false, error: 'unauthorized' };
  await travelMapRepo.removeCountry(getPrisma(), user.id, c);
  refresh();
  return { ok: true };
}

export async function clearAllAction(): Promise<MapActionResult> {
  const user = await viewer();
  if (!user) return { ok: false, error: 'unauthorized' };
  await travelMapRepo.removeAll(getPrisma(), user.id);
  refresh();
  return { ok: true };
}

export async function answerTripAction(
  tripId: string,
  answer: TripAnswer,
): Promise<MapActionResult<{ result: TripAnswerResult }>> {
  const user = await viewer();
  if (!user) return { ok: false, error: 'unauthorized' };
  if (!['add', 'dismiss', 'extend'].includes(answer)) return { ok: false, error: 'answer_invalid' };
  try {
    const result = await travelMapRepo.answerTrip(getPrisma(), user.id, tripId, answer, {
      homeCode: user.passports[0]?.countryCode ?? null,
    });
    refresh();
    revalidatePath('/[locale]/trips', 'page');
    return { ok: true, result };
  } catch (e) {
    return fail(e);
  }
}

export interface SettingsView {
  visibility: 'private' | 'public';
  options: TravelMapOptions;
  publicUrl: string | null;
  hasLink: boolean;
}

export async function saveSettingsAction(
  locale: string,
  input: { visibility?: 'private' | 'public'; options?: Partial<TravelMapOptions> },
): Promise<MapActionResult<{ settings: SettingsView }>> {
  const user = await viewer();
  if (!user) return { ok: false, error: 'unauthorized' };
  const db = getPrisma();
  const current = await travelMapRepo.getSettings(db, user.id);
  const options = input.options ? parseMapOptions(input.options, current.options) : undefined;
  if (options === null) return { ok: false, error: 'options_invalid' };
  if (input.visibility && input.visibility !== 'public' && input.visibility !== 'private')
    return { ok: false, error: 'options_invalid' };
  const s = await travelMapRepo.updateSettings(db, user.id, {
    visibility: input.visibility,
    options,
  });
  refresh();
  const l = isLocale(locale) ? locale : 'az';
  return {
    ok: true,
    settings: {
      visibility: s.visibility,
      options: s.options,
      publicUrl: s.visibility === 'public' ? publicUrl(l, s.publicId) : null,
      hasLink: s.publicId !== null,
    },
  };
}

export async function newLinkAction(
  locale: string,
): Promise<MapActionResult<{ settings: SettingsView }>> {
  const user = await viewer();
  if (!user) return { ok: false, error: 'unauthorized' };
  const s = await travelMapRepo.replacePublicId(getPrisma(), user.id);
  if (!s) return { ok: false, error: 'no_link' };
  refresh();
  const l = isLocale(locale) ? locale : 'az';
  return {
    ok: true,
    settings: {
      visibility: s.visibility,
      options: s.options,
      publicUrl: s.visibility === 'public' ? publicUrl(l, s.publicId) : null,
      hasLink: true,
    },
  };
}
