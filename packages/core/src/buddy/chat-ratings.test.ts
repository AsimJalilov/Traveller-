import { describe, expect, it } from 'vitest';
import { parseForm } from '../admin/admin';
import {
  canChat,
  canRate,
  chatMessageSchema,
  chatRisks,
  ratingInputSchema,
  summarizeRatings,
} from './index';

describe('chat', () => {
  it('validates message length', () => {
    expect(parseForm(chatMessageSchema, { body: '   ' })).toEqual({
      ok: false,
      errors: { body: 'empty' },
    });
    expect(parseForm(chatMessageSchema, { body: 'x'.repeat(2001) }).ok).toBe(false);
    expect(parseForm(chatMessageSchema, { body: ' Salam! ' })).toEqual({
      ok: true,
      data: { body: 'Salam!' },
    });
  });

  it('flags money, document and off-platform patterns in four languages', () => {
    expect(chatRisks('Please send a deposit via Western Union')).toEqual(['money']);
    expect(chatRisks('Mənə pul köçür, bilet alım')).toEqual(['money']);
    expect(chatRisks('Сделайте предоплату на номер карты')).toEqual(['money']);
    expect(chatRisks('Kapora için IBAN atıyorum')).toEqual(['money']);
    expect(chatRisks('Send me your passport photo please')).toEqual(['documents']);
    expect(chatRisks('Pasportun şəklini at')).toEqual(['documents']);
    expect(chatRisks('Пришлите фото паспорта')).toEqual(['documents']);
    expect(chatRisks('Напишите номер паспорта')).toEqual(['documents']);
    expect(chatRisks('Вот мой паспорт номер 123')).toEqual(['documents']);
    expect(chatRisks('Share your passport details')).toEqual(['documents']);
    expect(chatRisks('Я забыл паспорт дома')).toEqual([]);
    expect(chatRisks('Write me on wa.me/99450')).toEqual(['offPlatform']);
    expect(chatRisks('Check https://example.com/deal')).toEqual(['offPlatform']);
    // Official sites and normal talk are fine.
    expect(chatRisks('Visa info: https://www.gov.uk/standard-visitor')).toEqual([]);
    expect(chatRisks('Let us meet at the train station at 9, I will bring snacks')).toEqual([]);
  });

  it('opens only for accepted pairs, read-only after leaving or blocking', () => {
    const base = {
      viewerId: 'o',
      ownerId: 'o',
      requesterId: 'r',
      status: 'accepted' as const,
      blocked: false,
      suspended: false,
    };
    expect(canChat(base)).toBe('open');
    expect(canChat({ ...base, viewerId: 'r' })).toBe('open');
    expect(canChat({ ...base, viewerId: 'x' })).toBe('none');
    expect(canChat({ ...base, status: 'pending' })).toBe('none');
    expect(canChat({ ...base, status: 'cancelled' })).toBe('readOnly');
    expect(canChat({ ...base, blocked: true })).toBe('readOnly');
    expect(canChat({ ...base, suspended: true })).toBe('readOnly');
  });
});

describe('ratings', () => {
  const r = {
    raterId: 'r',
    rateeId: 'o',
    ownerId: 'o',
    requesterId: 'r',
    status: 'accepted' as const,
    endDate: new Date('2027-01-10'),
  };
  it('allows rating each other after the trip, within 60 days', () => {
    expect(canRate(r, new Date('2027-01-10T20:00:00Z'))).toBe('tooEarly');
    expect(canRate(r, new Date('2027-01-11T01:00:00Z'))).toBe('ok');
    expect(canRate({ ...r, raterId: 'o', rateeId: 'r' }, new Date('2027-02-01'))).toBe('ok');
    expect(canRate(r, new Date('2027-03-20'))).toBe('tooLate');
    expect(canRate({ ...r, status: 'cancelled' }, new Date('2027-01-20'))).toBe('notMember');
    expect(canRate({ ...r, rateeId: 'r' }, new Date('2027-01-20'))).toBe('notMember');
  });
  it('validates stars and comment', () => {
    expect(parseForm(ratingInputSchema, { stars: '6', comment: '' }).ok).toBe(false);
    expect(parseForm(ratingInputSchema, { stars: '4', comment: ' ' })).toEqual({
      ok: true,
      data: { stars: 4, comment: null },
    });
  });
  it('summarizes to one decimal', () => {
    expect(summarizeRatings([])).toBeNull();
    expect(summarizeRatings([5, 4, 4])).toEqual({ average: 4.3, count: 3 });
  });
});
