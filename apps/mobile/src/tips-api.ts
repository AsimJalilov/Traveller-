import { ApiError, type Api, type VisaType } from './api-core';
import type { TipCategory, TipFieldError, TipLanguage, TipReportReason } from './tips-core';

/** Səyyah məsləhətləri client (`/api/v1/tips`). Reading works signed out. */
export interface Tip {
  id: string;
  countryCode: string;
  countrySlug: string;
  category: TipCategory;
  language: TipLanguage;
  title: string;
  city: string | null;
  cityKey: string | null;
  visitLabel: string;
  visitedMonth: string;
  readingMinutes: number;
  old: boolean;
  excerpt: string;
  mentionsVisa: boolean;
  visa: { type: VisaType; maxStayDays: number | null } | null;
  author: { displayName: string; phoneVerified: boolean; tipCount: number; helpfulTotal: number };
  helpfulCount: number;
  edited: boolean;
  status: 'published' | 'hidden';
  isOwner: boolean;
  viewerVoted: boolean;
  viewerReported: boolean;
  highlights: { title: [number, number][]; city: [number, number][]; excerpt: [number, number][] };
}

export interface TipDetail extends Tip {
  body: string;
  bodyHighlights: [number, number][];
  statusReason: string | null;
}

export interface TipList {
  items: Tip[];
  total: number;
  nextCursor: string | null;
  sort: string;
  cities?: { key: string; label: string; count: number }[];
}

export interface MyTips {
  items: (Tip & { statusReason: string | null })[];
  publishedCount: number;
  todayCount: number;
  publishedLimit: number;
  dailyLimit: number;
  gate: string | null;
  termsAccepted: boolean;
}

export interface NewTip {
  countryCode: string;
  city: string;
  category: string;
  title: string;
  body: string;
  visitedMonth: string;
  language: string;
  declarations: string[];
  acceptTerms: boolean;
}

/** Field errors of a 422 `tip_refused` (the body carries an array). */
export function tipErrors(e: unknown): TipFieldError[] | null {
  if (!(e instanceof ApiError) || e.code !== 'tip_refused') return null;
  const list = e.errors as unknown;
  return Array.isArray(list) ? (list as TipFieldError[]) : [];
}

const json = (method: string, body: unknown) => ({
  method,
  body: JSON.stringify(body),
  auth: true,
});
const id = encodeURIComponent;

export function createTipsApi(base: Api['raw']) {
  return {
    list: (q: {
      country?: string;
      city?: string;
      category?: string;
      lang?: string;
      q?: string;
      sort?: string;
      cursor?: string | null;
      locale?: string;
    }) => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(q)) if (v) p.set(k, v);
      const s = p.toString();
      return base<TipList>(`/tips${s ? `?${s}` : ''}`, { auth: true, optionalAuth: true });
    },
    get: (tipId: string, q?: string) =>
      base<{ tip: TipDetail }>(`/tips/${id(tipId)}${q ? `?q=${encodeURIComponent(q)}` : ''}`, {
        auth: true,
        optionalAuth: true,
      }),
    create: (body: NewTip) => base<{ tip: TipDetail }>('/tips', json('POST', body)),
    edit: (tipId: string, body: Partial<NewTip>) =>
      base<{ tip: TipDetail }>(`/tips/${id(tipId)}`, json('PATCH', body)),
    remove: (tipId: string) => base<{ ok: true }>(`/tips/${id(tipId)}`, json('DELETE', {})),
    vote: (tipId: string, on: boolean) =>
      base<{ helpfulCount: number; voted: boolean }>(
        `/tips/${id(tipId)}/vote`,
        json(on ? 'PUT' : 'DELETE', {}),
      ),
    report: (tipId: string, reason: TipReportReason, details: string) =>
      base<{ ok: true; hidden: boolean }>(
        `/tips/${id(tipId)}/report`,
        json('POST', { reason, details }),
      ),
    mine: () => base<MyTips>('/tips/mine', { auth: true }),
  };
}
