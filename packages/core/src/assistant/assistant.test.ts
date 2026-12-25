import { describe, expect, it } from 'vitest';
import {
  AssistantUnavailableError,
  ClaudeVisaAssistant,
  MockVisaAssistant,
  assistantQuestionSchema,
  buildGroundingText,
  hasGroundingData,
  createVisaAssistant,
  type AssistantClient,
  type AssistantContext,
} from './claude';

const ctx: AssistantContext = {
  locale: 'az',
  passportName: 'Azerbaijan',
  destinationName: 'Germany',
  visa: {
    type: 'visa_required',
    maxStayDays: 90,
    notes: 'Schengen C',
    evisaUrl: null,
    sourceUrl: 'https://example.gov/visa',
    lastVerifiedAt: new Date('2026-12-01T00:00:00Z'),
  },
  checklist: {
    intro: null,
    items: [
      { label: 'Bank statement', description: 'Last 3 months', required: true },
      { label: 'Travel insurance', description: 'Min. €30,000', required: true },
      { label: 'Hotel booking', description: null, required: false },
    ],
    appointmentProvider: 'VFS Global',
    appointmentUrl: 'https://example.gov/appointments',
    waitlistInfo: null,
    sourceUrl: 'https://example.gov/checklist',
    lastVerifiedAt: new Date('2026-12-01T00:00:00Z'),
  },
};

type Req = Record<string, unknown>;
function fake(reply: Partial<{ text: string; stop_reason: string; throws: unknown }>) {
  const calls: Req[] = [];
  const client = {
    beta: {
      messages: {
        create: async (req: Req) => {
          calls.push(req);
          if (reply.throws) throw reply.throws;
          return {
            stop_reason: reply.stop_reason ?? 'end_turn',
            content: [{ type: 'text', text: reply.text ?? '' }],
          };
        },
      },
    },
  } as unknown as AssistantClient;
  return { client, calls };
}

describe('grounding text', () => {
  it('renders every stored fact and nothing else', () => {
    const t = buildGroundingText(ctx);
    expect(t).toContain('1. Bank statement (required) — Last 3 months');
    expect(t).toContain('3. Hotel booking (optional)');
    expect(t).toContain('Maximum stay (days): 90');
    expect(t).toContain('Official appointment page (VFS Global): https://example.gov/appointments');
    expect(t).toContain('Last verified: 2026-12-01');
  });
});

describe('question validation', () => {
  it('trims and bounds the question', () => {
    expect(assistantQuestionSchema.safeParse('  hi ').success).toBe(false);
    expect(assistantQuestionSchema.safeParse('x'.repeat(501)).success).toBe(false);
    expect(assistantQuestionSchema.parse('  Bank çıxarışı? ')).toBe('Bank çıxarışı?');
  });
});

