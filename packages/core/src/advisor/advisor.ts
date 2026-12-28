import { z } from 'zod';
import { moneyNumbersIn, numbersIn } from '../travel/best-time';

/**
 * "Ən ucuz vaxt" AI layer: the model rewords the computed outlook and answers follow-up questions
 * from it. Client-safe (no SDK import); the Claude implementation is in ./claude.ts
 * (`@travelapp/core/advisor`). Every answer passes `checkGrounded` before a user sees it.
 */

export const ADVISOR_MIN_QUESTION = 3;
export const ADVISOR_MAX_QUESTION = 300;
export const ADVISOR_MAX_TEXT = 1500;
/** Prior Q&A turns sent with a question (kept on the client only). */
export const ADVISOR_HISTORY_TURNS = 3;
export const ADVISOR_DEFAULT_DAILY_CAP = 2000;
export const ADVISOR_SUGGESTIONS = ['why', 'holiday', 'season'] as const;
export type AdvisorSuggestion = (typeof ADVISOR_SUGGESTIONS)[number];

export type AdvisorLocale = 'az' | 'en' | 'ru' | 'tr';

export interface AdvisorTurn {
  q: string;
  a: string;
}

/** Template texts (localized, built from the same outlook) used by the mock and as fallback. */
export interface AdvisorTemplate {
  explain: string;
  suggestions: { id: AdvisorSuggestion; question: string; answer: string }[];
}

export interface AdvisorContext {
  locale: AdvisorLocale;
  /** `outlookFacts` — the only facts the model may use. */
  facts: string;
  /** `allowedNumbers` — every number the answer may contain. */
  allowed: Set<string>;
  /** `allowedAmounts` — every number the answer may write as money. */
  amounts: Set<string>;
  /** Window months (`YYYY-MM`). */
  months: string[];
  template: AdvisorTemplate;
}

export type AdvisorStatus = 'answered' | 'unknown';

export interface AdvisorAnswer {
  status: AdvisorStatus;
  /** Empty when `unknown`: the UI shows the fixed "Bu suala məlumatımız yoxdur". */
  text: string;
  /** Months the answer names (`YYYY-MM`), shown as link chips. */
  months: string[];
}

export interface AdvisorModelProvider {
  readonly name: 'mock' | 'claude';
  /** The short paragraph under the card. */
  explain(ctx: AdvisorContext): Promise<AdvisorAnswer>;
  answer(ctx: AdvisorContext, question: string, history: AdvisorTurn[]): Promise<AdvisorAnswer>;
}

export class AdvisorUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AdvisorUnavailableError';
  }
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Shape the model must return (also used to validate it). */
export const advisorAnswerSchema = z.object({
  status: z.enum(['answered', 'unknown']),
  text: z.string().max(ADVISOR_MAX_TEXT),
  months: z.array(z.string().regex(MONTH)).max(12),
});

export const advisorQuestionSchema = z
  .string()
  .trim()
  .min(ADVISOR_MIN_QUESTION, 'tooShort')
  .max(ADVISOR_MAX_QUESTION, 'tooLong');

/** Prior turns from the client: bounded, only the last 3 are kept. */
export const advisorHistorySchema = z
  .array(
    z.object({
      q: z.string().max(ADVISOR_MAX_QUESTION),
      a: z.string().max(ADVISOR_MAX_TEXT),
    }),
  )
  .max(20)
  .default([])
  .transform((h) => h.slice(-ADVISOR_HISTORY_TURNS));

/**
 * Fact check: every number in the text must appear in the facts, every number written as money
 * must be one of the outlook's amounts, no percent may appear, and every month the answer names
 * must be in the window. A failing answer is never shown.
 */
export function checkGrounded(answer: AdvisorAnswer, ctx: AdvisorContext): boolean {
  if (answer.text.length > ADVISOR_MAX_TEXT) return false;
  if (!answer.months.every((m) => ctx.months.includes(m))) return false;
  if (!numbersIn(answer.text).every((n) => ctx.allowed.has(n))) return false;
  const money = moneyNumbersIn(answer.text);
  // The facts hold no percentages, so any percent was computed or invented.
  return !money.percent && money.amounts.every((n) => ctx.amounts.has(n));
}

const normalize = (s: string) => s.trim().toLocaleLowerCase().replace(/\s+/g, ' ');

/** Template text only: the paragraph and the three suggested questions; anything else → unknown. */
export class MockAdvisorModel implements AdvisorModelProvider {
  readonly name = 'mock' as const;

  async explain(ctx: AdvisorContext): Promise<AdvisorAnswer> {
    return { status: 'answered', text: ctx.template.explain, months: [] };
  }

  async answer(ctx: AdvisorContext, question: string): Promise<AdvisorAnswer> {
    const q = normalize(question);
    const hit = ctx.template.suggestions.find((s) => normalize(s.question) === q);
    return hit && hit.answer
      ? { status: 'answered', text: hit.answer, months: [] }
      : { status: 'unknown', text: '', months: [] };
  }
}
