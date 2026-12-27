import 'server-only';
import {
  discountToday,
  isDiscountCodeCategory,
  isDiscountSort,
  type DiscountCodeCategory,
  type DiscountSort,
} from '@travelapp/core';
import type { CodeDetail, PublicCode } from '@travelapp/db';
import { formatDate, type Locale, type Messages } from '@travelapp/i18n';

/**
 * Endirim kodları on the web. On by default (owner, 28 Dec 2026); `DISCOUNT_CODES_ENABLED=false`
 * is the kill switch: routes answer 404 and the nav items are hidden.
 */
export function discountCodesEnabled(env: Record<string, string | undefined> = process.env) {
  return env.DISCOUNT_CODES_ENABLED?.trim().toLowerCase() !== 'false';
}

/** What a card needs, as plain JSON for client components (no ids of other users). */
export interface CardCode {
  id: string;
  category: DiscountCodeCategory;
  brand: string;
  validUntil: string;
  /** Formatted on the server ("5 fevral 2027"), so server and browser render the same text. */
  expiryLabel: string;
  /** Days left until the expiry (Asia/Baku day), 0 = ends today. */
  daysLeft: number;
  percent: number;
  conditions: string;
  kind: 'public' | 'single_use';
  status: string;
  worked: number;
  failed: number;
  stale: boolean;
  posterWorked: number;
  isOwner: boolean;
  code: string | null;
  revealed: boolean;
  claimedByViewer: boolean;
  claimed: boolean;
  feedback: 'worked' | 'failed' | null;
  reported: boolean;
}

export function toCard(c: PublicCode, locale: Locale, now = new Date()): CardCode {
  const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
  return {
    id: c.id,
    category: c.category,
    brand: c.brand,
    validUntil: c.validUntil,
    expiryLabel: formatDate(locale, new Date(`${c.validUntil}T00:00:00Z`)),
    daysLeft: Math.round((day(c.validUntil) - day(discountToday(now))) / 86_400_000),
    percent: c.percent,
    conditions: c.conditions,
    kind: c.kind,
    status: c.status,
    worked: c.summary.worked,
    failed: c.summary.failed,
    stale: c.stale,
    posterWorked: c.posterWorked,
    isOwner: c.isOwner,
    code: c.code,
    revealed: c.revealedByViewer || c.claimedByViewer || c.isOwner,
    claimedByViewer: c.claimedByViewer,
    claimed: c.claimed,
    feedback: c.viewerFeedback,
    reported: c.viewerReported,
  };
}

export type DetailCard = CardCode & {
  owner: CodeDetail['owner'];
  statusReason: string | null;
};

export interface ListParams {
  category: DiscountCodeCategory | null;
  brand: string | null;
  q: string | null;
  sort: DiscountSort;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseListParams(sp: Record<string, string | string[] | undefined>): ListParams {
  const category = one(sp.category);
  const brand = one(sp.brand)?.trim().toLowerCase();
  const sort = one(sp.sort);
  const q = one(sp.q)?.trim().slice(0, 80);
  return {
    category: isDiscountCodeCategory(category) ? category : null,
    brand:
      isDiscountCodeCategory(category) && brand && /^[\p{L}\p{N}'’]{1,40}$/u.test(brand)
        ? brand
        : null,
    q: q || null,
    sort: isDiscountSort(sort) ? sort : 'best',
  };
}

/** `/az/discount-codes?category=airline&brand=azal` from params (empty ones dropped). */
export function listHref(
  locale: string,
  p: Partial<ListParams> & { cursor?: string | null },
): string {
  const q = new URLSearchParams();
  if (p.category) q.set('category', p.category);
  if (p.category && p.brand) q.set('brand', p.brand);
  if (p.q) q.set('q', p.q);
  if (p.sort && p.sort !== 'best') q.set('sort', p.sort);
  const s = q.toString();
  return `/${locale}/discount-codes${s ? `?${s}` : ''}`;
}

type DcT = Messages['discountCodes'];

/** User-facing text for a field or API error code (falls back to the generic action error). */
export function discountErrorText(t: DcT, code: string | undefined): string {
  if (!code) return t.errors.actionError;
  const map: Record<string, string> = {
    phone_required: t.errors.phoneRequired,
    suspended: t.errors.suspended,
    terms_required: t.errors.termsRequired,
    duplicate: t.errors.duplicate,
    active_limit: t.errors.activeLimit,
    daily_limit: t.errors.dailyLimit,
    rate_limited: t.errors.rateLimited,
    already_claimed: t.errors.alreadyClaimed,
    claim_limit: t.errors.claimLimit,
    locked_after_reveal: t.errors.lockedAfterReveal,
    lockedAfterReveal: t.errors.lockedAfterReveal,
    not_found: t.errors.gone,
    own_code: t.errors.ownCode,
    not_revealed: t.errors.notRevealed,
    already_reported: t.report.already,
    wrong_kind: t.errors.actionError,
    invalid: t.errors.invalid,
  };
  return map[code] ?? (t.errors as Record<string, string>)[code] ?? t.errors.actionError;
}

/** `?next=` after phone verification: only the discount-code list or form of this locale. */
export function discountNextPath(locale: string, raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const re = new RegExp(`^/${locale}/discount-codes(?:/new)?(?:\\?category=[a-z]{2,10})?$`);
  return re.test(raw) ? raw : null;
}
