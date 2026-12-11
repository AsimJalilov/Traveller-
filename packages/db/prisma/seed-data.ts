import type { VisaType } from '@travelapp/core';

export interface SeedCountry {
  code: string;
  iso3: string;
  slug: string;
  nameEn: string;
  nameAz: string;
  nameRu: string;
  nameTr: string;
  region: string;
  currency: string;
  flagEmoji: string;
}

// prettier-ignore
export const countries: SeedCountry[] = [
  { code: 'AZ', iso3: 'AZE', slug: 'azerbaijan', nameEn: 'Azerbaijan', nameAz: 'Azərbaycan', nameRu: 'Азербайджан', nameTr: 'Azerbaycan', region: 'Caucasus', currency: 'AZN', flagEmoji: '🇦🇿' },
  { code: 'GE', iso3: 'GEO', slug: 'georgia', nameEn: 'Georgia', nameAz: 'Gürcüstan', nameRu: 'Грузия', nameTr: 'Gürcistan', region: 'Caucasus', currency: 'GEL', flagEmoji: '🇬🇪' },
  { code: 'TR', iso3: 'TUR', slug: 'turkiye', nameEn: 'Türkiye', nameAz: 'Türkiyə', nameRu: 'Турция', nameTr: 'Türkiye', region: 'Europe/Asia', currency: 'TRY', flagEmoji: '🇹🇷' },
  { code: 'UZ', iso3: 'UZB', slug: 'uzbekistan', nameEn: 'Uzbekistan', nameAz: 'Özbəkistan', nameRu: 'Узбекистан', nameTr: 'Özbekistan', region: 'Central Asia', currency: 'UZS', flagEmoji: '🇺🇿' },
  { code: 'KZ', iso3: 'KAZ', slug: 'kazakhstan', nameEn: 'Kazakhstan', nameAz: 'Qazaxıstan', nameRu: 'Казахстан', nameTr: 'Kazakistan', region: 'Central Asia', currency: 'KZT', flagEmoji: '🇰🇿' },
  { code: 'KG', iso3: 'KGZ', slug: 'kyrgyzstan', nameEn: 'Kyrgyzstan', nameAz: 'Qırğızıstan', nameRu: 'Киргизия', nameTr: 'Kırgızistan', region: 'Central Asia', currency: 'KGS', flagEmoji: '🇰🇬' },
  { code: 'RU', iso3: 'RUS', slug: 'russia', nameEn: 'Russia', nameAz: 'Rusiya', nameRu: 'Россия', nameTr: 'Rusya', region: 'Europe/Asia', currency: 'RUB', flagEmoji: '🇷🇺' },
  { code: 'BY', iso3: 'BLR', slug: 'belarus', nameEn: 'Belarus', nameAz: 'Belarus', nameRu: 'Беларусь', nameTr: 'Belarus', region: 'Europe', currency: 'BYN', flagEmoji: '🇧🇾' },
  { code: 'MD', iso3: 'MDA', slug: 'moldova', nameEn: 'Moldova', nameAz: 'Moldova', nameRu: 'Молдова', nameTr: 'Moldova', region: 'Europe', currency: 'MDL', flagEmoji: '🇲🇩' },
  { code: 'RS', iso3: 'SRB', slug: 'serbia', nameEn: 'Serbia', nameAz: 'Serbiya', nameRu: 'Сербия', nameTr: 'Sırbistan', region: 'Europe', currency: 'RSD', flagEmoji: '🇷🇸' },
  { code: 'MY', iso3: 'MYS', slug: 'malaysia', nameEn: 'Malaysia', nameAz: 'Malayziya', nameRu: 'Малайзия', nameTr: 'Malezya', region: 'Asia', currency: 'MYR', flagEmoji: '🇲🇾' },
  { code: 'MV', iso3: 'MDV', slug: 'maldives', nameEn: 'Maldives', nameAz: 'Maldiv adaları', nameRu: 'Мальдивы', nameTr: 'Maldivler', region: 'Asia', currency: 'MVR', flagEmoji: '🇲🇻' },
  { code: 'ID', iso3: 'IDN', slug: 'indonesia', nameEn: 'Indonesia', nameAz: 'İndoneziya', nameRu: 'Индонезия', nameTr: 'Endonezya', region: 'Asia', currency: 'IDR', flagEmoji: '🇮🇩' },
  { code: 'LK', iso3: 'LKA', slug: 'sri-lanka', nameEn: 'Sri Lanka', nameAz: 'Şri-Lanka', nameRu: 'Шри-Ланка', nameTr: 'Sri Lanka', region: 'Asia', currency: 'LKR', flagEmoji: '🇱🇰' },
  { code: 'AE', iso3: 'ARE', slug: 'uae', nameEn: 'United Arab Emirates', nameAz: 'BƏƏ', nameRu: 'ОАЭ', nameTr: 'BAE', region: 'Middle East', currency: 'AED', flagEmoji: '🇦🇪' },
  { code: 'EG', iso3: 'EGY', slug: 'egypt', nameEn: 'Egypt', nameAz: 'Misir', nameRu: 'Египет', nameTr: 'Mısır', region: 'Africa', currency: 'EGP', flagEmoji: '🇪🇬' },
  { code: 'DE', iso3: 'DEU', slug: 'germany', nameEn: 'Germany', nameAz: 'Almaniya', nameRu: 'Германия', nameTr: 'Almanya', region: 'Europe', currency: 'EUR', flagEmoji: '🇩🇪' },
  { code: 'IT', iso3: 'ITA', slug: 'italy', nameEn: 'Italy', nameAz: 'İtaliya', nameRu: 'Италия', nameTr: 'İtalya', region: 'Europe', currency: 'EUR', flagEmoji: '🇮🇹' },
  { code: 'GB', iso3: 'GBR', slug: 'united-kingdom', nameEn: 'United Kingdom', nameAz: 'Böyük Britaniya', nameRu: 'Великобритания', nameTr: 'Birleşik Krallık', region: 'Europe', currency: 'GBP', flagEmoji: '🇬🇧' },
];

