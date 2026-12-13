'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { REQUEST_LIMITS, parseForm, type FieldErrors } from '@travelapp/core';
import { reportInputSchema } from '@travelapp/core/buddy';
import { ModerationError, getPrisma, moderationRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { withinLimit } from '@/lib/rate-limit';

export type ReportFormState = { errors?: FieldErrors } | null;

const localeOf = (form: FormData) => {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
};

async function signedIn(locale: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/buddy`)}`);
  return user;
}

// Reporting and blocking need only an account: safety tools are never behind verification.
export async function reportAction(
  _prev: ReportFormState,
  form: FormData,
): Promise<ReportFormState> {
  const locale = localeOf(form);
  const user = await signedIn(locale);
  const targetUserId = String(form.get('userId') ?? '');
  const planId = String(form.get('planId') ?? '');
  const parsed = parseForm(reportInputSchema, {
    reason: String(form.get('reason') ?? ''),
    details: String(form.get('details') ?? ''),
    block: form.get('block') === 'on',
  });
  if (!parsed.ok) return { errors: parsed.errors };
  if (!(await withinLimit(REQUEST_LIMITS.memberReport, user.id)))
    return { errors: { _form: 'reportLimit' } };
  try {
    await moderationRepo.createReport(
      getPrisma(),
      user.id,
      { userId: targetUserId, planId: planId || null },
      parsed.data,
    );
  } catch (error) {
    if (error instanceof ModerationError)
      return { errors: { _form: error.code === 'self' ? 'self' : 'join.notFound' } };
    throw error;
  }
  revalidatePath('/[locale]/buddy', 'layout');
  // After blocking, the plan may no longer be visible: go back to the list.
  redirect(
    parsed.data.block
      ? `/${locale}/buddy?toast=blocked`
      : `/${locale}/buddy/plans/${planId}?toast=reported`,
  );
}

export async function blockAction(form: FormData) {
  const locale = localeOf(form);
  const user = await signedIn(locale);
  try {
    await moderationRepo.blockMember(getPrisma(), user.id, String(form.get('userId') ?? ''));
  } catch (error) {
    if (!(error instanceof ModerationError)) throw error;
  }
  revalidatePath('/[locale]/buddy', 'layout');
  redirect(`/${locale}/buddy?toast=blocked`);
}

export async function unblockAction(form: FormData) {
  const locale = localeOf(form);
  const user = await signedIn(locale);
  await moderationRepo.unblockMember(getPrisma(), user.id, String(form.get('userId') ?? ''));
  revalidatePath('/[locale]/buddy', 'layout');
  redirect(`/${locale}/buddy/mine?toast=unblocked`);
}
