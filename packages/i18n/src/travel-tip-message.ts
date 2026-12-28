import { format } from './format';
import { getMessages } from './index';
import type { Locale } from './locales';

/**
 * Səyyah məsləhətləri: notices to the author (hidden after reports, hidden by an admin,
 * restored). They name the tip title (public text) and, for admin hides, the reason in words.
 */
export type TravelTipNoticeInput =
  | { kind: 'hidden_auto' | 'restored'; title: string; url: string }
  | { kind: 'hidden_admin'; title: string; reason: string; url: string };

/** Reason words for a stored `statusReason` ("auto", "admin:<report reason>", "admin:suspended"). */
export function travelTipReasonText(locale: Locale, statusReason: string | null): string {
  const t = getMessages(locale).tips;
  if (statusReason === 'auto') return t.status.autoHidden;
  const key = statusReason?.startsWith('admin:') ? statusReason.slice(6) : (statusReason ?? '');
  if (key === 'suspended') return t.status.suspendedNote;
  return (t.reportReasons as Record<string, string>)[key] ?? t.reportReasons.other;
}

/** "Səfər: mart 2026" parts: the month name in the UI language and the year. */
export function tipVisitLabel(locale: Locale, visitedMonth: string): string {
  const t = getMessages(locale).tips;
  const [year = '', month = ''] = visitedMonth.slice(0, 7).split('-');
  const name = (t.months as Record<string, string>)[String(Number(month))] ?? month;
  return format(t.card.visitMonth, { month: name, year });
}

export function buildTravelTipNotice(locale: Locale, i: TravelTipNoticeInput) {
  const n = getMessages(locale).tips.notify;
  const text =
    i.kind === 'hidden_admin'
      ? format(n.hidden_admin, { title: i.title, reason: i.reason })
      : format(n[i.kind], { title: i.title });
  return { subject: text, text: n.footer, url: i.url, linkLabel: n.link };
}
