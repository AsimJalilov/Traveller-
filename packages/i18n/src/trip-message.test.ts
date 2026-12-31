import { describe, expect, it } from 'vitest';
import { LOCALES } from './locales';
import { buildTripReminderMessage, type TripMessageInput } from './trip-message';

const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
const url = 'https://app.test/en/trips/t1';
const price = (over: Partial<Extract<TripMessageInput, { kind: 'price' }>> = {}) =>
  ({
    kind: 'price',
    origin: 'GYD',
    destination: 'TBS',
    destinationName: 'Georgia',
    priceCents: 23_000,
    previousCents: 20_000,
    currency: 'USD',
    direction: 'up',
    percent: 15,
    everyDays: 3,
    url,
    ...over,
  }) as const;

describe('buildTripReminderMessage', () => {
  it('departure 7 days and tomorrow', () => {
    const m = buildTripReminderMessage('en', {
      kind: 'departure',
      countryName: 'Georgia',
      daysLeft: 7,
      url,
    });
    expect(m.subject).toBe('7 days to go until your Georgia trip');
    expect(m.url).toBe(url);
    expect(m.linkLabel).toBe('View trip');
    expect(
      buildTripReminderMessage('az', {
        kind: 'departure',
        countryName: 'Gürcüstan',
        daysLeft: 1,
        url,
      }).subject,
    ).toBe('Sabah Gürcüstan səfəri!');
    expect(
      buildTripReminderMessage('ru', { kind: 'departure', countryName: 'Грузия', daysLeft: 7, url })
        .subject,
    ).toBe('Грузия: до поездки осталось 7 дней');
  });

  it('checklist and hotel', () => {
    const c = buildTripReminderMessage('az', {
      kind: 'checklist',
      countryName: 'Çin',
      daysLeft: 3,
      missingRequired: 2,
      url,
    });
    expect(c.subject).toBe('Çin: 2 sənəd hələ hazır deyil');
    expect(c.text).toBe('Səfərə 3 gün qalıb.');
    const h = buildTripReminderMessage('en', {
      kind: 'hotel',
      countryName: 'UAE',
      daysLeft: 14,
      url,
    });
    expect(h.subject).toBe('UAE: hotel not booked yet');
    expect(h.text).toBe('14 days to go.');
    const tr = buildTripReminderMessage('az', {
      kind: 'transit',
      countryName: 'Fransa',
      airport: 'IST',
      passportName: 'Azərbaycan',
      url,
    });
    expect(tr.subject).toBe('Tranzit: IST aktarmasını yoxlayın');
    expect(tr.text).toBe(
      'IST aktarması üçün Azərbaycan pasportu ilə viza / ETA lazım ola bilər. Yoxlayın.',
    );
    expect(tr.url).toBe(url);
  });

  it('price rise, fall and no change with amount and percent in each currency', () => {
    expect(plain(buildTripReminderMessage('en', price()).subject)).toBe(
      'GYD → Georgia (TBS): flights up 15% — now $230',
    );
    expect(plain(buildTripReminderMessage('en', price()).text)).toContain(
      '+$30 (15%) since the last update.',
    );
    const azn = buildTripReminderMessage(
      'az',
      price({
        currency: 'AZN',
        priceCents: 34_000,
        previousCents: 39_100,
        direction: 'down',
        percent: 13,
      }),
    );
    expect(plain(azn.subject)).toMatch(/13% ucuzlaşdı — indi 340.*₼/);
    expect(plain(azn.text)).toMatch(/−51.*₼ \(13%\)/);
    const eur = buildTripReminderMessage(
      'ru',
      price({
        currency: 'EUR',
        priceCents: 21_000,
        previousCents: 21_000,
        direction: 'same',
        percent: 0,
      }),
    );
    expect(plain(eur.subject)).toMatch(/не изменилась — 210.*€/);
    expect(eur.text).toContain('С прошлого обновления без изменений.');
  });

  it('first update gives the current price only', () => {
    const m = buildTripReminderMessage(
      'tr',
      price({ previousCents: null, direction: 'first', percent: 0, everyDays: 4 }),
    );
    expect(plain(m.subject)).toBe('GYD → Georgia (TBS): uçak bileti şu an $230');
    expect(m.text).toContain('4 günde bir');
    expect(m.text).not.toMatch(/[+−]\$/);
  });

  it('fills every placeholder in all locales', () => {
    for (const l of LOCALES) {
      for (const input of [
        { kind: 'departure', countryName: 'X', daysLeft: 7, url },
        { kind: 'departure', countryName: 'X', daysLeft: 1, url },
        { kind: 'checklist', countryName: 'X', daysLeft: 14, missingRequired: 5, url },
        { kind: 'hotel', countryName: 'X', daysLeft: 14, url },
        price(),
        price({ direction: 'down', priceCents: 18_000 }),
        price({ direction: 'same', priceCents: 20_000 }),
        price({ direction: 'first', previousCents: null }),
      ] as TripMessageInput[]) {
        const m = buildTripReminderMessage(l, input);
        expect(`${m.subject} ${m.text} ${m.linkLabel}`).not.toMatch(/\{\w+\}/);
      }
    }
  });
});
