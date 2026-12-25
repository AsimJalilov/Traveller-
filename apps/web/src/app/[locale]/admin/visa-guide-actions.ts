'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  formGuideInputSchema,
  guideInputSchema,
  isBlockedGuideHost,
  normalizeGuideHost,
  parseJsonField,
  type PublishProblem,
} from '@travelapp/core';
import { getPrisma, visaGuideRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';

export type GuideEditorState =
  { errors: Record<string, string> } | { problems: PublishProblem[] } | null;

async function staffOrThrow() {
  const user = await getCurrentUser();
  if (!user || !isStaff(user)) throw new Error('Forbidden');
  return user;
}

const localeOf = (form: FormData) => {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
};

/** The publisher is recorded by e-mail (never the seed verifier). */
const publisherOf = (user: {
  email: string | null;
  displayName: string | null;
  phone: string | null;
}) => user.email ?? user.displayName ?? user.phone ?? 'admin';

function zodErrors(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[i.path.map(String).join('.') || 'form'] ??= i.message;
  return out;
}

function refresh() {
  revalidatePath('/[locale]', 'layout');
}

/** Save draft or publish. A draft save never changes what users see. */
export async function saveVisaGuideAction(
  _prev: GuideEditorState,
  form: FormData,
): Promise<GuideEditorState> {
  const user = await staffOrThrow();
  const locale = localeOf(form);
  const id = String(form.get('id') ?? '');
  const parsed = guideInputSchema.safeParse(parseJsonField(form.get('payload')));
  if (!parsed.success) return { errors: zodErrors(parsed.error.issues) };
  const db = getPrisma();
  await visaGuideRepo.saveGuideDraft(db, id, parsed.data);
  if (form.get('intent') === 'publish') {
    const r = await visaGuideRepo.publishGuide(db, id, {
      verifiedBy: publisherOf(user),
      confirmed: form.get('confirmed') === '1',
    });
    if (!r.ok) return { problems: r.problems };
    refresh();
    redirect(`/${locale}/admin/visa-guides?toast=published`);
  }
  refresh();
  redirect(`/${locale}/admin/visa-guides/${id}?toast=saved`);
}

export async function saveFormGuideAction(
  _prev: GuideEditorState,
  form: FormData,
): Promise<GuideEditorState> {
  const user = await staffOrThrow();
  const locale = localeOf(form);
  const id = String(form.get('id') ?? '');
  const parsed = formGuideInputSchema.safeParse(parseJsonField(form.get('payload')));
  if (!parsed.success) return { errors: zodErrors(parsed.error.issues) };
  const db = getPrisma();
  await visaGuideRepo.saveFormDraft(db, id, parsed.data);
  if (form.get('intent') === 'publish') {
    const r = await visaGuideRepo.publishForm(db, id, {
      verifiedBy: publisherOf(user),
      confirmed: form.get('confirmed') === '1',
    });
    if (!r.ok) return { problems: r.problems };
    refresh();
    redirect(`/${locale}/admin/visa-forms?toast=published`);
  }
  refresh();
  redirect(`/${locale}/admin/visa-forms/${id}?toast=saved`);
}

export async function unpublishGuideAction(form: FormData) {
  await staffOrThrow();
  await visaGuideRepo.unpublishGuide(getPrisma(), String(form.get('id')));
  refresh();
  redirect(`/${localeOf(form)}/admin/visa-guides?toast=unpublished`);
}

export async function unpublishFormAction(form: FormData) {
  await staffOrThrow();
  await visaGuideRepo.unpublishForm(getPrisma(), String(form.get('id')));
  refresh();
  redirect(`/${localeOf(form)}/admin/visa-forms?toast=unpublished`);
}

/** Adds a government / foreign-ministry host to the source allowlist. Booking hosts are refused. */
export async function addGuideHostAction(form: FormData) {
  const user = await staffOrThrow();
  const locale = localeOf(form);
  const host = normalizeGuideHost(String(form.get('host') ?? ''));
  if (!host) redirect(`/${locale}/admin/guide-sources?error=hostInvalid`);
  if (isBlockedGuideHost(host)) redirect(`/${locale}/admin/guide-sources?error=hostBlocked`);
  await visaGuideRepo.addSourceHost(getPrisma(), host, publisherOf(user));
  redirect(`/${locale}/admin/guide-sources?toast=hostAdded`);
}

export async function removeGuideHostAction(form: FormData) {
  await staffOrThrow();
  await visaGuideRepo.removeSourceHost(getPrisma(), String(form.get('host') ?? ''));
  redirect(`/${localeOf(form)}/admin/guide-sources?toast=hostRemoved`);
}
