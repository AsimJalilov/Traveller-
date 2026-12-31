'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { REQUEST_LIMITS } from '@travelapp/core';
import { isLocale, type Locale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { addPlanItem, deletePlanItem, movePlanItem, updatePlanItem } from '@/lib/day-plan';
import { withinLimit } from '@/lib/rate-limit';

/** Gün-gün plan: web forms (the app uses /api/v1/trips/:id/plan…). */

export type PlanFormState = {
  ok?: boolean;
  /** Bumps on every successful save so the form can close itself. */
  savedAt?: number;
  errors?: Record<string, string>;
  error?: string;
  limit?: number;
} | null;

function localeOf(form: FormData): Locale {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
}

const str = (form: FormData, k: string) => {
  const v = form.get(k);
  return typeof v === 'string' ? v : '';
};

const planPath = (locale: Locale, tripId: string) => `/${locale}/trips/${tripId}/plan`;

async function userOrRedirect(locale: Locale, tripId: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(planPath(locale, tripId))}`);
  return user;
}

function revalidate(locale: Locale, tripId: string) {
  revalidatePath(planPath(locale, tripId));
  revalidatePath(`/${locale}/trips/${tripId}`);
}

/** Add (no `itemId`) or edit an item from the sheet form. */
export async function savePlanItemAction(
  _prev: PlanFormState,
  form: FormData,
): Promise<PlanFormState> {
  const locale = localeOf(form);
  const tripId = str(form, 'tripId');
  const user = await userOrRedirect(locale, tripId);
  if (!(await withinLimit(REQUEST_LIMITS.tripPlan, `user:${user.id}`)))
    return { error: 'rate_limited' };
  const raw = {
    title: str(form, 'title'),
    startTime: str(form, 'startTime'),
    endTime: str(form, 'endTime'),
    category: str(form, 'category'),
    place: str(form, 'place'),
    note: str(form, 'note'),
    day: str(form, 'day'),
  };
  const itemId = str(form, 'itemId');
  const r = itemId
    ? await updatePlanItem(user.id, tripId, itemId, raw, locale)
    : await addPlanItem(user.id, tripId, raw, locale);
  if (!r.ok) return { error: r.error, errors: r.errors, limit: r.limit };
  revalidate(locale, tripId);
  return { ok: true, savedAt: Date.now() };
}

/** "Yuxarı" / "Aşağı" (`direction`) or "Başqa günə köçür" (`day`: 1…N or `none`). */
export async function movePlanItemAction(form: FormData) {
  const locale = localeOf(form);
  const tripId = str(form, 'tripId');
  const user = await userOrRedirect(locale, tripId);
  const direction = str(form, 'direction');
  const dayRaw = str(form, 'day');
  let error: string | null = null;
  if (!(await withinLimit(REQUEST_LIMITS.tripPlan, `user:${user.id}`))) error = 'rate_limited';
  else {
    const body =
      direction === 'up' || direction === 'down'
        ? { direction }
        : { day: dayRaw === 'none' ? null : Number(dayRaw) };
    const r = await movePlanItem(user.id, tripId, str(form, 'itemId'), body);
    if (!r.ok) error = r.error;
  }
  revalidate(locale, tripId);
  const anchor = str(form, 'itemId') ? `#item-${str(form, 'itemId')}` : '';
  redirect(`${planPath(locale, tripId)}${error ? `?error=${error}` : ''}${anchor}`);
}

/** Delete (confirm dialog posts `itemId`). */
export async function deletePlanItemAction(form: FormData) {
  const locale = localeOf(form);
  const tripId = str(form, 'tripId');
  const user = await userOrRedirect(locale, tripId);
  let error: string | null = null;
  if (!(await withinLimit(REQUEST_LIMITS.tripPlan, `user:${user.id}`))) error = 'rate_limited';
  else {
    const r = await deletePlanItem(user.id, tripId, str(form, 'itemId'));
    if (!r.ok && r.error !== 'not_found') error = r.error;
  }
  revalidate(locale, tripId);
  redirect(`${planPath(locale, tripId)}${error ? `?error=${error}` : ''}`);
}
