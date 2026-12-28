import { describe, expect, it } from 'vitest';
// The phone mirrors core: same word count, bands and limits.
import * as core from '../../../packages/core/src/travel-tips/tips';
import { MESSAGES } from './i18n-core';
import {
  BODY_MAX_WORDS,
  BODY_MIN_WORDS,
  BODY_WARN_WORDS,
  TIP_CATEGORIES,
  TIP_REPORT_REASONS,
  countWords,
  highlightParts,
  tipFieldErrorText,
  wordBand,
  wordCounterText,
} from './tips-core';

const samples = [
  '',
  'Bakı–Tbilisi qatarı, 30 manat; it’s ok. Navigo-Easy kartı!',
  'В метро — 2 €. Ты не пожалеешь: «Москва-сити» рядом.',
  'İstanbul’da Havaist ile 15 dk. Çok güzel, değil mi? 3 4 5',
  'e\u0301te\u0301 café-bar ʼok 12-14 x--y',
];

describe('tips-core mirrors packages/core', () => {
  it('counts words the same way', () => {
    for (const s of samples) expect(countWords(s)).toBe(core.countWords(s));
    const long = Array.from({ length: 900 }, (_, i) => `söz${i}`).join(' ');
    expect(countWords(long)).toBe(900);
  });
  it('uses the same limits, categories and reasons', () => {
    expect([BODY_MIN_WORDS, BODY_WARN_WORDS, BODY_MAX_WORDS]).toEqual([
      core.BODY_MIN_WORDS,
      core.BODY_WARN_WORDS,
      core.BODY_MAX_WORDS,
    ]);
    expect([...TIP_CATEGORIES]).toEqual([...core.TRAVEL_TIP_CATEGORIES]);
    expect([...TIP_REPORT_REASONS]).toEqual([...core.TRAVEL_TIP_REPORT_REASONS]);
  });
  it('bands at 150 / 801 / 851 with words in every language', () => {
    expect([149, 150, 800, 801, 850, 851].map(wordBand)).toEqual([
      'short',
      'ok',
      'ok',
      'warn',
      'warn',
      'over',
    ]);
    const t = MESSAGES.az.tips;
    expect(wordCounterText(t, 140)).toBe('140 / 850 söz · daha 10 söz');
    expect(wordCounterText(t, 860)).toBe('860 / 850 söz · 10 söz artıqdır');
    expect(tipFieldErrorText(t, { field: 'body', code: 'bodyTooShort', words: 149 }, '')).toContain(
      'daha 1 söz',
    );
  });
  it('splits highlights', () => {
    expect(highlightParts('Paris metro', [[6, 11]])).toEqual([
      { text: 'Paris ', mark: false },
      { text: 'metro', mark: true },
    ]);
  });
});
