import 'server-only';
import type { NextResponse } from 'next/server';
import { TravelTipError, type PublicTip, type TipDetail } from '@travelapp/db';
import { highlightRanges } from '@travelapp/core';
import type { Locale } from '@travelapp/i18n';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import type { AppUser } from '@/lib/auth/session';
import {
  tipErrorStatus,
  toTipCard,
  travelTipsEnabled,
  type SubmitResult,
  type TipCard,
  type TipVisa,
} from '@/lib/travel-tips';

/** Signed-in route: flag check (404 when off), bearer user, body, TravelTipError mapping. */
export async function tipRoute(
  req: Request,
  fn: (ctx: { user: AppUser; body: Record<string, unknown> }) => Promise<NextResponse>,
  opts: { body?: boolean } = {},
): Promise<NextResponse> {
  if (!travelTipsEnabled()) return apiError('not_found', 404);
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
    if (e instanceof TravelTipError) return apiError(e.code, tipErrorStatus(e.code));
    throw e;
  }
}

/** API item: the card with `highlights: { title, city, excerpt }` (ranges on the plain text). */
export function apiTip(c: TipCard) {
  const { titleRanges, cityRanges, excerptRanges, ...rest } = c;
  return { ...rest, highlights: { title: titleRanges, city: cityRanges, excerpt: excerptRanges } };
}

/** Full tip for the tip screen: the card plus the body and, for the author, the status reason. */
export function apiTipDetail(
  t: TipDetail,
  locale: Locale,
  visa: Map<string, TipVisa | null>,
  terms: readonly string[] = [],
) {
  return {
    ...apiTip(toTipCard(t, locale, { visa, terms })),
    body: t.body,
    bodyHighlights: highlightRanges(t.body, terms),
    statusReason: t.isOwner ? t.statusReason : null,
    publishedAt: t.publishedAt,
  };
}

export const apiTips = (
  list: readonly PublicTip[],
  locale: Locale,
  visa: Map<string, TipVisa | null>,
  terms: readonly string[],
) => list.map((t) => apiTip(toTipCard(t, locale, { visa, terms })));

export function submitResponse(r: SubmitResult, okStatus: number, extra: () => Promise<unknown>) {
  if (r.ok) return extra().then((tip) => apiJson({ tip }, { status: okStatus }));
  if (r.error === 'tip_refused')
    return Promise.resolve(
      apiJson({ error: 'tip_refused', errors: r.errors ?? [] }, { status: 422 }),
    );
  return Promise.resolve(apiError(r.error, r.status));
}
