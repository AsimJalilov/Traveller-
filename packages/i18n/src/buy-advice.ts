import { format, formatDate, formatMoney, plural } from './format';
import { getMessages } from './index';
import type { Locale } from './locales';

/**
 * "When to buy" texts. The rules (packages/core buy-advice.ts) return codes + numbers only; every
 * sentence is built here, so web, mobile (via the API) and the worker read the same.
 */
export interface AdviceReasonLike {
  code: string;
  params: Record<string, string | number>;
}

export type AdviceStateLike = 'buy' | 'wait' | 'normal' | 'unknown';

const num = (v: string | number | undefined) => (typeof v === 'number' ? v : Number(v ?? 0));

/** One reason as a sentence ("Qiymət adi səviyyədən 12% aşağıdır."). */
export function buyAdviceReasonText(locale: Locale, r: AdviceReasonLike): string {
  const t = getMessages(locale).buyAdvice.reason;
  const p = r.params;
  switch (r.code) {
    case 'belowUsual':
      return format(t.belowUsual, { pct: num(p.pct) });
    case 'aboveUsual':
      return format(t.aboveUsual, { pct: num(p.pct) });
    case 'nearUsual': {
      const dir = p.dir === 'below' || p.dir === 'above' ? p.dir : 'same';
      return format(t.nearUsual[dir], { pct: num(p.pct) });
    }
    case 'lowestSeen':
      return plural(locale, t.lowestSeen, num(p.n));
    case 'nearDeparture':
      return plural(locale, t.nearDeparture, num(p.days));
    case 'routeRises':
      return format(t.routeRises, { percent: num(p.percent) });
    case 'falling':
      return t.falling;
    case 'rising':
      return t.rising;
    case 'daysLeft':
      return plural(locale, t.daysLeft, num(p.days));
    case 'fewChecks':
      if (num(p.days) <= 0) return plural(locale, t.fewChecksNoHint, num(p.n));
      return plural(locale, t.fewChecks, num(p.n), {
        later: plural(locale, t.fewChecksLater, num(p.days)),
      });
    default:
      return t.noPrices;
  }
}

export function buyAdviceStateLabel(locale: Locale, state: AdviceStateLike): string {
  return getMessages(locale).buyAdvice.state[state];
}

/** "12 yoxlama əsasında · son yoxlama 26 dek, 14:00" (times in Asia/Baku). */
export function buyAdviceFootnote(locale: Locale, points: number, lastCheckedAt: Date | null) {
  const date = lastCheckedAt
    ? formatDate(locale, lastCheckedAt, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: 'Asia/Baku',
      })
    : '—';
  return plural(locale, getMessages(locale).buyAdvice.footnote, points, { date });
}

const noDot = (s: string) => s.replace(/[.。]\s*$/, '');

/** One line added to the trip price update: "Bilet alma vaxtı: İndi al — …". */
export function buyAdviceLine(
  locale: Locale,
  advice: { state: AdviceStateLike; reasons: readonly AdviceReasonLike[] },
) {
  const first = advice.reasons[0];
  return format(getMessages(locale).buyAdvice.notify.line, {
    state: buyAdviceStateLabel(locale, advice.state),
    reason: first ? noDot(buyAdviceReasonText(locale, first)) : '',
  });
}

export interface BuyAdviceMessageInput {
  origin: string;
  destination: string;
  destinationName?: string | null;
  reason: AdviceReasonLike;
  /** Already in `currency` (the user's display currency). */
  priceCents: number;
  currency: string;
  url: string;
}

/** The one-time "indi al" message. */
export function buildBuyAdviceMessage(locale: Locale, i: BuyAdviceMessageInput) {
  const m = getMessages(locale);
  const t = m.buyAdvice.notify;
  const to = i.destinationName ? `${i.destinationName} (${i.destination})` : i.destination;
  const route = format(m.alerts.list.route, { origin: i.origin, destination: to });
  const text = format(t.message, {
    route,
    reason: noDot(buyAdviceReasonText(locale, i.reason)),
    amount: formatMoney(locale, i.priceCents, i.currency),
  });
  return { subject: format(t.subject, { route }), text, url: i.url, linkLabel: t.link };
}
