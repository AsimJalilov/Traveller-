'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  CONTENT_LOCALES,
  TRANSIT_CONDITION_FLAGS,
  canPublishTransitRule,
  parseForm,
  transitRuleInputSchema,
  type FieldErrors,
  type TransitPublishProblem,
} from '@travelapp/core';
import {
  DuplicateTransitRuleError,
  TransitPublishError,
  getPrisma,
  transitRepo,
  visaGuideRepo,
} from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';
import { bustTransitRules } from '@/lib/transit';

export type TransitRuleAdminState = {
  errors?: FieldErrors;
  problems?: TransitPublishProblem[];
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
  u.displayName ?? u.email ?? u.phone ?? 'admin';

const loc = (form: FormData, key: string) =>
  Object.fromEntries(CONTENT_LOCALES.map((l) => [l, String(form.get(`${key}.${l}`) ?? '')]));

function rawOf(form: FormData) {
  const s = (k: string) => {
    const v = form.get(k);
    return typeof v === 'string' ? v : '';
  };
  return {
    passportCountryCode: s('passportCountryCode'),
    placeKind: s('placeKind'),
    areaCode: s('placeKind') === 'area' ? s('areaCode') : '',
    countryCode: s('placeKind') === 'area' ? '' : s('countryCode'),
    airportCode: s('placeKind') === 'airport' ? s('airportCode') : '',
    scenario: s('scenario'),
    type: s('type'),
    maxHours: s('maxHours'),
    conditions: Object.fromEntries(
      TRANSIT_CONDITION_FLAGS.map((f) => [f, form.get(`cond.${f}`) === 'on']),
    ),
    conditionsText: loc(form, 'conditionsText'),
    exemptVisas: form.getAll('exemptVisas').map(String),
    exemptResidence: form.getAll('exemptResidence').map(String),
    exemptionText: loc(form, 'exemptionText'),
    etaName: s('etaName'),
    applyUrl: s('applyUrl'),
    validFrom: s('validFrom'),
    validUntil: s('validUntil'),
    sourceUrl: s('sourceUrl'),
    adminNote: s('adminNote'),
  };
}

/**
 * One editor form, two buttons: `intent=draft` saves as a draft (hidden from users, also when
 * it was published), `intent=publish` saves and then publishes (needs a type, an allowed https
 * source and all 4 languages for any text). Nothing is ever published automatically.
 */
export async function saveTransitRuleAction(
  _prev: TransitRuleAdminState,
  form: FormData,
): Promise<TransitRuleAdminState> {
  const user = await staffOrThrow();
  const parsed = parseForm(transitRuleInputSchema, rawOf(form));
  if (!parsed.ok) return { errors: parsed.errors };
  const db = getPrisma();
  const id = String(form.get('id') ?? '') || null;
  const publish = form.get('intent') === 'publish';
  const hosts = await visaGuideRepo.sourceHosts(db);
  if (publish) {
    // Checked before saving, so a published rule is never hidden by a failed publish.
    const problems = canPublishTransitRule(parsed.data, hosts);
    if (problems.length) return { problems };
  }
  let saved;
  try {
    saved = await transitRepo.saveTransitRuleDraft(db, parsed.data, {
      id,
      adminName: adminName(user),
    });
  } catch (e) {
    if (e instanceof DuplicateTransitRuleError) return { errors: { scenario: 'duplicate' } };
    throw e;
  }
  await bustTransitRules(parsed.data.passportCountryCode);
  const locale = localeOf(form);
  if (publish) {
    try {
      await transitRepo.verifyAndPublish(
        db,
        saved.id,
        { name: adminName(user), userId: user.id },
        hosts,
      );
    } catch (e) {
      if (e instanceof TransitPublishError)
        redirect(`/${locale}/admin/transit-rules/${saved.id}?toast=saved`);
      throw e;
    }
    await bustTransitRules(parsed.data.passportCountryCode);
    revalidatePath('/[locale]/admin', 'layout');
    redirect(`/${locale}/admin/transit-rules?toast=verified`);
  }
  revalidatePath('/[locale]/admin', 'layout');
  redirect(`/${locale}/admin/transit-rules/${saved.id}?toast=saved`);
}

export async function deleteTransitRuleAction(form: FormData) {
  await staffOrThrow();
  const db = getPrisma();
  const id = String(form.get('id'));
  const r = await transitRepo.getTransitRule(db, id);
  await transitRepo.deleteTransitRule(db, id);
  if (r) await bustTransitRules(r.passportCountryCode);
  revalidatePath('/[locale]/admin', 'layout');
  redirect(`/${localeOf(form)}/admin/transit-rules?toast=deleted`);
}

export async function duplicateTransitRuleAction(form: FormData) {
  const user = await staffOrThrow();
  const id = String(form.get('id'));
  const codes = form
    .getAll('passports')
    .map((c) => String(c).toUpperCase())
    .slice(0, 20);
  const n = await transitRepo.duplicateForPassports(getPrisma(), id, codes, adminName(user));
  redirect(`/${localeOf(form)}/admin/transit-rules/${id}?duplicated=${n}`);
}
