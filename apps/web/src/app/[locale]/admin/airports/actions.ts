'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  airportCreateSchema,
  airportInputSchema,
  airportTransitRuleInputSchema,
  parseForm,
  parseJsonField,
  type AirportPublishProblem,
  type FieldErrors,
} from '@travelapp/core';
import { DuplicateAirportError, airportRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';

export type AirportAdminState = {
  errors?: FieldErrors;
  problems?: AirportPublishProblem[];
  failed?: boolean;
} | null;

/** Every action re-checks permissions — never trust that the page was protected. */
async function staffOrThrow() {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) throw new Error('Forbidden');
  return user;
}

const localeOf = (form: FormData) => {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
};

const adminName = (u: { displayName: string | null; email: string | null; phone: string | null }) =>
  u.email ?? u.displayName ?? u.phone ?? 'admin';

const loc = (form: FormData, field: string) =>
  Object.fromEntries(['az', 'en', 'ru', 'tr'].map((l) => [l, form.get(`${field}.${l}`) ?? '']));

function airportRaw(form: FormData) {
  return {
    code: form.get('code'),
    cityCode: form.get('cityCode'),
    countryCode: form.get('countryCode'),
    timeZone: form.get('timeZone'),
    officialUrl: form.get('officialUrl'),
    sourceUrl: form.get('sourceUrl'),
    adminNote: form.get('adminNote'),
    name: loc(form, 'name'),
    city: loc(form, 'city'),
    terminals: loc(form, 'terminals'),
    cityNote: loc(form, 'cityNote'),
    transport: parseJsonField(form.get('transport')) ?? [],
  };
}

const done = (locale: string, code: string, toast: string): never => {
  revalidatePath('/[locale]/admin', 'layout');
  redirect(`/${locale}/admin/airports/${code}?toast=${toast}`);
};

/** Saves the working copy ("Qaralamanı saxla") or saves and publishes ("Dərc et"). */
export async function saveAirportAction(
  _prev: AirportAdminState,
  form: FormData,
): Promise<AirportAdminState> {
  const user = await staffOrThrow();
  const locale = localeOf(form);
  const db = getPrisma();
  const existing = String(form.get('existing') ?? '');
  const raw = airportRaw(form);
  let code: string;
  if (existing) {
    const parsed = parseForm(airportInputSchema, raw);
    if (!parsed.ok) return { errors: parsed.errors };
    code = existing;
    await airportRepo.saveAirport(db, code, parsed.data);
  } else {
    const parsed = parseForm(airportCreateSchema, raw);
    if (!parsed.ok) return { errors: parsed.errors };
    code = parsed.data.code;
    try {
      await airportRepo.createAirport(db, parsed.data, adminName(user));
    } catch (e) {
      if (e instanceof DuplicateAirportError) return { errors: { code: 'duplicate' } };
      throw e;
    }
  }
  if (form.get('intent') === 'publish') {
    const r = await airportRepo.publishAirport(db, code, adminName(user));
    if (!r.ok) return 'problems' in r ? { problems: r.problems } : { failed: true };
    return done(locale, code, 'published');
  }
  return done(locale, code, existing ? 'saved' : 'created');
}

export async function unpublishAirportAction(form: FormData) {
  await staffOrThrow();
  const code = String(form.get('code'));
  await airportRepo.unpublishAirport(getPrisma(), code);
  done(localeOf(form), code, 'unpublished');
}

export async function saveTransitRuleAction(
  _prev: AirportAdminState,
  form: FormData,
): Promise<AirportAdminState> {
  await staffOrThrow();
  const code = String(form.get('code'));
  const parsed = parseForm(airportTransitRuleInputSchema, {
    passportCountryCode: form.get('passportCountryCode'),
    status: form.get('status'),
    conditions: loc(form, 'conditions'),
    maxHours: form.get('maxHours'),
    sourceUrl: form.get('sourceUrl'),
    reviewNote: form.get('reviewNote'),
  });
  if (!parsed.ok) return { errors: parsed.errors };
  await airportRepo.saveTransitRule(getPrisma(), code, parsed.data);
  return done(localeOf(form), code, 'ruleSaved');
}

export async function verifyTransitRuleAction(form: FormData) {
  const user = await staffOrThrow();
  const code = await airportRepo.verifyTransitRule(getPrisma(), String(form.get('id')), {
    name: adminName(user),
    userId: user.id,
  });
  done(localeOf(form), code, 'ruleVerified');
}

export async function deleteTransitRuleAction(form: FormData) {
  await staffOrThrow();
  const code = await airportRepo.deleteTransitRule(getPrisma(), String(form.get('id')));
  done(localeOf(form), code, 'ruleDeleted');
}

const codesOf = (form: FormData) =>
  [...new Set(form.getAll('codes').map((c) => String(c).toUpperCase()))]
    .filter((c) => /^[A-Z]{3}$/.test(c))
    .slice(0, 200);

/**
 * Bulk "Marşrutu təsdiqlə" / "Sil" from the list (one form post with the selected codes; works
 * without JS). Partial success is reported back in the URL; filter and search are kept.
 */
export async function bulkAirportsAction(form: FormData) {
  const user = await staffOrThrow();
  const locale = localeOf(form);
  const codes = codesOf(form);
  const back = new URLSearchParams();
  for (const k of ['q', 'f', 'sort']) {
    const v = form.get(k);
    if (typeof v === 'string' && v) back.set(k, v);
  }
  const db = getPrisma();
  if (form.get('op') === 'confirm') {
    const r = await airportRepo.confirmRoutes(db, codes, adminName(user));
    back.set('toast', 'confirmed');
    back.set('a', String(r.confirmed.length));
    back.set('b', String(r.skipped.length));
    if (r.skipped.length) back.set('skipped', r.skipped.join(','));
  } else if (form.get('op') === 'delete') {
    const r = await airportRepo.deleteAirports(db, codes);
    back.set('toast', 'deleted');
    back.set('a', String(r.deleted.length));
    back.set('b', String(r.notDeleted.length));
    if (r.notDeleted.length)
      back.set('nd', r.notDeleted.map((n) => `${n.code}:${n.reason}:${n.trips ?? 0}`).join(','));
  }
  revalidatePath('/[locale]/admin', 'layout');
  redirect(`/${locale}/admin/airports?${back}`);
}

/** Editor route box: confirm or delete one candidate (same rules as the bulk actions). */
export async function singleAirportAction(form: FormData) {
  const user = await staffOrThrow();
  const locale = localeOf(form);
  const code = String(form.get('code')).toUpperCase();
  const db = getPrisma();
  if (form.get('op') === 'confirm') {
    await airportRepo.confirmRoutes(db, [code], adminName(user));
    done(locale, code, 'routeConfirmed');
  }
  const r = await airportRepo.deleteAirports(db, [code]);
  revalidatePath('/[locale]/admin', 'layout');
  if (r.deleted.length) redirect(`/${locale}/admin/airports?toast=deleted&a=1&b=0`);
  const n = r.notDeleted[0];
  redirect(
    `/${locale}/admin/airports?toast=deleted&a=0&b=1&nd=${n ? `${n.code}:${n.reason}:${n.trips ?? 0}` : ''}`,
  );
}
