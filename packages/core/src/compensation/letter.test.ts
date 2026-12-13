import { describe, expect, it } from 'vitest';
import { ClaudeLetterWriter, createLetterWriter } from './claude-letter';
import {
  authorizationText,
  letterMentionsFacts,
  signatureHash,
  TemplateLetterWriter,
  type ClaimLetterFacts,
} from './letter';

const facts: ClaimLetterFacts = {
  regime: 'EU261',
  flightNumber: 'LH600',
  flightDate: '2026-11-02',
  from: 'FRA',
  to: 'GYD',
  disruption: 'delay',
  reason: 'technical',
  delayMinutes: 215,
  noticeDays: null,
  distanceKm: 3194,
  amount: 400,
  currency: 'EUR',
  passengerName: 'Aysel Mammadova',
  bookingRef: 'X7K2PL',
};

type FakeResponse = { stop_reason: string; content: { type: 'text'; text: string }[] };
function fakeClient(res: FakeResponse | Error) {
  const calls: unknown[] = [];
  const client = {
    beta: {
      messages: {
        create: async (body: unknown) => {
          calls.push(body);
          if (res instanceof Error) throw res;
          return res;
        },
      },
    },
  };
  return {
    client: client as unknown as ConstructorParameters<typeof ClaudeLetterWriter>[0],
    calls,
  };
}

describe('TemplateLetterWriter', () => {
  it('states every fact and the legal basis', async () => {
    const letter = await new TemplateLetterWriter().write(facts);
    expect(letterMentionsFacts(letter, facts)).toBe(true);
    expect(letter).toContain('3 h 35 min late');
    expect(letter).toContain('261/2004');
    expect(letter).toContain('Aysel Mammadova');
  });
});

describe('ClaudeLetterWriter', () => {
  it('uses the model letter when it repeats the facts', async () => {
    const good = `Flight LH600 on 2026-11-02, booking X7K2PL: please pay €400.`;
    const { client, calls } = fakeClient({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify({ letter: good }) }],
    });
    expect(await new ClaudeLetterWriter(client).write(facts)).toBe(good);
    expect(JSON.stringify(calls[0])).toContain('<facts>');
  });

  it('falls back to the template on missing facts, errors or truncation', async () => {
    const draft = await new TemplateLetterWriter().write(facts);
    const bad = fakeClient({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify({ letter: 'Please pay €600 for LH600.' }) }],
    });
    expect(await new ClaudeLetterWriter(bad.client).write(facts)).toBe(draft);
    expect(await new ClaudeLetterWriter(fakeClient(new Error('down')).client).write(facts)).toBe(
      draft,
    );
    const cut = fakeClient({ stop_reason: 'max_tokens', content: [] });
    expect(await new ClaudeLetterWriter(cut.client).write(facts)).toBe(draft);
  });

  it('factory uses the template without a key', () => {
    expect(createLetterWriter({}).name).toBe('template');
    expect(createLetterWriter({ ANTHROPIC_API_KEY: 'k', LETTER_PROVIDER: 'template' }).name).toBe(
      'template',
    );
    expect(createLetterWriter({ ANTHROPIC_API_KEY: 'k' }).name).toBe('claude');
  });
});

describe('signing', () => {
  it('hashes what was signed, and any change changes the hash', () => {
    const at = new Date('2026-12-13T10:00:00Z');
    const auth = authorizationText(facts, 20);
    expect(auth).toContain('20%');
    const h = signatureHash({ letter: 'L', authorization: auth, name: 'A', signedAt: at });
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(signatureHash({ letter: 'L', authorization: auth, name: 'A', signedAt: at })).toBe(h);
    expect(signatureHash({ letter: 'L2', authorization: auth, name: 'A', signedAt: at })).not.toBe(
      h,
    );
  });
});
