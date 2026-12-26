import 'server-only';
import {
  adviceForAlert,
  localDay,
  type AdviceSnapshot,
  type BuyAdvice,
  type BuyAdviceState,
} from '@travelapp/core';
import { alertRepo, getPrisma } from '@travelapp/db';
import {
  buyAdviceFootnote,
  buyAdviceReasonText,
  buyAdviceStateLabel,
  getMessages,
  type Locale,
} from '@travelapp/i18n';
import { checkIntervalHours } from '@/lib/alerts/alerts';
import { getSearchCache } from '@/lib/search/redis';

/** `null` = nothing to show (departure passed); `'error'` = the advice could not be worked out. */
export type AdviceResult = BuyAdvice | null | 'error';

export interface AdviceAlert {
  origin: string;
  destination: string;
  currency: string;
  departFrom: Date;
  departTo: Date;
  snapshots: readonly AdviceSnapshot[];
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/**
 * "When to buy" for an alert or trip watch, from the snapshots already loaded for the page
 * (the core window picks the same 30 checks / 30 days the worker uses). The route rule is cached
 * 24 h in Redis and reads as "not supported" on any failure.
 */
export async function alertAdvice(
  a: AdviceAlert,
  opts: { now?: Date; checkHours?: number } = {},
): Promise<AdviceResult> {
  const now = opts.now ?? new Date();
  try {
    const route = await alertRepo.loadRouteLateRise(getPrisma(), getSearchCache(), a, now);
    return adviceForAlert({
      snapshots: a.snapshots,
      currency: a.currency,
      departFrom: iso(a.departFrom),
      departTo: iso(a.departTo),
      now,
      today: localDay(now),
      routeLateRise: route,
      checkHours: opts.checkHours ?? checkIntervalHours(),
    });
  } catch (error) {
    console.warn('[buy-advice] failed:', error instanceof Error ? error.message : error);
    return 'error';
  }
}

/** Ready-made texts for the badge and panel (web and the phone app read the same). */
export interface AdviceView {
  state: BuyAdviceState;
  label: string;
  reasons: { code: string; text: string }[];
  footnote: string;
}

export function adviceView(locale: Locale, a: BuyAdvice): AdviceView {
  return {
    state: a.state,
    label: buyAdviceStateLabel(locale, a.state),
    reasons: a.reasons.map((r) => ({ code: r.code, text: buyAdviceReasonText(locale, r) })),
    footnote: buyAdviceFootnote(locale, a.points, a.lastCheckedAt),
  };
}

/** `buyAdvice` in /api/v1 (codes + params as in the spec, plus the texts in `display`). */
export function buyAdviceJson(locale: Locale, r: AdviceResult) {
  if (r === null || r === 'error') return null;
  const v = adviceView(locale, r);
  return {
    state: r.state,
    reasons: r.reasons.map((x) => ({ code: x.code, params: x.params })),
    points: r.points,
    lastCheckedAt: r.lastCheckedAt,
    percentVsUsual: r.percentVsUsual,
    daysToDeparture: r.daysToDeparture,
    display: {
      label: v.label,
      reasons: v.reasons.map((x) => x.text),
      footnote: v.footnote,
      disclaimer: getMessages(locale).buyAdvice.disclaimer,
    },
  };
}
