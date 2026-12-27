import { describe, expect, it } from 'vitest';
import {
  canClaim,
  canEdit,
  canGiveFeedback,
  canReport,
  canReveal,
  canSeeCode,
  discountCodeInputSchema,
  feedbackSummary,
  foldText,
  hasCardNumber,
  hasIban,
  hasPhone,
  isListed,
  isStale,
  needsPremoderation,
  normalizeBrand,
  rankCodes,
  searchKey,
  spacedCode,
  textGuard,
  validateDiscountCodeEdit,
  validateDiscountCodeInput,
  validateDiscountReport,
  type CodeFacts,
  type RankableCode,
} from './discount-codes';

const NOW = new Date('2027-03-01T08:00:00Z'); // 12:00 in Baku
const valid = {
  category: 'airline',
  brand: 'AZAL',
  code: 'spring25',
  validUntil: '2027-03-31',
  percent: '15',
  conditions: 'Yalnız Bakı–İstanbul, min. 2 sərnişin',
  kind: 'public',
  declarations: ['transferable', 'notPaid', 'free'],
};
const errorsOf = (over: Record<string, unknown>) => {
  const r = validateDiscountCodeInput({ ...valid, ...over }, NOW);
  return r.ok ? {} : r.errors;
};

describe('normalizeBrand', () => {
  it('groups spellings under one key and keeps the typed display', () => {
    expect(normalizeBrand('AZAL').key).toBe('azal');
    expect(normalizeBrand('azal').key).toBe('azal');
    expect(normalizeBrand(' Azal ')).toEqual({ display: 'Azal', key: 'azal' });
    expect(normalizeBrand('A-Jet').key).toBe('ajet');
    expect(normalizeBrand('AJet').key).toBe('ajet');
    expect(normalizeBrand('Qatar Yolları').key).toBe('qataryollari');
    expect(normalizeBrand('B&B  Hotels')).toEqual({ display: 'B&B Hotels', key: 'bbhotels' });
    expect(normalizeBrand('Azərbaycan Hava Yolları').key).toBe('azerbaycanhavayollari');
    expect(normalizeBrand('İstanbul Şehir').key).toBe('istanbulsehir');
  });
  it('search keys match brand keys and folded conditions', () => {
    expect(searchKey('a-jet')).toBe('ajet');
    expect(searchKey('AJET')).toBe('ajet');
    expect(foldText('Bakı–Tbilisi')).toBe('baki–tbilisi');
  });
});

