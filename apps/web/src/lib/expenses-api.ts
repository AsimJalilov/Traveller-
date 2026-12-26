import 'server-only';
import { NextResponse } from 'next/server';
import { REQUEST_LIMITS, type FieldErrors } from '@travelapp/core';
import { ExpenseError, expenseRepo, getPrisma } from '@travelapp/db';
import type { Locale } from '@travelapp/i18n';
import { apiBody, apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import type { AppUser } from '@/lib/auth/session';
import { expenseErrorText, inviteList, ledgerView, limitText, previewRates } from '@/lib/expenses';
import { withinLimit } from '@/lib/rate-limit';

const STATUS: Record<string, number> = {
  not_found: 404,
  invite_invalid: 410,
  read_only: 403,
  not_allowed: 403,
  expense_limit: 403,
  participant_limit: 403,
  currency_locked: 409,
  balance_not_zero: 409,
  name_required: 400,
  rate_error: 503,
  invalid: 400,
};

/** ExpenseError → `{ error, message, limit?, premium? }` with the matching status. */
export function expenseApiError(e: unknown, locale: Locale) {
  if (!(e instanceof ExpenseError)) {
    console.error('[api] expenses failed', e instanceof Error ? e.message : e);
    return apiError('server_error', 500);
  }
  const limit = e.code === 'expense_limit' || e.code === 'participant_limit';
  return apiJson(
    {
      error: e.code,
      message: limit ? limitText(locale, e) : expenseErrorText(locale, e.code),
      ...(limit ? { limit: e.extra.limit ?? null, premium: !!e.extra.premium } : {}),
    },
    { status: STATUS[e.code] ?? 400 },
  );
}

export const fieldErrors = (locale: Locale, errors: FieldErrors) =>
  apiJson(
    {
      error: 'invalid',
      errors,
      message: expenseErrorText(locale, Object.values(errors)[0] ?? 'invalid'),
    },
    { status: 400 },
  );

interface Handler {
  user: AppUser;
  locale: Locale;
  body: Record<string, unknown>;
}

/**
 * Bearer user (401), write budget (429) for anything but GET, JSON body for POST/PATCH, then
 * `fn`; ExpenseErrors become their status codes.
 */
export async function expenseRoute(
  req: Request,
  fn: (h: Handler) => Promise<Response>,
  opts: { write?: boolean; needsBody?: boolean; limit?: 'expenses' | 'expenseJoin' } = {},
): Promise<Response> {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const locale = apiLocale(req, user.locale);
  const write = opts.write ?? req.method !== 'GET';
  if (write && !(await withinLimit(REQUEST_LIMITS[opts.limit ?? 'expenses'], `user:${user.id}`)))
    return apiError('rate_limited', 429);
  let body: Record<string, unknown> = {};
  if (opts.needsBody ?? (req.method === 'POST' || req.method === 'PATCH')) {
    const b = await apiBody(req);
    if (!b) return apiError('invalid_body', 400);
    body = b;
  }
  try {
    return await fn({ user, locale, body });
  } catch (e) {
    return expenseApiError(e, locale);
  }
}

/** The full ledger as JSON (same data the web page shows; no user ids, e-mails or phones). */
export async function ledgerJson(ledgerId: string, user: AppUser, locale: Locale) {
  const db = getPrisma();
  const ctx = await expenseRepo.getLedger(db, ledgerId, user.id);
  if (!ctx) return null;
  const view = ledgerView(ctx, locale, await expenseRepo.ledgerUsage(db, ctx));
  const [invites, rates] = await Promise.all([
    inviteList(ctx, user.id, locale),
    view.writable ? previewRates(view.currency, view.today) : Promise.resolve([]),
  ]);
  return {
    ...view,
    invites,
    rates: rates.map((r) => ({ currency: r.currency, rateMicros: r.rateMicros })),
  };
}

export async function ledgerResponse(
  ledgerId: string,
  user: AppUser,
  locale: Locale,
  status = 200,
) {
  const json = await ledgerJson(ledgerId, user, locale);
  return json ? apiJson({ ledger: json }, { status }) : apiError('not_found', 404);
}
