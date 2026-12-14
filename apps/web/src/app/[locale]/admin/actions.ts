'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  checklistInputSchema,
  countryGuideInputSchema,
  parseItemsJson,
  parseForm,
  safeNextPath,
  visaRuleInputSchema,
  type FieldErrors,
} from '@travelapp/core';
import {
  adminRepo,
  checklistRepo,
  DuplicateChecklistError,
  DuplicateRuleError,
  getPrisma,
  visaRefreshRepo,
} from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';

export type AdminFormState = { errors?: FieldErrors } | null;

/** Every action re-checks permissions — never trust that the page was protected. */
async function staffOrThrow() {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) throw new Error('Forbidden');
  return user;
}

function localeOf(form: FormData) {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
}

function verifierName(user: {
  displayName: string | null;
  email: string | null;
  phone: string | null;
}) {
  return user.displayName ?? user.email ?? user.phone ?? 'admin';
}

function refreshPublicPages() {
  revalidatePath('/[locale]', 'layout');
}

// ---------- Visa rules ----------

export async function saveVisaRule(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const user = await staffOrThrow();
  const locale = localeOf(form);
  const id = String(form.get('id') ?? '');
  const parsed = parseForm(visaRuleInputSchema, {
    ...Object.fromEntries(form),
    altVisas: form.getAll('altVisas').map(String).join(','),
  });
  if (!parsed.ok) return { errors: parsed.errors };

  const db = getPrisma();
  try {
    if (id) await adminRepo.updateVisaRule(db, id, parsed.data, user.id);
    else await adminRepo.createVisaRule(db, parsed.data, user.id);
  } catch (error) {
    if (error instanceof DuplicateRuleError) return { errors: { destinationCode: 'duplicate' } };
    throw error;
  }
  // Entering the rule by hand answers any open review item for this destination.
  await visaRefreshRepo.resolveForDestination(
    db,
    parsed.data.passportCountryCode,
    parsed.data.destinationCode,
    verifierName(user),
  );
  refreshPublicPages();
  redirect(`/${locale}/admin/visa-rules?toast=${id ? 'saved' : 'created'}`);
}

export async function markVisaRuleVerified(form: FormData) {
  const user = await staffOrThrow();
  await adminRepo.markVisaRuleVerified(
    getPrisma(),
    String(form.get('id')),
    verifierName(user),
    user.id,
  );
  refreshPublicPages();
  const back = safeNextPath(
    String(form.get('returnTo') ?? ''),
    `/${localeOf(form)}/admin/visa-rules`,
  );
  const url = new URL(back, 'http://x');
  url.searchParams.set('toast', 'verified');
  redirect(`${url.pathname}${url.search}`);
}

export async function deleteVisaRule(form: FormData) {
  await staffOrThrow();
  await adminRepo.deleteVisaRule(getPrisma(), String(form.get('id')));
  refreshPublicPages();
  redirect(`/${localeOf(form)}/admin/visa-rules?toast=deleted`);
}

// ---------- Country guides ----------

export async function saveCountryGuide(
  _prev: AdminFormState,
  form: FormData,
): Promise<AdminFormState> {
  await staffOrThrow();
  const locale = localeOf(form);
  const isNew = form.get('isNew') === '1';
  const parsed = parseForm(countryGuideInputSchema, Object.fromEntries(form));
  if (!parsed.ok) return { errors: parsed.errors };

  const db = getPrisma();
  if (isNew && (await adminRepo.getCountryGuide(db, parsed.data.countryCode))) {
    return { errors: { countryCode: 'duplicate' } };
  }
  await adminRepo.upsertCountryGuide(db, parsed.data);
  refreshPublicPages();
  redirect(`/${locale}/admin/guides?toast=${isNew ? 'created' : 'saved'}`);
}

export async function markCountryGuideVerified(form: FormData) {
  const user = await staffOrThrow();
  await adminRepo.markCountryGuideVerified(
    getPrisma(),
    String(form.get('countryCode')),
    verifierName(user),
  );
  refreshPublicPages();
  redirect(`/${localeOf(form)}/admin/guides?toast=verified`);
}

export async function deleteCountryGuide(form: FormData) {
  await staffOrThrow();
  await adminRepo.deleteCountryGuide(getPrisma(), String(form.get('countryCode')));
  refreshPublicPages();
  redirect(`/${localeOf(form)}/admin/guides?toast=deleted`);
}

// ---------- Visa checklists ----------

const LANGS = ['az', 'en', 'ru', 'tr'] as const;
const localizedFromForm = (form: FormData, prefix: string) =>
  Object.fromEntries(LANGS.map((l) => [l, String(form.get(`${prefix}_${l}`) ?? '')]));

export async function saveChecklist(
  _prev: AdminFormState,
  form: FormData,
): Promise<AdminFormState> {
  await staffOrThrow();
  const locale = localeOf(form);
  const id = String(form.get('id') ?? '');
  const raw = {
    passportCountryCode: String(form.get('passportCountryCode') ?? ''),
    destinationCode: String(form.get('destinationCode') ?? ''),
    intro: localizedFromForm(form, 'intro'),
    sourceUrl: String(form.get('sourceUrl') ?? ''),
    appointmentUrl: String(form.get('appointmentUrl') ?? ''),
    appointmentProvider: String(form.get('appointmentProvider') ?? ''),
    waitlistInfo: localizedFromForm(form, 'waitlist'),
    lastVerifiedAt: String(form.get('lastVerifiedAt') ?? ''),
    verifiedBy: String(form.get('verifiedBy') ?? ''),
    items: parseItemsJson(form.get('items')),
  };
  const parsed = parseForm(checklistInputSchema, raw);
  if (!parsed.ok) return { errors: parsed.errors };
  try {
    await checklistRepo.saveChecklist(getPrisma(), parsed.data, id || undefined);
  } catch (error) {
    if (error instanceof DuplicateChecklistError)
      return { errors: { destinationCode: 'duplicateChecklist' } };
    throw error;
  }
  refreshPublicPages();
  redirect(`/${locale}/admin/checklists?toast=${id ? 'saved' : 'created'}`);
}

export async function markChecklistVerified(form: FormData) {
  const user = await staffOrThrow();
  await checklistRepo.markChecklistVerified(
    getPrisma(),
    String(form.get('id')),
    verifierName(user),
  );
  refreshPublicPages();
  redirect(`/${localeOf(form)}/admin/checklists?toast=verified`);
}

export async function deleteChecklist(form: FormData) {
  await staffOrThrow();
  await checklistRepo.deleteChecklist(getPrisma(), String(form.get('id')));
  refreshPublicPages();
  redirect(`/${localeOf(form)}/admin/checklists?toast=deleted`);
}

// ---------- Automatic visa check: review queue ----------

export async function resolveVisaReview(form: FormData) {
  const user = await staffOrThrow();
  await visaRefreshRepo.resolveReviewItem(getPrisma(), String(form.get('id')), verifierName(user));
  revalidatePath('/[locale]/admin', 'layout');
  redirect(`/${localeOf(form)}/admin/visa-review?toast=resolved`);
}
