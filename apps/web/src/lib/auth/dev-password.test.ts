import { describe, expect, it } from 'vitest';
import { checkDevPassword } from './dev-session';

describe('checkDevPassword', () => {
  it('accepts anything when no test password is set', () => {
    expect(checkDevPassword(undefined, undefined)).toBe(true);
    expect(checkDevPassword('x', '')).toBe(true);
  });
  it('requires the exact test password when set', () => {
    expect(checkDevPassword('sezam-2027', 'sezam-2027')).toBe(true);
    expect(checkDevPassword('sezam-2026', 'sezam-2027')).toBe(false);
    expect(checkDevPassword('', 'sezam-2027')).toBe(false);
    expect(checkDevPassword(null, 'sezam-2027')).toBe(false);
  });
});