describe('ClaudeVisaAssistant', () => {
  it('sends grounded data, the language and structured-output settings', async () => {
    const f = fake({ text: JSON.stringify({ status: 'answered', answer: ' Son 3 ay. ' }) });
    const a = new ClaudeVisaAssistant({ client: f.client });
    expect(await a.ask(ctx, 'Bank çıxarışı neçə aylıq?')).toEqual({
      status: 'answered',
      answer: 'Son 3 ay.',
    });
    const req = f.calls[0] ?? {};
    expect(req.model).toBe('claude-opus-5-5');
    expect(req.fallbacks).toBe('default');
    expect(req.output_config).toMatchObject({ effort: 'low', format: { type: 'json_schema' } });
    const system = JSON.stringify(req.system);
    expect(system).toContain('Answer ONLY from the data');
    expect(system).toContain('Bank statement');
    expect(JSON.stringify(req.messages)).toContain('<language>Azerbaijani</language>');
  });

  it('never calls the model without stored data', async () => {
    const f = fake({ text: '{}' });
    const a = new ClaudeVisaAssistant({ client: f.client });
    expect(await a.ask({ ...ctx, visa: null, checklist: null }, 'Anything?')).toEqual({
      status: 'unknown',
      answer: '',
    });
    expect(f.calls).toHaveLength(0);
  });

  it('maps "unknown", empty answers and refusals to unknown', async () => {
    for (const reply of [
      { text: JSON.stringify({ status: 'unknown', answer: 'Probably 2 weeks' }) },
      { text: JSON.stringify({ status: 'answered', answer: '   ' }) },
      { stop_reason: 'refusal', text: '' },
    ]) {
      const a = new ClaudeVisaAssistant({ client: fake(reply).client });
      expect(await a.ask(ctx, 'How long is processing?')).toEqual({
        status: 'unknown',
        answer: '',
      });
    }
  });

  it('reports failures as unavailable instead of showing broken output', async () => {
    for (const reply of [
      { throws: new Error('network') },
      { text: 'not json' },
      { text: JSON.stringify({ status: 'maybe', answer: 'x' }) },
      { stop_reason: 'max_tokens', text: '{"status":"answ' },
    ]) {
      const a = new ClaudeVisaAssistant({ client: fake(reply).client });
      await expect(a.ask(ctx, 'Question?')).rejects.toBeInstanceOf(AssistantUnavailableError);
    }
  });
});

describe('MockVisaAssistant', () => {
  it('quotes matching stored items only', async () => {
    const m = new MockVisaAssistant();
    const r = await m.ask(ctx, 'What about travel insurance?');
    expect(r.status).toBe('answered');
    expect(r.answer).toContain('Travel insurance — Min. €30,000');
    expect(await m.ask(ctx, 'How much is the fee?')).toEqual({ status: 'unknown', answer: '' });
  });
});

describe('createVisaAssistant', () => {
  it('uses the mock without a key and Claude with one', () => {
    expect(createVisaAssistant({}).name).toBe('mock');
    expect(createVisaAssistant({ ANTHROPIC_API_KEY: 'sk-test' }).name).toBe('claude');
    expect(
      createVisaAssistant({ ANTHROPIC_API_KEY: 'sk-test', ASSISTANT_PROVIDER: 'mock' }).name,
    ).toBe('mock');
    expect(() => createVisaAssistant({ ASSISTANT_PROVIDER: 'gpt' })).toThrow(
      /Unknown ASSISTANT_PROVIDER/,
    );
  });
});

describe('published visa guide in the grounding', () => {
  const withGuide: AssistantContext = {
    ...ctx,
    checklist: null,
    guide: {
      steps: [{ title: 'Book the appointment', text: 'Use the official visa centre link.' }],
      mistakes: [{ wrong: 'Handwritten form', right: 'Type the answers' }],
      fees: [{ category: 'Adult', amount: '€90', processing: '15 days' }],
      formName: 'Harmonised Schengen visa application form',
      sources: [
        'https://home-affairs.ec.europa.eu/policies/schengen-borders-and-visa/visa-policy_en',
      ],
    },
  };

  it('adds steps, mistakes, fees and sources to the grounding text', () => {
    const text = buildGroundingText(withGuide);
    expect(text).toContain('Step 1: Book the appointment');
    expect(text).toContain('Common mistake: Handwritten form → Correct: Type the answers');
    expect(text).toContain('Fee: Adult: €90; processing: 15 days');
    expect(text).toContain('Source: https://home-affairs.ec.europa.eu/');
    expect(hasGroundingData({ ...withGuide, visa: null })).toBe(true);
  });

  it('answers from the guide and says "I don\'t know" for anything else', async () => {
    const a = new MockVisaAssistant();
    expect((await a.ask(withGuide, 'How do I book the appointment?')).status).toBe('answered');
    expect(await a.ask(withGuide, 'Can I bring my cat?')).toEqual({
      status: 'unknown',
      answer: '',
    });
  });
});
