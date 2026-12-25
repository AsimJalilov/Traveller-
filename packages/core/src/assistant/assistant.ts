import { z } from 'zod';
import type { VisaType } from '../visa/types';

/**
 * Visa checklist assistant — answers questions using ONLY the stored VisaRule + checklist data.
 * This module is client-safe (no SDK import); the Claude implementation lives in ./claude.ts.
 */

export const ASSISTANT_MAX_QUESTION = 500;
export const ASSISTANT_DAILY_LIMIT = 20;

export interface AssistantChecklistItem {
  label: string;
  description: string | null;
  required: boolean;
}

export interface AssistantContext {
  /** UI language the answer must be written in. */
  locale: 'az' | 'en' | 'ru' | 'tr';
  passportName: string;
  destinationName: string;
  visa: {
    type: VisaType;
    maxStayDays: number | null;
    notes: string | null;
    evisaUrl: string | null;
    sourceUrl: string;
    lastVerifiedAt: Date;
  } | null;
  checklist: {
    intro: string | null;
    items: AssistantChecklistItem[];
    appointmentProvider: string | null;
    appointmentUrl: string | null;
    waitlistInfo: string | null;
    sourceUrl: string;
    lastVerifiedAt: Date;
  } | null;
  /**
   * Published visa application guide only (never drafts): steps, common mistakes, fees and
   * processing time, with its official sources. Optional so older callers keep working.
   */
  guide?: AssistantGuide | null;
}

export interface AssistantGuide {
  steps: { title: string; text: string }[];
  mistakes: { wrong: string; right: string }[];
  fees: { category: string; amount: string | null; processing: string }[];
  formName: string | null;
  sources: string[];
}

export type AssistantStatus = 'answered' | 'unknown';

export interface AssistantAnswer {
  status: AssistantStatus;
  /** Empty when status is "unknown": the UI then shows the fixed "I don't know" message. */
  answer: string;
}

export interface VisaAssistant {
  readonly name: 'mock' | 'claude';
  ask(context: AssistantContext, question: string): Promise<AssistantAnswer>;
}

export class AssistantUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AssistantUnavailableError';
  }
}

/** Shape the model must return (also used to validate it). */
export const assistantAnswerSchema = z.object({
  status: z.enum(['answered', 'unknown']),
  answer: z.string().max(4000),
});

export const assistantQuestionSchema = z
  .string()
  .trim()
  .min(3, 'tooShort')
  .max(ASSISTANT_MAX_QUESTION, 'tooLong');

export function hasGroundingData(c: AssistantContext): boolean {
  return !!c.visa || !!c.checklist || !!c.guide;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Deterministic, plain-text rendering of the stored data — the only facts the assistant may use. */
export function buildGroundingText(c: AssistantContext): string {
  const lines: string[] = [`Passport: ${c.passportName}`, `Destination: ${c.destinationName}`];
  if (c.visa) {
    lines.push(
      '',
      '## Visa rule',
      `Type: ${c.visa.type}`,
      `Maximum stay (days): ${c.visa.maxStayDays ?? 'not stated'}`,
    );
    if (c.visa.notes) lines.push(`Notes: ${c.visa.notes}`);
    if (c.visa.evisaUrl) lines.push(`Official eVisa site: ${c.visa.evisaUrl}`);
    lines.push(`Source: ${c.visa.sourceUrl}`, `Last verified: ${day(c.visa.lastVerifiedAt)}`);
  }
  if (c.checklist) {
    lines.push('', '## Document checklist');
    if (c.checklist.intro) lines.push(`Intro: ${c.checklist.intro}`);
    c.checklist.items.forEach((item, i) => {
      lines.push(
        `${i + 1}. ${item.label} (${item.required ? 'required' : 'optional'})` +
          (item.description ? ` — ${item.description}` : ''),
      );
    });
    if (c.checklist.appointmentUrl)
      lines.push(
        `Official appointment page${c.checklist.appointmentProvider ? ` (${c.checklist.appointmentProvider})` : ''}: ${c.checklist.appointmentUrl}`,
      );
    if (c.checklist.waitlistInfo) lines.push(`Waiting list: ${c.checklist.waitlistInfo}`);
    lines.push(
      `Source: ${c.checklist.sourceUrl}`,
      `Last verified: ${day(c.checklist.lastVerifiedAt)}`,
    );
  }
  if (c.guide) {
    lines.push('', '## Application guide (published)');
    c.guide.steps.forEach((s, i) => lines.push(`Step ${i + 1}: ${s.title} — ${s.text}`));
    c.guide.mistakes.forEach((m) => lines.push(`Common mistake: ${m.wrong} → Correct: ${m.right}`));
    c.guide.fees.forEach((f) =>
      lines.push(`Fee: ${f.category}: ${f.amount ?? 'not stated'}; processing: ${f.processing}`),
    );
    if (c.guide.formName) lines.push(`Official form: ${c.guide.formName}`);
    for (const u of c.guide.sources) lines.push(`Source: ${u}`);
  }
  return lines.join('\n');
}

const WORD = /[\p{L}\p{N}]{4,}/gu;
const words = (s: string) =>
  new Set((s.toLocaleLowerCase().match(WORD) ?? []).map((w) => w.slice(0, 6)));

/**
 * Keyword-matching stand-in used without ANTHROPIC_API_KEY. It only ever quotes stored
 * checklist items, so it stays grounded; anything it can't match is "unknown".
 */
export class MockVisaAssistant implements VisaAssistant {
  readonly name = 'mock' as const;

  async ask(c: AssistantContext, question: string): Promise<AssistantAnswer> {
    const facts = [
      ...(c.checklist?.items ?? []).map((i) => ({
        match: `${i.label} ${i.description ?? ''}`,
        line: `${i.label}${i.description ? ` — ${i.description}` : ''}`,
      })),
      ...(c.guide?.steps ?? []).map((s) => ({
        match: `${s.title} ${s.text}`,
        line: `${s.title} — ${s.text}`,
      })),
      ...(c.guide?.mistakes ?? []).map((m) => ({
        match: `${m.wrong} ${m.right}`,
        line: `${m.wrong} → ${m.right}`,
      })),
    ];
    if (facts.length === 0) return { status: 'unknown', answer: '' };
    const q = words(question);
    const hits = facts.filter((f) => {
      const w = words(f.match);
      return [...q].some((x) => w.has(x));
    });
    if (hits.length === 0) return { status: 'unknown', answer: '' };
    return {
      status: 'answered',
      answer: hits
        .slice(0, 3)
        .map((f) => `• ${f.line}`)
        .join('\n'),
    };
  }
}
