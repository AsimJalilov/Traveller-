import { describe, expect, it } from 'vitest';
import { parseForm } from '../admin/admin';
import {
  isBuddyVerified,
  planVisibleTo,
  reportInputSchema,
  reportResolutionSchema,
  shouldAutoHide,
} from './index';

describe('reportInputSchema', () => {
  it('accepts a reason with optional details', () => {
    const r = parseForm(reportInputSchema, { reason: 'scam', details: '  ', block: true });
    expect(r).toEqual({ ok: true, data: { reason: 'scam', details: null, block: true } });
  });
  it('rejects unknown reasons and long details', () => {
    expect(parseForm(reportInputSchema, { reason: 'spam?', details: '', block: false })).toEqual({
      ok: false,
      errors: { reason: 'reason' },
    });
    const long = parseForm(reportInputSchema, {
      reason: 'harassment',
      details: 'x'.repeat(1001),
      block: false,
    });
    expect(long.ok).toBe(false);
  });
  it('needs a few words for "other"', () => {
    expect(parseForm(reportInputSchema, { reason: 'other', details: 'bad', block: false })).toEqual(
      {
        ok: false,
        errors: { details: 'details' },
      },
    );
    expect(
      parseForm(reportInputSchema, { reason: 'other', details: 'Asked me for money', block: false })
        .ok,
    ).toBe(true);
  });
});

describe('reportResolutionSchema', () => {
  it('needs a note, and a plan to hide', () => {
    expect(
      parseForm(reportResolutionSchema, { action: 'dismiss', note: '', hasPlan: false }),
    ).toEqual({ ok: false, errors: { note: 'note' } });
    expect(
      parseForm(reportResolutionSchema, { action: 'hide_plan', note: 'spam', hasPlan: false }),
    ).toEqual({ ok: false, errors: { action: 'noPlan' } });
    expect(
      parseForm(reportResolutionSchema, { action: 'suspend', note: 'scam', hasPlan: false }).ok,
    ).toBe(true);
  });
});

describe('moderation rules', () => {
  it('hides a plan after three distinct reporters', () => {
    expect(shouldAutoHide(2)).toBe(false);
    expect(shouldAutoHide(3)).toBe(true);
  });

  it('keeps hidden, suspended and blocked owners out of view, except for the owner', () => {
    const plan = { ownerId: 'o', hiddenAt: null, ownerSuspended: false };
    expect(planVisibleTo(plan, 'v', new Set())).toBe(true);
    expect(planVisibleTo(plan, 'v', new Set(['o']))).toBe(false);
    expect(planVisibleTo({ ...plan, hiddenAt: new Date() }, 'v', new Set())).toBe(false);
    expect(planVisibleTo({ ...plan, ownerSuspended: true }, 'v', new Set())).toBe(false);
    expect(planVisibleTo({ ...plan, hiddenAt: new Date() }, 'o', new Set())).toBe(true);
  });

  it('a suspended member is not verified', () => {
    const f = {
      emailVerified: true,
      phoneVerified: true,
      identity: 'approved' as const,
      over18: true,
    };
    expect(isBuddyVerified(f)).toBe(true);
    expect(isBuddyVerified({ ...f, suspended: true })).toBe(false);
  });
});
