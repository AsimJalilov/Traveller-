import { describe, expect, it } from 'vitest';
import { containsLink, endsWithTld, findLink } from './links';

// The spec's link-detector cases (docs/specs/2026-12-28-discount-codes.md).
const REJECTED = [
  'https://site.com',
  'http://x.az/a',
  'hxxp://site.com',
  'www.site.com',
  'WWW site com',
  'site.com',
  'site . com',
  's i t e . c o m',
  'site(dot)com',
  'site [dot] com',
  'site nöqtə com',
  'site точка ru',
  'site nokta com.tr',
  'booking.com',
  'booking nöqtə com',
  'Booking.com',
  'azal nöqtə az',
  'site。com',
  'site․com',
  'ѕіte.соm',
  'site\u200B.com',
  'bit.ly/abc',
  'bitly abc',
  't.me/channel',
  't me channel',
  'wa.me/994501234567',
  'goo gl/xyz',
  '192.168.0.1',
  'user@mail.com',
  '@mychannel',
  'mailto:a@b.az',
  'javascript:alert(1)',
  'QR kodu skan et',
  'linkə keç',
  'keçidə daxil olun',
  'sərhəd keçidi haqqında keçidə baxın',
  'ссылка в профиле',
  "bağlantı bio'da",
  // More hiding tricks
  'Endirim Booking.com-da keçərlidir',
  'site,com',
  'site{.}com',
  'site dot com slash promo',
  'ｓｉｔｅ．ｃｏｍ',
];

const ACCEPTED = [
  'Booking-də min. 100 AZN sifariş',
  'Yalnız Bakı–Tbilisi, 1–31 mart',
  'Yeni istifadəçilər üçün',
  'Tətbiqdə keçərlidir',
  '10.03.2027-dək uçuşlar',
  '3.5 saatdan uzun turlar',
  'SPRING25',
  'AZAL',
  'AJet',
  'Booking',
  'Qatar Yolları',
  'B&B Hotels',
  'Pegasus',
  'BAKU-AZ',
  // Sentence ends with a space after the dot are not domains.
  'Yalnız tətbiqdə. In app only',
  'Valid on app. No minimum spend',
  'Только для новых пользователей, мин. 2 ночи',
  'Yeni üzvlər üçün, min. 50 TL, 1.03-dən',
  'LinkedIn istifadəçiləri üçün deyil',
  // "Keçid" as a crossing or passage in traveller tips, not a pointer.
  'Paris aeroportunda sərhəd keçidi uzun çəkə bilər',
  'Yeraltı keçiddən stansiyaya çıxın',
  'Keçid məntəqəsində pasportu yoxlayırlar',
];

describe('containsLink', () => {
  it.each(REJECTED)('rejects %j', (text) => {
    expect(containsLink(text)).toBe(true);
  });
  it.each(ACCEPTED)('accepts %j', (text) => {
    expect(findLink(text)).toBeNull();
  });
  it('returns the matched part', () => {
    expect(findLink('Yalnız booking nöqtə com-da')).toContain('booking.com');
    expect(findLink('bax site.az')).toBe('site.az');
  });
  it('pointer words can be switched off (promo codes)', () => {
    expect(containsLink('SALE-DM')).toBe(true);
    expect(containsLink('SALE-DM', { pointers: false })).toBe(false);
    expect(containsLink('WWW2025X', { pointers: false })).toBe(true);
  });
});

describe('endsWithTld', () => {
  it('flags codes ending in a TLD after a separator', () => {
    expect(endsWithTld('BAKU-AZ')).toBe(true);
    expect(endsWithTld('SITE-COM')).toBe(true);
    expect(endsWithTld('SPRING25')).toBe(false);
    expect(endsWithTld('SUMMER_2027')).toBe(false);
  });
});
