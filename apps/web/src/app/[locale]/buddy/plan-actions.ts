'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { REQUEST_LIMITS, parseForm, type FieldErrors } from '@travelapp/core';
import {
  isBuddyVerified,
  joinRequestInputSchema,
  tripPlanInputSchema,
} from '@travelapp/core/buddy';
import { JoinError, PlanLimitError, buddyRepo, getPrisma, planRepo } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { withinLimit } from '@/lib/rate-limit';

export type PlanFormState = { errors?: FieldErrors } | null;

const localeOf = (form: FormData) => {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
};

const refresh = () => revalidatePath('/[locale]/buddy', 'layout');

/**
 * Plans and requests are for verified adults with a name others can see.
 * Anyone else is sent to the step they are missing.
 */
async function readyMember(locale: string, next: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}${next}`)}`);
  if (!isBuddyVerified(await buddyRepo.trustFacts(getPrisma(), user.id)))
    redirect(`/${locale}/buddy/verify`);
  if (!user.displayName?.trim()) redirect(`/${locale}/profile`);
  return user;
}

export async function createPlanAction(
  _prev: PlanFormState,
  form: FormData,
): Promise<PlanFormState> {
  const locale = localeOf(form);
  const user = await readyMember(locale, '/buddy/plans/new');
  const parsed = parseForm(tripPlanInputSchema(new Date()), {
    destinationCode: String(form.get('destination') ?? ''),
    city: String(form.get('city') ?? ''),
    startDate: String(form.get('start') ?? ''),
    endDate: String(form.get('end') ?? ''),
    spots: String(form.get('spots') ?? ''),
    budgetUsd: String(form.get('budget') ?? ''),
    description: String(form.get('description') ?? ''),
  });
  if (!parsed.ok) return { errors: parsed.errors };
  const db = getPrisma();
  if (!(await db.country.findUnique({ where: { code: parsed.data.destinationCode } })))
    return { errors: { destinationCode: 'destination' } };
  if (!(await withinLimit(REQUEST_LIMITS.planCreate, user.id)))
    return { errors: { _form: 'limit' } };
  let id: string;
  try {
    id = (await planRepo.createPlan(db, user.id, parsed.data)).id;
  } catch (error) {
    if (error instanceof PlanLimitError) return { errors: { _form: 'limit' } };
    throw error;
  }
  refresh();
  redirect(`/${locale}/buddy/plans/${id}?toast=created`);
}

export async function joinPlanAction(_prev: PlanFormState, form: FormData): Promise<PlanFormState> {
  const locale = localeOf(form);
  const planId = String(form.get('planId') ?? '');
  const user = await readyMember(locale, `/buddy/plans/${planId}`);
  const parsed = parseForm(joinRequestInputSchema, { message: String(form.get('message') ?? '') });
  if (!parsed.ok) return { errors: parsed.errors };
  if (!(await withinLimit(REQUEST_LIMITS.joinRequest, user.id)))
    return { errors: { _form: 'limit' } };
  try {
    await planRepo.requestToJoin(getPrisma(), planId, user.id, parsed.data.message);
  } catch (error) {
    if (error instanceof JoinError) return { errors: { _form: `join.${error.code}` } };
    throw error;
  }
  refresh();
  redirect(`/${locale}/buddy/plans/${planId}?toast=requested`);
}

/** Owner: accept or decline one request. */
export async function decideRequestAction(form: FormData) {
  const locale = localeOf(form);
  const planId = String(form.get('planId') ?? '');
  const user = await readyMember(locale, `/buddy/plans/${planId}`);
  const accept = form.get('decision') === 'accept';
  let to = `/${locale}/buddy/plans/${planId}?toast=${accept ? 'accepted' : 'declined'}`;
  try {
    await planRepo.decideRequest(getPrisma(), user.id, String(form.get('requestId') ?? ''), accept);
  } catch (error) {
    if (!(error instanceof JoinError)) throw error;
    to = `/${locale}/buddy/plans/${planId}?error=${error.code}`;
  }
  refresh();
  redirect(to);
}

/** Requester: withdraw a pending or accepted request. Verification isn't needed to leave. */
export async function cancelRequestAction(form: FormData) {
  const locale = localeOf(form);
  const planId = String(form.get('planId') ?? '');
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  let to = `/${locale}/buddy/plans/${planId}?toast=cancelled`;
  try {
    await planRepo.cancelRequest(getPrisma(), user.id, String(form.get('requestId') ?? ''));
  } catch (error) {
    if (!(error instanceof JoinError)) throw error;
    to = `/${locale}/buddy/plans/${planId}?error=${error.code}`;
  }
  refresh();
  redirect(to);
}

/** Owner: close the plan. Closing is always allowed, verified or not. */
export async function closePlanAction(form: FormData) {
  const locale = localeOf(form);
  const planId = String(form.get('planId') ?? '');
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in`);
  let to = `/${locale}/buddy/plans/${planId}?toast=closed`;
  try {
    await planRepo.closePlan(getPrisma(), user.id, planId);
  } catch (error) {
    if (!(error instanceof JoinError)) throw error;
    to = `/${locale}/buddy/plans/${planId}?error=${error.code}`;
  }
  refresh();
  redirect(to);
}
