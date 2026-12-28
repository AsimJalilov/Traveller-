import type { Cache } from '../cache/cache';
import type { CounterStore } from '../cache/request-limit';
import {
  AdvisorUnavailableError,
  advisorQuestionSchema,
  checkGrounded,
  type AdvisorContext,
  type AdvisorModelProvider,
  type AdvisorTurn,
} from './advisor';

/** Usage outcome stored per model call (never the question text). */
export type AdvisorOutcome = 'answered' | 'unknown' | 'failed' | 'rejected';
export type AdvisorKind = 'explain' | 'question';

/** Outcomes that count toward the user's daily question limit. */
export const ADVISOR_COUNTED_OUTCOMES: readonly AdvisorOutcome[] = [
  'answered',
  'unknown',
  'rejected',
];

export interface AdvisorServiceDeps {
  model: AdvisorModelProvider;
  /** Shared explanation cache (Redis). */
  cache?: Cache;
  explainTtlSeconds?: number;
  /** App-wide counter for the daily Claude cap. */
  counter?: CounterStore;
  dailyCap: number;
  /** UTC day (`YYYY-MM-DD`) of the cap counter. */
  today: string;
  /** Usage row (no text). */
  log: (kind: AdvisorKind, outcome: AdvisorOutcome) => Promise<void>;
  onError?: (error: unknown) => void;
}

export interface ExplainResult {
  status: 'answered';
  text: string;
  months: string[];
  provider: 'mock' | 'claude';
  /** True when the template paragraph is shown (mock, cap, rejected, failed, unknown). */
  fallback: boolean;
  /** Why the template was used. */
  fallbackReason: 'mock' | 'cap' | 'rejected' | 'failed' | 'unknown' | null;
}

export const advisorExplainCacheKey = (provider: string, locale: string, dataVersion: string) =>
  `advisor:explain:${provider}:${locale}:${dataVersion}`;

export const advisorCapKey = (day: string) => `advisor-cap:${day}`;

/** Counts one Claude call against the app-wide cap; false when over. Fails open. */
async function takeCap(deps: AdvisorServiceDeps): Promise<boolean> {
  if (!deps.counter) return true;
  try {
    return (await deps.counter.incr(advisorCapKey(deps.today), 2 * 86_400)) <= deps.dailyCap;
  } catch {
    return true;
  }
}

/**
 * The paragraph under the card. Cached per outlook + locale + provider and shared by every user
 * (it holds no user data), so a cached paragraph costs nobody a model call or a question.
 */
export async function explainOutlook(
  ctx: AdvisorContext,
  dataVersion: string,
  deps: AdvisorServiceDeps,
): Promise<ExplainResult> {
  const { model } = deps;
  const template = (reason: ExplainResult['fallbackReason']): ExplainResult => ({
    status: 'answered',
    text: ctx.template.explain,
    months: [],
    provider: model.name,
    fallback: true,
    fallbackReason: reason,
  });
  if (model.name === 'mock') return template('mock');

  const key = advisorExplainCacheKey(model.name, ctx.locale, dataVersion);
  if (deps.cache) {
    try {
      const hit = await deps.cache.get<{ text: string; months: string[] }>(key);
      if (hit)
        return {
          status: 'answered',
          text: hit.text,
          months: hit.months,
          provider: model.name,
          fallback: false,
          fallbackReason: null,
        };
    } catch {
      /* cache down: ask the model */
    }
  }
  if (!(await takeCap(deps))) return template('cap');

  let outcome: AdvisorOutcome = 'failed';
  try {
    const a = await model.explain(ctx);
    if (a.status === 'unknown' || !a.text.trim()) {
      outcome = 'unknown';
      return template('unknown');
    }
    if (!checkGrounded(a, ctx)) {
      outcome = 'rejected';
      return template('rejected');
    }
    outcome = 'answered';
    const value = { text: a.text.trim(), months: a.months };
    if (deps.cache)
      await deps.cache.set(key, value, deps.explainTtlSeconds ?? 3600).catch(() => undefined);
    return {
      status: 'answered',
      ...value,
      provider: model.name,
      fallback: false,
      fallbackReason: null,
    };
  } catch (error) {
    if (!(error instanceof AdvisorUnavailableError)) throw error;
    deps.onError?.(error);
    return template('failed');
  } finally {
    await deps.log('explain', outcome).catch((e: unknown) => deps.onError?.(e));
  }
}

export type AskError =
  'too_short' | 'too_long' | 'too_fast' | 'limit' | 'limit_global' | 'unavailable';

export type AskResult =
  | {
      ok: true;
      status: 'answered' | 'unknown';
      text: string;
      months: string[];
      remaining: number;
      /** When the oldest counted question stops counting. */
      resetAt: Date;
    }
  | { ok: false; error: AskError; resetAt?: Date; remaining?: number };

export interface AskDeps extends AdvisorServiceDeps {
  /** Per-user burst limit (`REQUEST_LIMITS.advisorBurst`); false = too fast. */
  burst: () => Promise<boolean>;
  /** Counted questions in the last 24 h and when the oldest one stops counting. */
  usage: () => Promise<{ count: number; resetAt: Date | null }>;
  limit: number;
}

/**
 * One follow-up question. Order: length → burst → user limit → app-wide cap → model → fact check.
 * Failures (`unavailable`) do not count toward the limit; rejected answers do, and show "unknown".
 */
export async function askOutlook(
  ctx: AdvisorContext,
  rawQuestion: string,
  history: AdvisorTurn[],
  deps: AskDeps,
): Promise<AskResult> {
  const parsed = advisorQuestionSchema.safeParse(rawQuestion);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message === 'tooLong' ? 'too_long' : 'too_short',
    };
  const question = parsed.data;
  if (!(await deps.burst())) return { ok: false, error: 'too_fast' };
  const used = await deps.usage();
  if (used.count >= deps.limit)
    return {
      ok: false,
      error: 'limit',
      resetAt: used.resetAt ?? new Date(Date.now() + 86_400_000),
      remaining: 0,
    };
  const remaining = Math.max(0, deps.limit - used.count - 1);
  const resetAt = used.resetAt ?? new Date(Date.now() + 86_400_000);
  if (deps.model.name !== 'mock' && !(await takeCap(deps)))
    return { ok: false, error: 'limit_global', remaining: deps.limit - used.count };

  try {
    const a = await deps.model.answer(ctx, question, history);
    if (a.status === 'answered' && a.text.trim() && !checkGrounded(a, ctx)) {
      await deps.log('question', 'rejected');
      return { ok: true, status: 'unknown', text: '', months: [], remaining, resetAt };
    }
    const status = a.status === 'answered' && a.text.trim() ? 'answered' : 'unknown';
    await deps.log('question', status);
    return status === 'answered'
      ? { ok: true, status, text: a.text.trim(), months: a.months, remaining, resetAt }
      : { ok: true, status, text: '', months: [], remaining, resetAt };
  } catch (error) {
    if (!(error instanceof AdvisorUnavailableError)) throw error;
    deps.onError?.(error);
    await deps.log('question', 'failed');
    return { ok: false, error: 'unavailable', remaining: deps.limit - used.count };
  }
}
