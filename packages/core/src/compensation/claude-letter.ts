import Anthropic from '@anthropic-ai/sdk';
import {
  letterMentionsFacts,
  TemplateLetterWriter,
  type ClaimLetterFacts,
  type ClaimLetterWriter,
} from './letter';

export const DEFAULT_LETTER_MODEL = 'claude-opus-5-5';

const INSTRUCTIONS = `You write formal compensation claim letters to airlines in English.
Rules:
- Use ONLY the facts inside <facts>. Never add facts, dates, names, times, causes or amounts that are not there.
- Keep the legal basis, the amount and the 14-day deadline from <draft>; you may only improve clarity and tone.
- Repeat these strings exactly as given: the flight number, the booking reference, the flight date and the amount.
- No placeholders, no markdown, no commentary. Return only JSON matching the schema.`;

/** Polishes the deterministic template with Claude; falls back to the template on any problem. */
export class ClaudeLetterWriter implements ClaimLetterWriter {
  readonly name = 'claude';
  private readonly template = new TemplateLetterWriter();

  constructor(
    private readonly client: Pick<Anthropic, 'beta'>,
    private readonly model = DEFAULT_LETTER_MODEL,
  ) {}

  async write(f: ClaimLetterFacts): Promise<string> {
    const draft = await this.template.write(f);
    try {
      const res = await this.client.beta.messages.create({
        model: this.model,
        max_tokens: 2000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: {
          effort: 'low',
          format: {
            type: 'json_schema',
            schema: {
              type: 'object',
              properties: { letter: { type: 'string' } },
              required: ['letter'],
              additionalProperties: false,
            },
          },
        },
        system: [{ type: 'text', text: INSTRUCTIONS, cache_control: { type: 'ephemeral' } }],
        messages: [
          {
            role: 'user',
            content: `<facts>${JSON.stringify(f)}</facts>\n<draft>${draft}</draft>`,
          },
        ],
      });
      if (res.stop_reason !== 'end_turn') return draft;
      const text = res.content.find((b) => b.type === 'text');
      const letter =
        text && 'text' in text ? (JSON.parse(text.text) as { letter?: unknown }).letter : null;
      return typeof letter === 'string' && letterMentionsFacts(letter, f) ? letter.trim() : draft;
    } catch (error) {
      console.error(
        '[claim-letter] falling back to template:',
        error instanceof Error ? error.message : error,
      );
      return draft;
    }
  }
}

export function createLetterWriter(
  env: Record<string, string | undefined> = process.env,
): ClaimLetterWriter {
  const provider = env.LETTER_PROVIDER || (env.ANTHROPIC_API_KEY ? 'claude' : 'template');
  if (provider === 'claude' && env.ANTHROPIC_API_KEY) {
    return new ClaudeLetterWriter(
      new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }),
      env.LETTER_MODEL,
    );
  }
  return new TemplateLetterWriter();
}
