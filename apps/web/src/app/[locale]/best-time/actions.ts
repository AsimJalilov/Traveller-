'use server';
import { advisorHistorySchema, type AdvisorTurn } from '@travelapp/core';
import { isLocale, type Locale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { askForUser, explainForUser, loadBestTime, rawBestTime } from '@/lib/best-time/service';

export type ExplainState =
  | { ok: true; text: string; months: string[]; fallback: boolean }
  | { ok: false; error: 'signIn' | 'invalid' | 'unavailable' };

export type AskState =
  | {
      ok: true;
      status: 'answered' | 'unknown';
      text: string;
      months: string[];
      remaining: number;
      resetAt: string;
    }
  | {
      ok: false;
      error:
        | 'signIn'
        | 'invalid'
        | 'too_short'
        | 'too_long'
        | 'too_fast'
        | 'limit'
        | 'limit_global'
        | 'unavailable';
      /** ISO time when a question is allowed again (`limit`). */
      resetAt?: string;
      remaining?: number;
    };

const localeOf = (l: string): Locale => (isLocale(l) ? l : 'az');

async function load(locale: Locale, qs: string) {
  if (!bestTimeEnabled()) return null;
  const user = await getCurrentUser();
  if (!user) return 'signIn' as const;
  const sp = new URLSearchParams(qs);
  const r = await loadBestTime(
    user,
    rawBestTime((k) => sp.get(k), user.homeAirport),
    locale,
  );
  return r.kind === 'ok' ? { user, r } : null;
}

/** The paragraph under the card (cached and shared; costs the user no question). */
export async function getAdvisorExplanation(l: string, qs: string): Promise<ExplainState> {
  const locale = localeOf(l);
  const x = await load(locale, qs);
  if (x === 'signIn') return { ok: false, error: 'signIn' };
  if (!x) return { ok: false, error: 'invalid' };
  try {
    const e = await explainForUser(x.user.id, x.r, locale);
    return { ok: true, text: e.text, months: e.months, fallback: e.fallback };
  } catch (error) {
    console.error('[advisor] explain failed:', error instanceof Error ? error.message : error);
    return { ok: false, error: 'unavailable' };
  }
}

/** One follow-up question. The text is sent to the model, never stored or logged. */
export async function askAdvisor(
  l: string,
  qs: string,
  question: string,
  history: AdvisorTurn[],
): Promise<AskState> {
  const locale = localeOf(l);
  const x = await load(locale, qs);
  if (x === 'signIn') return { ok: false, error: 'signIn' };
  if (!x) return { ok: false, error: 'invalid' };
  const h = advisorHistorySchema.safeParse(history);
  const r = await askForUser(
    x.user.id,
    x.r,
    locale,
    String(question ?? ''),
    h.success ? h.data : [],
  );
  if (r.ok)
    return {
      ok: true,
      status: r.status,
      text: r.text,
      months: r.months,
      remaining: r.remaining,
      resetAt: r.resetAt.toISOString(),
    };
  return {
    ok: false,
    error: r.error,
    resetAt: r.resetAt?.toISOString(),
    remaining: r.remaining,
  };
}
