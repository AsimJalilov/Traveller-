'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { REQUEST_LIMITS, formatInviteCode, type FieldErrors } from '@travelapp/core';
import { ExpenseError, expenseRepo, getPrisma } from '@travelapp/db';
import { getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import {
  convertExpense,
  expenseErrorText,
  ledgerPath,
  limitText,
  previewFor,
  type InvitePreview,
} from '@/lib/expenses';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { inviteBaseUrl } from '@/lib/invite-url';

/** Result of an expense action; the client refreshes the page on `ok`. */
export type ExpenseActionResult =
  | { ok: true; id?: string; status?: string }
  | {
      ok: false;
      code: string;
      message: string;
      errors?: FieldErrors;
      /** Plan limit reached (participants / expenses): Premium link for the owner. */
      limit?: { premium: boolean };
    };

const loc = (l: string): Locale => (isLocale(l) ? l : 'az');

function fail(locale: Locale, e: unknown): ExpenseActionResult {
  if (e instanceof ExpenseError) {
    const limit = e.code === 'expense_limit' || e.code === 'participant_limit';
    return {
      ok: false,
      code: e.code,
      message: limit ? limitText(locale, e) : expenseErrorText(locale, e.code),
      ...(limit ? { limit: { premium: !!e.extra.premium } } : {}),
    };
  }
  console.error('[expenses] action failed', e instanceof Error ? e.message : e);
  return { ok: false, code: 'generic', message: expenseErrorText(locale, 'generic') };
}

/** Signed-in user within the write budget, then the action; `revalidate` the ledger page. */
async function run(
  locale: Locale,
  fn: (userId: string) => Promise<ExpenseActionResult>,
): Promise<ExpenseActionResult> {
  const user = await getCurrentUser();
  if (!user)
    return { ok: false, code: 'unauthorized', message: expenseErrorText(locale, 'generic') };
  if (!(await withinLimit(REQUEST_LIMITS.expenses, `user:${user.id}`)))
    return { ok: false, code: 'rate_limited', message: expenseErrorText(locale, 'rate_limited') };
  try {
    const r = await fn(user.id);
    revalidatePath('/[locale]/trips/[id]/expenses', 'page');
    revalidatePath('/[locale]/buddy/plans/[id]/expenses', 'page');
    return r;
  } catch (e) {
    return fail(locale, e);
  }
}

const formErrors = (locale: Locale, r: { ok: false; errors: FieldErrors }): ExpenseActionResult => {
  const first = Object.values(r.errors)[0] ?? 'invalid';
  return { ok: false, code: first, message: expenseErrorText(locale, first), errors: r.errors };
};

/** "Xərcləri bölməyə başla" (trip owner / plan owner), with the trip currency. */
export async function startLedgerAction(form: FormData) {
  const locale = loc(String(form.get('locale') ?? ''));
  const tripId = String(form.get('tripId') ?? '');
  const planId = String(form.get('planId') ?? '');
  const ref = tripId ? { tripId } : { planId };
  const back = tripId
    ? `/${locale}/trips/${tripId}/expenses`
    : `/${locale}/buddy/plans/${planId}/expenses`;
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(back)}`);
  if (!(await withinLimit(REQUEST_LIMITS.expenses, `user:${user.id}`)))
    redirect(`${back}?error=rate_limited`);
  let id: string | null = null;
  let error: string | null = null;
  try {
    id = await expenseRepo.createLedger(
      getPrisma(),
      user.id,
      ref,
      String(form.get('currency') ?? ''),
      String(form.get('displayName') ?? ''),
    );
  } catch (e) {
    error = e instanceof ExpenseError ? e.code : 'generic';
  }
  redirect(id ? `${back}?toast=created` : error ? `${back}?error=${error}` : back);
}

export async function setCurrencyAction(locale: string, ledgerId: string, currency: string) {
  const l = loc(locale);
  return run(l, async (userId) => {
    await expenseRepo.setLedgerCurrency(getPrisma(), ledgerId, userId, currency);
    return { ok: true };
  });
}

/** Add (expenseId null) or edit an expense. */
export async function saveExpenseAction(
  locale: string,
  ledgerId: string,
  expenseId: string | null,
  raw: Record<string, unknown>,
) {
  const l = loc(locale);
  return run(l, async (userId) => {
    const db = getPrisma();
    const r = expenseId
      ? await expenseRepo.updateExpense(db, ledgerId, expenseId, userId, raw, {
          convert: convertExpense,
        })
      : await expenseRepo.addExpense(db, ledgerId, userId, raw, { convert: convertExpense });
    return r.ok ? { ok: true, id: r.id } : formErrors(l, r);
  });
}

export async function deleteExpenseAction(locale: string, ledgerId: string, expenseId: string) {
  return run(loc(locale), async (userId) => {
    await expenseRepo.deleteExpense(getPrisma(), ledgerId, expenseId, userId);
    return { ok: true };
  });
}

export async function settleAction(
  locale: string,
  ledgerId: string,
  t: { fromId: string; toId: string; amountCents: number },
) {
  return run(loc(locale), async (userId) => {
    const s = await expenseRepo.createSettlement(getPrisma(), ledgerId, userId, t);
    return { ok: true, id: s.id, status: s.status };
  });
}

export async function decideSettlementAction(
  locale: string,
  ledgerId: string,
  settlementId: string,
  decision: 'confirm' | 'decline',
) {
  return run(loc(locale), async (userId) => {
    const status = await expenseRepo.decideSettlement(
      getPrisma(),
      ledgerId,
      settlementId,
      userId,
      decision === 'decline' ? 'decline' : 'confirm',
    );
    return { ok: true, status };
  });
}

export async function undoSettlementAction(locale: string, ledgerId: string, settlementId: string) {
  return run(loc(locale), async (userId) => {
    await expenseRepo.undoSettlement(getPrisma(), ledgerId, settlementId, userId);
    return { ok: true };
  });
}

export async function addNameAction(locale: string, ledgerId: string, name: string) {
  const l = loc(locale);
  return run(l, async (userId) => {
    const r = await expenseRepo.addNameParticipant(getPrisma(), ledgerId, userId, name);
    return r.ok ? { ok: true, id: r.id } : formErrors(l, r);
  });
}

export async function removeParticipantAction(
  locale: string,
  ledgerId: string,
  participantId: string,
) {
  return run(loc(locale), async (userId) => {
    await expenseRepo.removeParticipant(getPrisma(), ledgerId, participantId, userId);
    return { ok: true };
  });
}

export async function setNotifyAction(locale: string, ledgerId: string, notify: boolean) {
  return run(loc(locale), async (userId) => {
    await expenseRepo.setNotify(getPrisma(), ledgerId, userId, notify);
    return { ok: true };
  });
}

export async function leaveLedgerAction(locale: string, ledgerId: string) {
  return run(loc(locale), async (userId) => {
    await expenseRepo.leaveLedger(getPrisma(), ledgerId, userId);
    return { ok: true };
  });
}

export type InviteActionResult =
  | { ok: true; url: string; code: string; codeDisplay: string; maxUses: number; expiresAt: string }
  | Extract<ExpenseActionResult, { ok: false }>;

export async function createInviteAction(
  locale: string,
  ledgerId: string,
  raw: { ttlDays: number; maxUses: number; participantId?: string | null },
): Promise<InviteActionResult> {
  const l = loc(locale);
  let out: InviteActionResult | null = null;
  const r = await run(l, async (userId) => {
    const c = await expenseRepo.createInvite(getPrisma(), ledgerId, userId, raw);
    if (!c.ok) return formErrors(l, c);
    out = {
      ok: true,
      url: `${await inviteBaseUrl()}/${l}/expenses/join/${c.invite.token}`,
      code: c.invite.code,
      codeDisplay: formatInviteCode(c.invite.code),
      maxUses: c.invite.maxUses,
      expiresAt: c.invite.expiresAt.toISOString(),
    };
    return { ok: true };
  });
  if (!r.ok) return r;
  return out ?? { ok: false, code: 'generic', message: expenseErrorText(l, 'generic') };
}

export async function revokeInviteAction(locale: string, ledgerId: string, inviteId: string) {
  return run(loc(locale), async (userId) => {
    await expenseRepo.revokeInvite(getPrisma(), ledgerId, inviteId, userId);
    return { ok: true };
  });
}

/** Buddy plan: an accepted member joins the plan's ledger. */
export async function joinPlanLedgerAction(form: FormData) {
  const locale = loc(String(form.get('locale') ?? ''));
  const planId = String(form.get('planId') ?? '');
  const back = `/${locale}/buddy/plans/${planId}/expenses`;
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(back)}`);
  if (!(await withinLimit(REQUEST_LIMITS.expenses, `user:${user.id}`)))
    redirect(`/${locale}/buddy/plans/${planId}?error=rate_limited`);
  try {
    await expenseRepo.joinPlanLedger(getPrisma(), planId, user.id, {
      displayName: String(form.get('displayName') ?? ''),
    });
  } catch (e) {
    const code = e instanceof ExpenseError ? e.code : 'generic';
    redirect(`/${locale}/buddy/plans/${planId}/expenses?error=${code}`);
  }
  redirect(`${back}?toast=joined`);
}

