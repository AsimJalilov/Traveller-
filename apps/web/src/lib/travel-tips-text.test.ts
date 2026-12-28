import { describe, expect, it } from 'vitest';
import { getMessages } from '@travelapp/i18n';
import { readFileSync } from 'node:fs';
import { resultBucket, tipsHref } from './travel-tips-href';
import { tipCodeText, tipFieldErrorText } from './travel-tips-text';

const t = getMessages('az').tips;

describe('tip error words', () => {
  it('says how many words are missing or over (150–850)', () => {
    expect(tipFieldErrorText(t, { field: 'body', code: 'bodyTooShort', words: 149 }, '')).toBe(
      'Məsləhət ən azı 150 söz olmalıdır. İndi 149 söz var — daha 1 söz yazın.',
    );
    expect(tipFieldErrorText(t, { field: 'body', code: 'bodyTooLong', words: 900 }, '')).toContain(
      '50 sözü qısaldın',
    );
  });
  it('names the link part and the topic reason with the country', () => {
    expect(
      tipFieldErrorText(t, { field: 'body', code: 'noLinks', match: 'site nöqtə com' }, ''),
    ).toContain('«site nöqtə com»');
    expect(
      tipFieldErrorText(t, { field: 'body', code: 'off_topic', reason: 'not_travel' }, 'Fransa'),
    ).toContain('Fransa səfərinizdən');
    expect(tipFieldErrorText(t, { field: 'body', code: 'off_topic', reason: 'spam' }, '')).toBe(
      t.topic.spam,
    );
  });
  it('maps request codes and falls back to the generic text', () => {
    expect(tipCodeText(t, 'rate_limited')).toBe(t.errors.rateLimited);
    expect(tipCodeText(t, 'daily_limit')).toBe(t.errors.dailyLimit);
    expect(tipCodeText(t, 'whatever')).toBe(t.errors.actionError);
  });
});

describe('tipsHref', () => {
  it('drops empty params and keeps country only on the section page', () => {
    expect(tipsHref('/az/tips', { country: 'FR', q: 'metro', category: null }, true)).toBe(
      '/az/tips?country=FR&q=metro',
    );
    expect(tipsHref('/az/country/france/tips', { country: 'FR', city: 'paris' })).toBe(
      '/az/country/france/tips?city=paris',
    );
  });
});

describe('server-safe helpers', () => {
  it('buckets result counts', () => {
    expect([0, 1, 5, 6, 40].map(resultBucket)).toEqual(['0', '1-5', '1-5', '6+', '6+']);
  });
  it('keeps helpers the server calls out of client modules', () => {
    // A server component calling a function exported from a 'use client' file fails at runtime
    // (the ?q= list page answered 500 when resultBucket lived in track-tip.tsx).
    const src = readFileSync(new URL('./travel-tips-href.ts', import.meta.url), 'utf8');
    expect(src.startsWith("'use client'")).toBe(false);
  });
});