export interface SeedVisaRule {
  destination: string;
  type: VisaType;
  maxStayDays: number | null;
}

/**
 * SAMPLE DATA ONLY — for local development and UI work.
 * Every record is intentionally seeded with an old verification date so it shows up
 * as "needs review" in the admin panel until a human verifies it against the official source.
 */
export const azPassportRules: SeedVisaRule[] = [
  { destination: 'GE', type: 'visa_free', maxStayDays: 360 },
  { destination: 'TR', type: 'visa_free', maxStayDays: 90 },
  { destination: 'UZ', type: 'visa_free', maxStayDays: 90 },
  { destination: 'KZ', type: 'visa_free', maxStayDays: 30 },
  { destination: 'KG', type: 'visa_free', maxStayDays: 90 },
  { destination: 'RU', type: 'visa_free', maxStayDays: 90 },
  { destination: 'BY', type: 'visa_free', maxStayDays: 30 },
  { destination: 'MD', type: 'visa_free', maxStayDays: 90 },
  { destination: 'RS', type: 'visa_free', maxStayDays: 30 },
  { destination: 'MY', type: 'visa_free', maxStayDays: 30 },
  { destination: 'MV', type: 'visa_on_arrival', maxStayDays: 30 },
  { destination: 'ID', type: 'visa_on_arrival', maxStayDays: 30 },
  { destination: 'LK', type: 'eta', maxStayDays: 30 },
  { destination: 'EG', type: 'evisa', maxStayDays: 30 },
  { destination: 'AE', type: 'evisa', maxStayDays: 30 },
  { destination: 'DE', type: 'visa_required', maxStayDays: 90 },
  { destination: 'IT', type: 'visa_required', maxStayDays: 90 },
  { destination: 'GB', type: 'visa_required', maxStayDays: 180 },
];

export interface SeedGuide {
  countryCode: string;
  avgDailyBudget: number;
  safety: number;
  language: string;
  plugType: string;
  tips: Record<'az' | 'en' | 'ru' | 'tr', string[]>;
}

export const guides: SeedGuide[] = [
  {
    countryCode: 'GE',
    avgDailyBudget: 35,
    safety: 4,
    language: 'Georgian',
    plugType: 'C, F',
    tips: {
      az: ['Bakı–Tbilisi qatarı ən ucuz yollardan biridir.', 'Bolt taksidən istifadə edin.'],
      en: ['The Baku–Tbilisi train is one of the cheapest routes.', 'Use Bolt for taxis.'],
      ru: ['Поезд Баку–Тбилиси — один из самых дешёвых вариантов.', 'Используйте Bolt для такси.'],
      tr: ['Bakü–Tiflis treni en ucuz yollardan biridir.', 'Taksi için Bolt kullanın.'],
    },
  },
  {
    countryCode: 'TR',
    avgDailyBudget: 45,
    safety: 4,
    language: 'Turkish',
    plugType: 'C, F',
    tips: {
      az: ['İstanbulda İstanbulkart alın.', 'Daxili uçuşlar avtobusdan ucuz ola bilər.'],
      en: ['Get an Istanbulkart in Istanbul.', 'Domestic flights can be cheaper than buses.'],
      ru: ['Купите Istanbulkart в Стамбуле.', 'Внутренние рейсы бывают дешевле автобусов.'],
      tr: ["İstanbul'da İstanbulkart alın.", 'İç hat uçuşları otobüsten ucuz olabilir.'],
    },
  },
  {
    countryCode: 'UZ',
    avgDailyBudget: 30,
    safety: 4,
    language: 'Uzbek',
    plugType: 'C, F',
    tips: {
      az: ['Daşkənd–Səmərqənd sürət qatarı biletlərini əvvəlcədən alın.'],
      en: ['Book Tashkent–Samarkand high-speed train tickets in advance.'],
      ru: ['Билеты на скоростной поезд Ташкент–Самарканд покупайте заранее.'],
      tr: ['Taşkent–Semerkant hızlı tren biletlerini önceden alın.'],
    },
  },
];

export const SEED_SOURCE_URL = 'https://mfa.gov.az/en';
export const SEED_VERIFIED_BY = 'seed (unverified sample data)';
export const SEED_VERIFIED_AT = new Date('2000-01-01T00:00:00Z');
