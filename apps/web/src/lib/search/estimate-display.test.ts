import { describe, expect, it } from 'vitest';
import { getMessages } from '@travelapp/i18n';
import {
  displayEstimate,
  hotelLabelFor,
  totalLabelFor,
  type EstimateDisplayInput,
} from './estimate-display';

const c = getMessages('az').calculator;
const base: EstimateDisplayInput = {
  currency: 'AZN',
  style: 'comfort',
  factor: 3,
  days: 5,
  travelers: 2,
  startDate: '2027-01-24',
  endDate: '2027-01-28',
  nights: 4,
  flight: { totalCents: 30_000 },
  hotel: { totalCents: 15_470, name: 'Mock Comfort Hotel TBS', stars: 4, tier: 'stars' },
  dailyCents: 5_950,
  totalCents: 51_420,
  perPersonCents: 25_710,
  missing: [],
};
const plain = (s: string | null) => s?.replace(/\s/g, ' ');

describe('calculator display', () => {
  it('formats az dates and money like the rest of the page', () => {
    const d = displayEstimate('az', base);
    expect(plain(d.range)).toMatch(/24 yan.*28 yan/);
    expect(plain(d.daily)).toBe('59,50 ₼');
    expect(plain(d.hotel)).toBe('154,70 ₼');
    expect(d.hotelDetail).toBe('Mock Comfort Hotel TBS · 4★ · 4 gecə');
    expect(d.hotelDetailA11y).toBe('Mock Comfort Hotel TBS · 4 ulduz · 4 gecə');
    expect(d.dailyLabel).toBe('Gündəlik xərclər (×3, komfort)');
  });
  it('hotel label follows the style even without a hotel price', () => {
    expect(hotelLabelFor(c, 'comfort', null)).toBe(c.hotelUpper);
    expect(hotelLabelFor(c, 'standard', null)).toBe(c.hotelMid);
    expect(hotelLabelFor(c, 'budget', null)).toBe(c.hotelCheapest);
    expect(hotelLabelFor(c, 'comfort', 'price_position')).toBe(c.hotelUpperByPrice);
    const d = displayEstimate('az', { ...base, hotel: null, missing: ['hotel'] });
    expect(d.hotelLabel).toBe(c.hotelUpper);
    expect(d.hotel).toBeNull();
  });
  it('total label names what is left out', () => {
    expect(totalLabelFor(c, [])).toBe('Cəmi');
    expect(totalLabelFor(c, ['daily'])).toBe('Cəmi, gündəlik xərclərsiz');
    expect(totalLabelFor(c, ['flight', 'daily'])).toBe(c.totalPartial);
    expect(totalLabelFor(c, ['flight', 'hotel'])).toBe(c.totalWithoutBoth);
    expect(
      displayEstimate('az', { ...base, dailyCents: null, missing: ['daily'] }).daily,
    ).toBeNull();
  });
  it('a total of nothing reads "—" with "no price yet", never 0', () => {
    const d = displayEstimate('az', {
      ...base,
      flight: null,
      hotel: null,
      dailyCents: null,
      totalCents: 0,
      perPersonCents: 0,
      missing: ['flight', 'hotel', 'daily'],
    });
    expect(d.total).toBe('—');
    expect(d.total).not.toMatch(/0/);
    expect(d.totalLabel).toBe(c.total);
    expect(d.perPerson).toBe('Hələ qiymət yoxdur');
    for (const locale of ['en', 'ru', 'tr'] as const) {
      const other = displayEstimate(locale, {
        ...base,
        flight: null,
        hotel: null,
        dailyCents: null,
        missing: ['flight', 'hotel', 'daily'],
      });
      expect(other.total).toBe('—');
      expect(other.perPerson).toBe(getMessages(locale).calculator.noPriceYet);
    }
  });
});