// ---------- Invite preview / accept (join pages) ----------

async function joinBudget(userId: string) {
  return (
    (await withinLimit(REQUEST_LIMITS.expenseJoin, `user:${userId}`)) &&
    (await withinLimit(REQUEST_LIMITS.expenseJoin, `ip:${await clientIp()}`))
  );
}

/** The code form: shows the same preview as the link (signed-in users only). */
export async function previewInviteCodeAction(
  locale: string,
  code: string,
): Promise<InvitePreview> {
  const l = loc(locale);
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: 'unauthorized', message: expenseErrorText(l, 'generic') };
  if (!(await joinBudget(user.id)))
    return { ok: false, code: 'rate_limited', message: expenseErrorText(l, 'rate_limited') };
  return previewFor(l, user.id, { code });
}

export async function acceptInviteAction(
  locale: string,
  secret: { token?: string; code?: string },
  displayName: string,
): Promise<ExpenseActionResult & { path?: string }> {
  const l = loc(locale);
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: 'unauthorized', message: expenseErrorText(l, 'generic') };
  if (!(await joinBudget(user.id)))
    return { ok: false, code: 'rate_limited', message: expenseErrorText(l, 'rate_limited') };
  try {
    const db = getPrisma();
    const r = await expenseRepo.acceptInvite(db, user.id, { ...secret, displayName });
    const ctx = await expenseRepo.getLedger(db, r.ledgerId, user.id);
    const path = ctx ? ledgerPath(l, ctx.subject) : `/${l}/trips`;
    return { ok: true, path: `${path}?toast=joined` };
  } catch (e) {
    const r = fail(l, e);
    if (r.ok) return r;
    const t = getMessages(l).expenses;
    // The joiner is not the owner: no Premium link, just "the list is full".
    if (r.code === 'participant_limit') return { ok: false, code: r.code, message: t.inviteFull };
    if (r.code === 'invite_invalid') return { ...r, message: t.inviteInvalid };
    return r;
  }
}
