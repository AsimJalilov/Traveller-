import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getMessages } from '@travelapp/i18n';
import { issueText } from './holiday-issue-text';

describe('holiday issueText', () => {
  const t = getMessages('az').holidays;
  it('words every issue, with the date or missing languages where given', () => {
    expect(issueText(t, 'az', { code: 'span_gap', date: '2091-03-21' })).toContain('21 mart');
    expect(issueText(t, 'az', { code: 'names_missing', locales: ['ru', 'tr'] })).toMatch(
      /\(ru, tr\)$/,
    );
    expect(issueText(t, 'az', { code: 'no_source' })).toBe(t.admin.issue.no_source);
  });
  it('is a plain module the server admin page can call (not a client component)', () => {
    // Bug: it lived in the 'use client' editor, so the draft page crashed when it listed issues.
    const src = readFileSync(new URL('./holiday-issue-text.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/['"]use client['"]/);
  });
});
