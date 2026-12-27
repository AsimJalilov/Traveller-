import type { Api } from './api-core';

/** Endirim kodları client (`/api/v1/discount-codes`). The code is sent only after reveal / claim. */
export type DiscountCategory = 'hotel' | 'airline' | 'tour' | 'bus' | 'train';
export const DISCOUNT_CATEGORIES: readonly DiscountCategory[] = [
  'hotel',
  'airline',
  'tour',
  'bus',
  'train',
];
export type DiscountSort = 'best' | 'newest' | 'expiring' | 'percent';
export const DISCOUNT_SORTS: readonly DiscountSort[] = ['best', 'newest', 'expiring', 'percent'];
export const DISCOUNT_REASONS = [
  'not_transferable',
  'personal_data',
  'scam',
  'sale',
  'link',
  'takedown',
  'inappropriate',
  'other',
] as const;
export type DiscountReason = (typeof DISCOUNT_REASONS)[number];

export interface DiscountCode {
  id: string;
  category: DiscountCategory;
  brand: string;
  validUntil: string;
  percent: number;
  conditions: string;
  kind: 'public' | 'single_use';
  status: string;
  worked: number;
  failed: number;
  stale: boolean;
  posterWorked: number;
  isOwner: boolean;
  revealed: boolean;
  claimedByViewer: boolean;
  claimed: boolean;
  feedback: 'worked' | 'failed' | null;
  reported: boolean;
  code?: string;
  owner?: {
    statusReason: string | null;
    reveals: number;
    worked: number;
    failed: number;
    revealedEver: boolean;
  } | null;
}

export interface DiscountList {
  items: DiscountCode[];
  total: number;
  nextCursor: string | null;
  brands?: { key: string; label: string; count: number }[];
}

export interface MyDiscountCode {
  id: string;
  category: DiscountCategory;
  brand: string;
  code: string;
  validUntil: string;
  percent: number;
  conditions: string;
  kind: 'public' | 'single_use';
  status: string;
  statusReason: string | null;
  reveals: number;
  worked: number;
  failed: number;
  editable: boolean;
  revealedEver: boolean;
}

export interface MyDiscountCodes {
  items: MyDiscountCode[];
  nextCursor: string | null;
  activeCount: number;
  limit: number;
  poster: {
    phoneVerified: boolean;
    suspended: boolean;
    termsAccepted: boolean;
    premoderated: boolean;
  };
}

export interface NewDiscountCode {
  category: DiscountCategory;
  brand: string;
  code: string;
  validUntil: string;
  percent: string;
  conditions: string;
  kind: 'public' | 'single_use';
  declarations: string[];
  acceptTerms: boolean;
}

const json = (method: string, body: unknown) => ({
  method,
  body: JSON.stringify(body),
  auth: true,
});
const id = encodeURIComponent;

export function createDiscountCodeApi(base: Api['raw']) {
  return {
    list: (q: {
      category?: string;
      brand?: string;
      q?: string;
      sort?: string;
      cursor?: string | null;
    }) => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(q)) if (v) p.set(k, v);
      const s = p.toString();
      return base<DiscountList>(`/discount-codes${s ? `?${s}` : ''}`, {
        auth: true,
        optionalAuth: true,
      });
    },
    get: (codeId: string) =>
      base<{ code: DiscountCode }>(`/discount-codes/${id(codeId)}`, {
        auth: true,
        optionalAuth: true,
      }),
    create: (body: NewDiscountCode) =>
      base<{ id: string; status: 'pending' | 'published' }>('/discount-codes', json('POST', body)),
    reveal: (codeId: string) =>
      base<{ code: string }>(`/discount-codes/${id(codeId)}/reveal`, json('POST', {})),
    claim: (codeId: string) =>
      base<{ code: string }>(`/discount-codes/${id(codeId)}/claim`, json('POST', {})),
    feedback: (codeId: string, result: 'worked' | 'failed') =>
      base<{ ok: true }>(`/discount-codes/${id(codeId)}/feedback`, json('PUT', { result })),
    report: (codeId: string, reason: DiscountReason, details: string) =>
      base<{ ok: true; hidden: boolean }>(
        `/discount-codes/${id(codeId)}/report`,
        json('POST', { reason, details }),
      ),
    withdraw: (codeId: string) =>
      base<{ ok: true }>(`/discount-codes/${id(codeId)}/withdraw`, json('POST', {})),
    mine: () => base<MyDiscountCodes>('/discount-codes/mine', { auth: true }),
  };
}