describe('validateDiscountCodeInput', () => {
  it('accepts a valid code (upper-cased, trimmed brand)', () => {
    const r = validateDiscountCodeInput({ ...valid, brand: '  AJet ' }, NOW);
    expect(r.ok && r.data).toMatchObject({
      category: 'airline',
      brand: 'AJet',
      brandKey: 'ajet',
      code: 'SPRING25',
      percent: 15,
      kind: 'public',
      tldLikeCode: false,
    });
  });
  it('requires a category (AC 15)', () => {
    expect(errorsOf({ category: '' }).category).toBe('categoryRequired');
    expect(errorsOf({ category: 'flight' }).category).toBe('categoryRequired');
  });
  it("brand: required, 2–40, letters/digits/spaces/& - . ' only, no domains (AC 12)", () => {
    expect(errorsOf({ brand: '' }).brand).toBe('brandRequired');
    expect(errorsOf({ brand: '   ' }).brand).toBe('brandRequired');
    expect(errorsOf({ brand: 'A' }).brand).toBe('brandLength');
    expect(errorsOf({ brand: 'A'.repeat(41) }).brand).toBe('brandLength');
    expect(errorsOf({ brand: 'A'.repeat(40) }).brand).toBeUndefined();
    expect(errorsOf({ brand: 'AZAL!' }).brand).toBe('brandFormat');
    expect(errorsOf({ brand: 'AZAL_2' }).brand).toBe('brandFormat');
    expect(errorsOf({ brand: 'Booking.com' }).brand).toBe('noLinks');
    expect(errorsOf({ brand: 'azal nöqtə az' }).brand).toBe('noLinks');
    for (const b of [
      'AZAL',
      'AJet',
      'Booking',
      'Qatar Yolları',
      'B&B Hotels',
      'Pegasus',
      "McDonald's",
      'Bio Hotels',
      'Ж/Д'.replace('/', ' '),
    ])
      expect({ b, e: errorsOf({ brand: b }).brand }).toEqual({ b, e: undefined });
  });
  it('code: 3–40 of [A-Za-z0-9_-], no spaces, no card numbers (AC 21)', () => {
    expect(errorsOf({ code: 'AB' }).code).toBe('codeLength');
    expect(errorsOf({ code: 'A'.repeat(41) }).code).toBe('codeLength');
    expect(errorsOf({ code: 'SPRING 25' }).code).toBe('codeFormat');
    expect(errorsOf({ code: 'site.com' }).code).toBe('codeFormat');
    expect(errorsOf({ code: '4111111111111111' }).code).toBe('noCard');
    expect(errorsOf({ code: '' }).code).toBe('codeLength');
    expect(errorsOf({ code: 'SUMMER_2027-X' }).code).toBeUndefined();
  });
  it('flags TLD-like codes for pre-moderation (BAKU-AZ)', () => {
    const r = validateDiscountCodeInput({ ...valid, code: 'BAKU-AZ' }, NOW);
    expect(r.ok && r.data.tldLikeCode).toBe(true);
  });
  it('expiry: required, not past, at most 365 days, no default (AC 16)', () => {
    expect(errorsOf({ validUntil: '' }).validUntil).toBe('expiryRequired');
    expect(errorsOf({ validUntil: undefined }).validUntil).toBe('expiryRequired');
    expect(errorsOf({ validUntil: '2027-02-28' }).validUntil).toBe('expiryPast');
    expect(errorsOf({ validUntil: '2027-03-01' }).validUntil).toBeUndefined();
    expect(errorsOf({ validUntil: '2028-02-29' }).validUntil).toBeUndefined();
    expect(errorsOf({ validUntil: '2028-03-01' }).validUntil).toBe('expiryTooFar');
    expect(errorsOf({ validUntil: '2027-02-30' }).validUntil).toBe('expiryRequired');
  });
  it('percent: whole number 1–90 (AC 17)', () => {
    expect(errorsOf({ percent: '' }).percent).toBe('percentRequired');
    expect(errorsOf({ percent: undefined }).percent).toBe('percentRequired');
    expect(errorsOf({ percent: '0' }).percent).toBe('percentRange');
    expect(errorsOf({ percent: '91' }).percent).toBe('percentRange');
    expect(errorsOf({ percent: '12.5' }).percent).toBe('percentInteger');
    expect(errorsOf({ percent: 'on beş' }).percent).toBe('percentInteger');
    expect(errorsOf({ percent: '1' }).percent).toBeUndefined();
    expect(errorsOf({ percent: 90 }).percent).toBeUndefined();
  });
  it('conditions: required, 10–300 (AC 18)', () => {
    expect(errorsOf({ conditions: '' }).conditions).toBe('conditionsRequired');
    expect(errorsOf({ conditions: 'Qısa' }).conditions).toBe('conditionsLength');
    expect(errorsOf({ conditions: 'x'.repeat(301) }).conditions).toBe('conditionsLength');
  });
  it('conditions: contact, card, IBAN, credentials and money are refused (AC 20)', () => {
    expect(errorsOf({ conditions: 'Yazın: ali at gmail' }).conditions).toBe('noContact');
    expect(errorsOf({ conditions: 'Zəng edin +994 50 123 45 67' }).conditions).toBe('noContact');
    expect(errorsOf({ conditions: 'Kart 4111 1111 1111 1111 ilə ödəyin' }).conditions).toBe(
      'noCard',
    );
    expect(errorsOf({ conditions: 'Köçürmə AZ21 NABZ 0000 0000 1370 1000 1944' }).conditions).toBe(
      'noIban',
    );
    expect(errorsOf({ conditions: 'Login və şifrə verirəm hesaba' }).conditions).toBe(
      'noCredentials',
    );
    expect(errorsOf({ conditions: 'Kod üçün 5 AZN pul köçür mənə' }).conditions).toBe('noMoney');
    expect(errorsOf({ conditions: 'Satıram, ucuz qiymətə verirəm' }).conditions).toBe('noMoney');
    expect(
      errorsOf({ conditions: 'Min. 100 AZN sifariş, 2026-2027 qış' }).conditions,
    ).toBeUndefined();
  });
  it('conditions with links are refused with the match (AC 19)', () => {
    const r = validateDiscountCodeInput(
      { ...valid, conditions: 'Yalnız booking nöqtə com saytında' },
      NOW,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.conditions).toBe('noLinks');
      expect(r.matches.conditions).toContain('booking.com');
    }
  });
  it('needs all three declarations (AC 14)', () => {
    expect(errorsOf({ declarations: ['transferable', 'free'] }).declarations).toBe(
      'declarationsRequired',
    );
    expect(errorsOf({ declarations: undefined }).declarations).toBe('declarationsRequired');
    expect(
      errorsOf({
        declarations: undefined,
        declare_transferable: 'on',
        declare_notPaid: 'on',
        declare_free: 'on',
      }).declarations,
    ).toBeUndefined();
  });
  it('zod schema form carries the same codes', () => {
    const r = discountCodeInputSchema(NOW).safeParse({ ...valid, percent: '0' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toBe('percentRange');
  });
});

describe('guards', () => {
  it('card numbers need Luhn; phones need 7 digits; IBAN needs its checksum', () => {
    expect(hasCardNumber('4111-1111-1111-1111')).toBe(true);
    expect(hasCardNumber('4111111111111112')).toBe(false);
    expect(hasPhone('050 123 45 67')).toBe(true);
    expect(hasPhone('1–31 mart, min. 100')).toBe(false);
    expect(hasPhone('2026 - 2027 mövsümü')).toBe(false);
    expect(hasIban('GB82 WEST 1234 5698 7654 32')).toBe(true);
    expect(hasIban('TR10 MART ILK SIFARIS UCUN')).toBe(false);
  });
  it('report details use the same guards (AC 19)', () => {
    expect(
      validateDiscountReport({ reason: 'link', details: 'Kod site.com-a aparır' }),
    ).toMatchObject({
      ok: false,
      errors: { details: 'noLinks' },
    });
    expect(validateDiscountReport({ reason: 'takedown', details: '' })).toEqual({
      ok: true,
      data: { reason: 'takedown', details: null },
    });
    expect(validateDiscountReport({ reason: 'spam' })).toMatchObject({ ok: false });
  });
  it('plain company names pass in conditions', () => {
    expect(textGuard('Booking, Aviasales və Pegasus-da keçərlidir')).toBeNull();
  });
});

describe('edit rules', () => {
  it('before the first reveal brand, percent, conditions and expiry can change', () => {
    const r = validateDiscountCodeEdit(
      {
        brand: 'Azal',
        percent: '20',
        conditions: 'Yeni şərtlər burada yazılıb',
        validUntil: '2027-04-10',
      },
      { validUntil: '2027-03-31', revealed: false },
      NOW,
    );
    expect(r).toMatchObject({
      ok: true,
      data: { brand: 'Azal', percent: 20, validUntil: '2027-04-10' },
    });
  });
  it('after a reveal only an earlier expiry', () => {
    const cur = { validUntil: '2027-03-31', revealed: true };
    expect(validateDiscountCodeEdit({ validUntil: '2027-03-20' }, cur, NOW)).toEqual({
      ok: true,
      data: { validUntil: '2027-03-20' },
    });
    expect(validateDiscountCodeEdit({ validUntil: '2027-04-05' }, cur, NOW)).toMatchObject({
      ok: false,
      errors: { validUntil: 'lockedAfterReveal' },
    });
    expect(
      validateDiscountCodeEdit({ percent: '50', validUntil: '2027-03-20' }, cur, NOW),
    ).toMatchObject({
      ok: false,
      errors: { percent: 'lockedAfterReveal' },
    });
  });
});

describe('moderation', () => {
  it('first 3 codes and TLD-like codes wait for an admin (AC 23)', () => {
    expect(needsPremoderation({ publishedCount: 0, tldLikeCode: false })).toBe(true);
    expect(needsPremoderation({ publishedCount: 2, tldLikeCode: false })).toBe(true);
    expect(needsPremoderation({ publishedCount: 3, tldLikeCode: false })).toBe(false);
    expect(needsPremoderation({ publishedCount: 9, tldLikeCode: true })).toBe(true);
  });
});

const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const fb = (result: 'worked' | 'failed', daysAgo: number) => ({ result, updatedAt: day(-daysAgo) });
const code = (id: string, over: Partial<RankableCode> = {}): RankableCode => ({
  id,
  status: 'published',
  kind: 'public',
  claimedById: null,
  validUntil: '2027-03-31',
  percent: 10,
  publishedAt: day(-1),
  createdAt: day(-1),
  summary: feedbackSummary([], NOW),
  ...over,
});

describe('feedback and ranking', () => {
  it('counts the last 30 days only', () => {
    const s = feedbackSummary([fb('worked', 1), fb('worked', 40), fb('failed', 2)], NOW);
    expect(s).toMatchObject({ worked: 1, failed: 1 });
  });
  it('stale: ≥ 3 failed, more than worked, no worked in 7 days; a later worked clears it', () => {
    const stale = feedbackSummary(
      [fb('failed', 1), fb('failed', 2), fb('failed', 3), fb('worked', 10)],
      NOW,
    );
    expect(isStale(stale, NOW)).toBe(true);
    const fresh = feedbackSummary(
      [fb('failed', 1), fb('failed', 2), fb('failed', 3), fb('worked', 1)],
      NOW,
    );
    expect(isStale(fresh, NOW)).toBe(false);
    expect(isStale(feedbackSummary([fb('failed', 1), fb('failed', 2)], NOW), NOW)).toBe(false);
  });
  it('"works best" ranks 4/0 above 1/0 and puts stale codes last (AC 8)', () => {
    const four = code('four', {
      summary: feedbackSummary(
        [1, 2, 3, 4].map((d) => fb('worked', d)),
        NOW,
      ),
    });
    const one = code('one', {
      summary: feedbackSummary([fb('worked', 1)], NOW),
      publishedAt: day(0),
    });
    const stale = code('stale', {
      percent: 90,
      summary: feedbackSummary([fb('failed', 1), fb('failed', 2), fb('failed', 3)], NOW),
    });
    expect(rankCodes([stale, one, four], 'best', NOW).map((c) => c.id)).toEqual([
      'four',
      'one',
      'stale',
    ]);
    expect(rankCodes([stale, one, four], 'percent', NOW).map((c) => c.id)).toEqual([
      'one',
      'four',
      'stale',
    ]);
  });
  it('never lists claimed single-use, expired or unpublished codes (AC 7)', () => {
    const list = [
      code('ok'),
      code('claimed', { kind: 'single_use', claimedById: 'u' }),
      code('expired', { validUntil: '2027-02-28' }),
      code('pending', { status: 'pending' }),
      code('hidden', { status: 'hidden' }),
    ];
    expect(rankCodes(list, 'newest', NOW).map((c) => c.id)).toEqual(['ok']);
    expect(isListed(code('today', { validUntil: '2027-03-01' }), NOW)).toBe(true);
  });
  it('sorts by expiry and newest', () => {
    const a = code('a', { validUntil: '2027-03-05', publishedAt: day(-5) });
    const b = code('b', { validUntil: '2027-03-20', publishedAt: day(0) });
    expect(rankCodes([b, a], 'expiring', NOW).map((c) => c.id)).toEqual(['a', 'b']);
    expect(rankCodes([a, b], 'newest', NOW).map((c) => c.id)).toEqual(['b', 'a']);
  });
});

describe('permissions', () => {
  const pub: CodeFacts = {
    ownerId: 'owner',
    status: 'published',
    kind: 'public',
    claimedById: null,
    validUntil: '2027-03-31',
    revealedByViewer: false,
  };
  const single: CodeFacts = { ...pub, kind: 'single_use' };
  it('reveal needs sign-in; the poster sees their own code (AC 2, 28)', () => {
    expect(canReveal(pub, { userId: null }, NOW)).toEqual({ ok: false, reason: 'unauthorized' });
    expect(canReveal(pub, { userId: 'b' }, NOW)).toEqual({ ok: true });
    expect(canReveal(single, { userId: 'b' }, NOW)).toEqual({ ok: false, reason: 'wrong_kind' });
    expect(canSeeCode(pub, { userId: 'owner' })).toBe(true);
    expect(canSeeCode(pub, { userId: 'b' })).toBe(false);
    expect(canSeeCode({ ...pub, revealedByViewer: true }, { userId: 'b' })).toBe(true);
  });
  it('single-use: only the first claimant; never the poster', () => {
    expect(canClaim(single, { userId: 'b' }, NOW)).toEqual({ ok: true });
    expect(canClaim(single, { userId: 'owner' }, NOW)).toEqual({ ok: false, reason: 'own_code' });
    expect(canClaim({ ...single, claimedById: 'c' }, { userId: 'b' }, NOW)).toEqual({
      ok: false,
      reason: 'already_claimed',
    });
    expect(canClaim(single, { userId: 'b', suspended: true }, NOW)).toEqual({
      ok: false,
      reason: 'suspended',
    });
    expect(canSeeCode({ ...single, claimedById: 'b' }, { userId: 'b' })).toBe(true);
    expect(canSeeCode({ ...single, claimedById: 'c' }, { userId: 'b' })).toBe(false);
  });
  it('feedback only after reveal / claim; not on own code; report not on own code (AC 28, 29)', () => {
    expect(canGiveFeedback(pub, { userId: 'b' })).toEqual({ ok: false, reason: 'not_revealed' });
    expect(canGiveFeedback({ ...pub, revealedByViewer: true }, { userId: 'b' })).toEqual({
      ok: true,
    });
    expect(canGiveFeedback({ ...single, claimedById: 'b' }, { userId: 'b' })).toEqual({ ok: true });
    expect(canGiveFeedback(pub, { userId: 'owner' })).toEqual({ ok: false, reason: 'own_code' });
    expect(canReport(pub, { userId: 'owner' })).toEqual({ ok: false, reason: 'own_code' });
    expect(canReport(pub, { userId: 'b' })).toEqual({ ok: true });
    expect(canEdit({ ownerId: 'owner', status: 'published' }, { userId: 'owner' })).toBe(true);
    expect(canEdit({ ownerId: 'owner', status: 'withdrawn' }, { userId: 'owner' })).toBe(false);
  });
  it('spaces the code for screen readers', () => {
    expect(spacedCode('SPRING25')).toBe('S P R I N G 2 5');
  });
});
