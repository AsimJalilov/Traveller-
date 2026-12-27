import 'server-only';
import type { NextResponse } from 'next/server';
import { REQUEST_LIMITS, type LimitRule } from '@travelapp/core';
import { DiscountCodeError, type CodeDetail, type PublicCode } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import type { AppUser } from '@/lib/auth/session';
import { discountCodesEnabled } from '@/lib/discount-codes';
import { clientIp, withinLimit } from '@/lib/rate-limit';

const STATUS: Record<string, number> = {
  not_found: 404,
  phone_required: 403,
  suspended: 403,
  terms_required: 403,
  not_revealed: 403,
  own_code: 403,
  duplicate: 409,
  active_limit: 409,
  already_claimed: 409,
  claim_limit: 409,
  locked_after_reveal: 409,
  already_reported: 409,
  wrong_kind: 409,
  invalid: 400,
};

/** `DiscountCodeError` → the spec's status and body (`duplicate` carries the existing id). */
export function discountErrorResponse(e: DiscountCodeError): NextResponse {
  if (e.code === 'daily_limit')
    return apiJson({ error: 'rate_limited', limit: 'daily' }, { status: 429 });
  if (e.code === 'invalid' || (e.code === 'locked_after_reveal' && e.extra.errors)) {
    const errors = e.extra.errors ?? {};
    const first = Object.values(errors)[0];
    return apiJson(
      {
        error: e.code === 'invalid' ? (first ?? 'invalid') : e.code,
        errors,
        ...(e.extra.matches ? { matches: e.extra.matches } : {}),
      },
      { status: STATUS[e.code] ?? 400 },
    );
  }
  return apiJson(
    { error: e.code, ...(e.code === 'duplicate' && e.extra.id ? { id: e.extra.id } : {}) },
    { status: STATUS[e.code] ?? 400 },
  );
}

/** Signed-in route: flag check (404 when off), bearer user, body, DiscountCodeError mapping. */
export async function dcRoute(
  req: Request,
  fn: (ctx: { user: AppUser; body: Record<string, unknown> }) => Promise<NextResponse>,
  opts: { body?: boolean } = {},
): Promise<NextResponse> {
  if (!discountCodesEnabled()) return apiError('not_found', 404);
  const user = await apiUser(req);
  if (user instanceof Response) return user;
  let body: Record<string, unknown> = {};
  if (opts.body) {
    const b = await apiBody(req);
    if (!b) return apiError('invalid', 400);
    body = b;
  }
  try {
    return await fn({ user, body });
  } catch (e) {
    if (e instanceof DiscountCodeError) return discountErrorResponse(e);
    throw e;
  }
}

export async function limited(rule: LimitRule, subject: string) {
  return (await withinLimit(rule, subject)) ? null : apiError('rate_limited', 429);
}

export async function revealLimited(userId: string) {
  return (
    (await limited(REQUEST_LIMITS.discountCodeReveal, `user:${userId}`)) ??
    (await limited(REQUEST_LIMITS.discountCodeRevealIp, `ip:${await clientIp()}`))
  );
}

/** List item: never the code unless the viewer may see it (PublicCode already enforces it). */
export function codeView(c: PublicCode | CodeDetail) {
  const base = {
    id: c.id,
    category: c.category,
    brand: c.brand,
    validUntil: c.validUntil,
    percent: c.percent,
    conditions: c.conditions,
    kind: c.kind,
    status: c.status,
    worked: c.summary.worked,
    failed: c.summary.failed,
    stale: c.stale,
    posterWorked: c.posterWorked,
    isOwner: c.isOwner,
    revealed: c.revealedByViewer || c.claimedByViewer || c.isOwner,
    claimedByViewer: c.claimedByViewer,
    claimed: c.claimed,
    feedback: c.viewerFeedback,
    reported: c.viewerReported,
    ...(c.code !== null ? { code: c.code } : {}),
  };
  return 'owner' in c ? { ...base, owner: c.owner } : base;
}
