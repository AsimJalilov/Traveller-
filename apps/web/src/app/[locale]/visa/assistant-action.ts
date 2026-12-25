'use server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { withinLimit } from '@/lib/rate-limit';
import {
  AssistantUnavailableError,
  assistantQuestionSchema,
  createVisaAssistant,
  type AssistantContext,
  type VisaAssistant,
} from '@travelapp/core/assistant';
import { assistantRepo, billingRepo, getPrisma } from '@travelapp/db';
import { isLocale, regionName, type Locale } from '@travelapp/i18n';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { getChecklistView } from '@/lib/checklist';
import { getVisaRule } from '@/lib/visa';
import { assistantGuide, getGuideView } from '@/lib/visa-guide';

export type AssistantState =
  | null
  | {
      error: 'signIn' | 'tooShort' | 'tooLong' | 'limit' | 'tooFast' | 'unavailable' | 'invalid';
      question?: string;
    }
  | {
      question: string;
      status: 'answered' | 'unknown';
      answer: string;
      demo: boolean;
      sources: { kind: SourceKind; url: string }[];
    };

type SourceKind = 'checklist' | 'visa' | 'appointment' | 'guide';

let assistant: VisaAssistant | null = null;
const getAssistant = () => (assistant ??= createVisaAssistant());

/**
 * Answers a question about one destination's checklist using only stored, admin-verified data.
 * The question text is sent to the model but never stored; only a usage row (for the daily limit) is.
 */
export async function askAssistant(_prev: AssistantState, form: FormData): Promise<AssistantState> {
  const l = String(form.get('locale') ?? '');
  const locale: Locale = isLocale(l) ? l : 'az';
  const destination = String(form.get('destination') ?? '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(destination)) return { error: 'invalid' };

  const user = await getCurrentUser();
  if (!user) return { error: 'signIn' };

  const parsed = assistantQuestionSchema.safeParse(form.get('question') ?? '');
  if (!parsed.success) {
    const code = parsed.error.issues[0]?.message === 'tooLong' ? 'tooLong' : 'tooShort';
    return { error: code, question: String(form.get('question') ?? '').slice(0, 500) };
  }
  const question = parsed.data;

  if (!(await withinLimit(REQUEST_LIMITS.assistantBurst, user.id)))
    return { error: 'tooFast', question };

  const db = getPrisma();
  const plan = await billingRepo.entitlements(db, user.id);
  if ((await assistantRepo.questionsLastDay(db, user.id)) >= plan.assistantPerDay)
    return { error: 'limit', question };

  const passport = await getViewerPassport();
  // Published guide snapshots only: drafts and unverified edits never reach the model.
  const [checklist, rule, guideView] = await Promise.all([
    getChecklistView(passport, destination, locale, null),
    getVisaRule(passport, destination),
    getGuideView(passport, destination, locale),
  ]);
  const guide = assistantGuide(guideView, locale);
  // Note: verifiedBy (often an admin e-mail) is deliberately left out of what the model sees.
  const context: AssistantContext = {
    locale,
    passportName: regionName('en', passport),
    destinationName: regionName('en', destination),
    visa: rule
      ? {
          type: rule.type,
          maxStayDays: rule.maxStayDays,
          notes: rule.notes,
          evisaUrl: rule.evisaUrl,
          sourceUrl: rule.sourceUrl,
          lastVerifiedAt: rule.lastVerifiedAt,
        }
      : null,
    checklist: checklist
      ? {
          intro: checklist.intro,
          items: checklist.items.map(({ label, description, required }) => ({
            label,
            description,
            required,
          })),
          appointmentProvider: checklist.appointmentProvider,
          appointmentUrl: checklist.appointmentUrl,
          waitlistInfo: checklist.waitlistInfo,
          sourceUrl: checklist.sourceUrl,
          lastVerifiedAt: checklist.lastVerifiedAt,
        }
      : null,
    guide,
  };

  const a = getAssistant();
  const log = (outcome: 'answered' | 'unknown' | 'failed') =>
    assistantRepo.logQuestion(db, {
      userId: user.id,
      destinationCode: destination,
      provider: a.name,
      outcome,
    });
  try {
    const result = await a.ask(context, question);
    await log(result.status);
    const sources: { kind: SourceKind; url: string }[] = [];
    const add = (kind: SourceKind, url: string | null | undefined) => {
      if (url && !sources.some((s) => s.url === url)) sources.push({ kind, url });
    };
    add('checklist', checklist?.sourceUrl);
    add('visa', rule?.sourceUrl);
    add('appointment', checklist?.appointmentUrl);
    for (const u of guide?.sources ?? []) add('guide', u);
    return {
      question,
      status: result.status,
      answer: result.answer,
      demo: a.name === 'mock',
      sources,
    };
  } catch (error) {
    if (!(error instanceof AssistantUnavailableError)) throw error;
    console.error('[assistant]', error.message, error.cause);
    await log('failed');
    return { error: 'unavailable', question };
  }
}
