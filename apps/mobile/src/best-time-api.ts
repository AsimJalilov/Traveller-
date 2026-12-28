import type { Api } from './api-core';

/** "Ən ucuz vaxt" client (`/api/v1/best-time`). Every text comes formatted from the server. */
export type Confidence = 'good' | 'medium' | 'low' | 'none';

export interface BestTimeQuery {
  to: string;
  from?: string;
  nights?: number;
  travellers?: number;
  style?: string;
}

export interface BestTimeMonthView {
  month: string;
  label: string;
  rank: number | null;
  confidence: Confidence;
  confidenceWord: string;
  typicalText: string | null;
  fromText: string | null;
  barPercent: number;
  tie: boolean;
  tieText: string | null;
  visaLate: boolean;
  failed: boolean;
  holidays: { id: string; line: string }[];
  breakdown: string[];
  pricedDaysText: string;
  a11y: string;
}

export interface BestTimeResult {
  query: {
    to: string;
    from: string;
    countryCode: string;
    nights: number;
    travellers: number;
    style: string;
  };
  currency: string;
  isMock: boolean;
  reason: 'ok' | 'thin_data' | 'no_data';
  winner: { month: string; season: string | null; tieWith: string | null } | null;
  months: { month: string; cheapestDate: string | null; view: BestTimeMonthView }[];
  view: {
    title: string;
    subtitle: string;
    headline:
      | {
          kind: 'ok';
          title: string;
          seasonLine: string | null;
          big: string;
          small: string;
          confidence: Confidence;
          confidenceFull: string;
          openText: string;
        }
      | { kind: 'thin'; title: string; body: string }
      | { kind: 'none'; title: string };
    included: string;
    notIncluded: string[];
    seasons: {
      season: string;
      name: string;
      monthsText: string;
      typicalText: string | null;
      rank: number | null;
      rankText: string | null;
      confidence: Confidence;
      confidenceFull: string;
    }[];
    visa: { type: string; block: string } | null;
    alertHistory: string | null;
    hasHoliday: boolean;
  };
  advisor: { left: number; limit: number; premium: boolean; resetAt: string | null };
}

export interface AdvisorReply {
  status: 'answered' | 'unknown';
  text: string;
  months: string[];
  remaining: number;
  limit: number;
  resetAt: string;
}

const qs = (q: BestTimeQuery, locale: string) =>
  new URLSearchParams({
    to: q.to,
    ...(q.from ? { from: q.from } : {}),
    ...(q.nights ? { nights: String(q.nights) } : {}),
    ...(q.travellers ? { travellers: String(q.travellers) } : {}),
    ...(q.style ? { style: q.style } : {}),
    locale,
  }).toString();

export function createBestTimeApi(base: Api['raw']) {
  return {
    outlook: (q: BestTimeQuery, locale: string) =>
      base<BestTimeResult>(`/best-time?${qs(q, locale)}`, { auth: true }),
    explain: (q: BestTimeQuery, locale: string) =>
      base<{ text: string; months: string[]; fallback: boolean }>(
        `/best-time/explain?${qs(q, locale)}`,
        { auth: true },
      ),
    ask: (
      q: BestTimeQuery,
      locale: string,
      question: string,
      history: { q: string; a: string }[],
    ) =>
      base<AdvisorReply>(`/best-time/ask?${new URLSearchParams({ locale })}`, {
        method: 'POST',
        auth: true,
        body: JSON.stringify({ ...q, question, history }),
      }),
  };
}
