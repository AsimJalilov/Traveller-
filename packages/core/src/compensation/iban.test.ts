import { describe, expect, it } from 'vitest';
import { maskIban, normalizeIban } from './iban';

describe('IBAN', () => {
  it('accepts valid IBANs in any spacing and rejects bad checksums', () => {
    expect(normalizeIban('de89 3704 0044 0532 0130 00')).toBe('DE89370400440532013000');
    expect(normalizeIban('GB82 WEST 1234 5698 7654 32')).toBe('GB82WEST12345698765432');
    expect(normalizeIban('DE89370400440532013001')).toBeNull();
    expect(normalizeIban('hello')).toBeNull();
  });
  it('masks for display', () => {
    expect(maskIban('DE89370400440532013000')).toBe('DE89 •••• 3000');
  });
});
