'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { parseForm, type FieldErrors } from '@travelapp/core';
import { reportResolutionSchema } from '@travelapp/core/buddy';
import { ModerationError, getPrisma, moderationRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser, isStaff } from '@/lib/auth/session';

export type ReportAdminState = { errors?: FieldErrors } | null;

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

const refresh = () => {
  revalidatePath('/[locale]/admin', 'layout');
  revalidatePath('/[locale]/buddy', 'layout');
};

export async function resolveReportAction(
  _prev: ReportAdminState,
  form: FormData,
): Promise<ReportAdminState> {
  await staffOrThrow();
  const locale = localeOf(form);
  const id = String(form.get('id') ?? '');
  const parsed = parseForm(reportResolutionSchema, {
    action: String(form.get('action') ?? ''),
    note: String(form.get('note') ?? ''),
    hasPlan: form.get('hasPlan') === '1',
  });
  if (!parsed.ok) return { errors: parsed.errors };
  try {
    await moderationRepo.adminResolveReport(getPrisma(), id, parsed.data.action, parsed.data.note);
  } catch (error) {
    if (error instanceof ModerationError)
      return { errors: { _form: error.code === 'resolved' ? 'resolved' : 'noPlan' } };
    throw error;
  }
  refresh();
  redirect(`/${locale}/admin/reports/${id}?toast=resolved`);
}

export async function unhidePlanAction(form: FormData) {
  await staffOrThrow();
  const locale = localeOf(form);
  await moderationRepo.adminUnhidePlan(getPrisma(), String(form.get('planId') ?? ''));
  refresh();
  redirect(`/${locale}/admin/reports/${String(form.get('id') ?? '')}?toast=unhidden`);
}

export async function liftSuspensionAction(form: FormData) {
  await staffOrThrow();
  const locale = localeOf(form);
  await moderationRepo.liftSuspension(getPrisma(), String(form.get('userId') ?? ''));
  refresh();
  redirect(`/${locale}/admin/reports/${String(form.get('id') ?? '')}?toast=unsuspended`);
}
