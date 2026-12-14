import type { AltEntry, VisaType } from '@travelapp/core';
import {
  AZ_VISA_SOURCE_DATE,
  AZ_VISA_SOURCE_URL,
  AZ_VISA_VERIFIED_BY,
  azPassportRules2026,
  worldCountries,
} from './az-visa-2026';
import {
  OWNER_SOURCE_URL,
  OWNER_VERIFIED_AT,
  OWNER_VERIFIED_BY,
  ownerCountries,
  ownerRules,
} from './az-visa-owner-2026-12';

export interface SeedCountry {
  code: string;
  iso3: string;
  slug: string;
  nameEn: string;
  nameAz: string;
  nameRu: string;
  nameTr: string;
  region: string;
  currency: string | null;
  flagEmoji: string;
}

// prettier-ignore
const curatedCountries: SeedCountry[] = [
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
 * Every country in the visa table: curated entries (hand-checked names and slugs) win,
 * the rest come from the generated list.
 */
export const countries: SeedCountry[] = [
  ...curatedCountries,
  ...[...worldCountries, ...ownerCountries]
    .filter((w) => !curatedCountries.some((c) => c.code === w.code))
    .map((w) => ({ ...w, region: 'World', currency: null })),
];

export interface SeedRule extends SeedVisaRule {
  evisaUrl: string | null;
  sourceUrl: string;
  verifiedAt: Date;
  verifiedBy: string;
  altEntry: AltEntry | null;
}

/** Wikipedia/Timatic import (see az-visa-2026.ts for the source and date). */
export const RULE_SOURCE_URL = AZ_VISA_SOURCE_URL;
export const RULE_VERIFIED_AT = AZ_VISA_SOURCE_DATE;
export const RULE_VERIFIED_BY = AZ_VISA_VERIFIED_BY;

/**
 * AZ ordinary-passport entry rules: the import, overridden by the owner's list
 * (az-visa-owner-2026-12.ts). Owner rules are not touched by the automatic refresh.
 */
export const azPassportRules: SeedRule[] = (() => {
  const merged = new Map<string, SeedRule>(
    azPassportRules2026.map((r) => [
      r.destination,
      {
        ...r,
        sourceUrl: RULE_SOURCE_URL,
        verifiedAt: RULE_VERIFIED_AT,
        verifiedBy: RULE_VERIFIED_BY,
        altEntry: null,
      },
    ]),
  );
  for (const o of ownerRules) {
    const base = merged.get(o.destination);
    merged.set(o.destination, {
      destination: o.destination,
      type: o.type,
      maxStayDays:
        o.type === 'visa_required'
          ? null
          : o.maxStayDays !== undefined
            ? o.maxStayDays
            : (base?.maxStayDays ?? null),
      evisaUrl:
        o.type === 'visa_free' || o.type === 'visa_required' ? null : (base?.evisaUrl ?? null),
      sourceUrl: OWNER_SOURCE_URL,
      verifiedAt: OWNER_VERIFIED_AT,
      verifiedBy: OWNER_VERIFIED_BY,
      altEntry: o.altEntry ?? null,
    });
  }
  return [...merged.values()];
})();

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

export interface SeedChecklistItem {
  label: Record<'az' | 'en' | 'ru' | 'tr', string>;
  description?: Record<'az' | 'en' | 'ru' | 'tr', string>;
  required: boolean;
}

export interface SeedChecklist {
  destination: string;
  sourceUrl: string;
  appointmentUrl: string | null;
  appointmentProvider: string | null;
  intro: Record<'az' | 'en' | 'ru' | 'tr', string>;
  waitlistInfo: Record<'az' | 'en' | 'ru' | 'tr', string> | null;
  items: SeedChecklistItem[];
}

/** Typical Schengen short-stay (C) visa documents. SAMPLE — must be verified against the official site. */
const schengenItems: SeedChecklistItem[] = [
  {
    label: {
      az: 'Pasport (ən azı 3 ay əlavə etibarlı, 2 boş səhifə)',
      en: 'Passport (valid 3+ months after return, 2 blank pages)',
      ru: 'Паспорт (действует 3+ месяца после возвращения, 2 чистые страницы)',
      tr: 'Pasaport (dönüşten sonra 3+ ay geçerli, 2 boş sayfa)',
    },
    description: {
      az: 'Son 10 ildə verilmiş olmalıdır. Köhnə pasportlarınızın surətlərini də götürün.',
      en: 'Must be issued within the last 10 years. Bring copies of old passports too.',
      ru: 'Должен быть выдан не более 10 лет назад. Возьмите копии старых паспортов.',
      tr: 'Son 10 yıl içinde verilmiş olmalı. Eski pasaportlarınızın kopyalarını da getirin.',
    },
    required: true,
  },
  {
    label: {
      az: 'Doldurulmuş və imzalanmış viza anketi',
      en: 'Completed and signed application form',
      ru: 'Заполненная и подписанная анкета',
      tr: 'Doldurulmuş ve imzalanmış başvuru formu',
    },
    required: true,
  },
  {
    label: {
      az: '2 biometrik foto (35×45 mm)',
      en: '2 biometric photos (35×45 mm)',
      ru: '2 биометрических фото (35×45 мм)',
      tr: '2 biyometrik fotoğraf (35×45 mm)',
    },
    description: {
      az: 'Ağ fon, son 6 ayda çəkilmiş.',
      en: 'White background, taken within the last 6 months.',
      ru: 'Белый фон, сделаны за последние 6 месяцев.',
      tr: 'Beyaz fon, son 6 ay içinde çekilmiş.',
    },
    required: true,
  },
  {
    label: {
      az: 'Tibbi səyahət sığortası (ən azı 30 000 €)',
      en: 'Travel medical insurance (at least €30,000)',
      ru: 'Медицинская страховка (не менее 30 000 €)',
      tr: 'Seyahat sağlık sigortası (en az 30.000 €)',
    },
    required: true,
  },
  {
    label: {
      az: 'Gediş-qayıdış bilet rezervasiyası',
      en: 'Round-trip flight reservation',
      ru: 'Бронь авиабилетов туда и обратно',
      tr: 'Gidiş-dönüş uçuş rezervasyonu',
    },
    required: true,
  },
  {
    label: {
      az: 'Yaşayış yeri təsdiqi (otel rezervasiyası və ya dəvət)',
      en: 'Proof of accommodation (hotel booking or invitation)',
      ru: 'Подтверждение проживания (бронь отеля или приглашение)',
      tr: 'Konaklama belgesi (otel rezervasyonu veya davet)',
    },
    required: true,
  },
  {
    label: {
      az: 'Son 3–6 ayın bank çıxarışı',
      en: 'Bank statements for the last 3–6 months',
      ru: 'Банковская выписка за последние 3–6 месяцев',
      tr: 'Son 3–6 aylık banka hesap dökümü',
    },
    description: {
      az: 'Səfər xərclərini ödəyə biləcəyinizi göstərməlidir.',
      en: 'Should show you can cover the trip costs.',
      ru: 'Должна подтверждать, что вы покроете расходы на поездку.',
      tr: 'Seyahat masraflarını karşılayabileceğinizi göstermeli.',
    },
    required: true,
  },
  {
    label: {
      az: 'İş yerindən arayış (vəzifə, maaş, məzuniyyət)',
      en: 'Employment letter (position, salary, approved leave)',
      ru: 'Справка с работы (должность, зарплата, отпуск)',
      tr: 'İşveren yazısı (pozisyon, maaş, izin)',
    },
    required: true,
  },
  {
    label: {
      az: 'Viza rüsumunun ödənişi',
      en: 'Visa fee payment',
      ru: 'Оплата визового сбора',
      tr: 'Vize ücreti ödemesi',
    },
    required: true,
  },
  {
    label: {
      az: 'Səyahət planı (gün-gün marşrut)',
      en: 'Travel itinerary (day-by-day plan)',
      ru: 'План поездки (маршрут по дням)',
      tr: 'Seyahat planı (gün gün rota)',
    },
    required: false,
  },
];

const schengenWaitlist = {
  az: 'Yalnız rəsmi saytda yeni tarixləri yoxlayın (çox vaxt səhər saatlarında açılır). Rəsmi gözləmə siyahısı varsa, orada qeydiyyatdan keçin. Növbə "satan" vasitəçilərə pul ödəməyin.',
  en: 'Check for new dates on the official site only (they often open in the morning). If there is an official waiting list, register there. Never pay middlemen who "sell" appointments.',
  ru: 'Проверяйте новые даты только на официальном сайте (часто открываются утром). Если есть официальный лист ожидания — запишитесь в него. Не платите посредникам, которые «продают» записи.',
  tr: 'Yeni tarihleri yalnızca resmi sitede kontrol edin (genellikle sabahları açılır). Resmi bekleme listesi varsa oraya kaydolun. Randevu "satan" aracılara asla ödeme yapmayın.',
};

/** SAMPLE DATA ONLY — links and documents must be checked by an admin before real use. */
export const azPassportChecklists: SeedChecklist[] = [
  // Visa-free destinations: border documents (secondary sources — confirm officially).
  {
    destination: 'TR',
    sourceUrl: 'https://vizam.az/en/blog/auto-2026-visa-free-countries-for-azerbaijani-citizens',
    appointmentUrl: null,
    appointmentProvider: null,
    intro: {
      az: 'Türkiyəyə viza lazım deyil (90 günə qədər). Xarici pasport və ya şəxsiyyət vəsiqəsi ilə girmək olar. İşləmək və təhsil üçün ayrıca icazə lazımdır.',
      en: 'No visa needed for Türkiye (up to 90 days). You can enter with a passport or an ID card. Work and study need a separate permit.',
      ru: 'Для Турции виза не нужна (до 90 дней). Можно въехать по загранпаспорту или удостоверению личности. Для работы и учёбы нужно отдельное разрешение.',
      tr: 'Türkiye için vize gerekmez (90 güne kadar). Pasaport veya kimlik kartı ile girilebilir. Çalışma ve eğitim için ayrı izin gerekir.',
    },
    waitlistInfo: null,
    items: [
      {
        label: {
          az: 'Xarici pasport və ya şəxsiyyət vəsiqəsi (ID kart)',
          en: 'Passport or ID card',
          ru: 'Загранпаспорт или удостоверение личности (ID-карта)',
          tr: 'Pasaport veya kimlik kartı',
        },
        required: true,
      },
      {
        label: {
          az: 'Gediş-dönüş bileti',
          en: 'Return ticket',
          ru: 'Билет туда и обратно',
          tr: 'Gidiş-dönüş bileti',
        },
        description: {
          az: 'Sərhəddə soruşula bilər.',
          en: 'May be asked at the border.',
          ru: 'Могут спросить на границе.',
          tr: 'Sınırda sorulabilir.',
        },
        required: false,
      },
      {
        label: {
          az: 'Otel rezervasiyası və ya ünvan',
          en: 'Hotel booking or address',
          ru: 'Бронь отеля или адрес проживания',
          tr: 'Otel rezervasyonu veya adres',
        },
        description: {
          az: 'Sərhəddə soruşula bilər.',
          en: 'May be asked at the border.',
          ru: 'Могут спросить на границе.',
          tr: 'Sınırda sorulabilir.',
        },
        required: false,
      },
    ],
  },
  {
    destination: 'GE',
    sourceUrl: 'https://vizam.az/en/blog/auto-2026-visa-free-countries-for-azerbaijani-citizens',
    appointmentUrl: null,
    appointmentProvider: null,
    intro: {
      az: 'Gürcüstana viza lazım deyil (1 ilə qədər). Xarici pasport və ya şəxsiyyət vəsiqəsi ilə girmək olar. Abxaziya və ya Cənubi Osetiyaya Rusiya tərəfdən giriş etmisinizsə, sərhəddə buraxılmaya bilərsiniz.',
      en: 'No visa needed for Georgia (up to 1 year). You can enter with a passport or an ID card. If you entered Abkhazia or South Ossetia from Russia, you may be refused at the border.',
      ru: 'Для Грузии виза не нужна (до 1 года). Можно въехать по загранпаспорту или удостоверению личности. Если вы въезжали в Абхазию или Южную Осетию со стороны России, на границе могут отказать.',
      tr: "Gürcistan için vize gerekmez (1 yıla kadar). Pasaport veya kimlik kartı ile girilebilir. Abhazya veya Güney Osetya'ya Rusya tarafından girdiyseniz sınırda geri çevrilebilirsiniz.",
    },
    waitlistInfo: null,
    items: [
      {
        label: {
          az: 'Xarici pasport və ya şəxsiyyət vəsiqəsi (ID kart)',
          en: 'Passport or ID card',
          ru: 'Загранпаспорт или удостоверение личности (ID-карта)',
          tr: 'Pasaport veya kimlik kartı',
        },
        required: true,
      },
      {
        label: {
          az: 'Səyahət sığortası',
          en: 'Travel insurance',
          ru: 'Туристическая страховка',
          tr: 'Seyahat sigortası',
        },
        description: {
          az: 'Məcburi deyil, amma tövsiyə olunur.',
          en: 'Not mandatory, but recommended.',
          ru: 'Не обязательна, но рекомендуется.',
          tr: 'Zorunlu değil ama önerilir.',
        },
        required: false,
      },
    ],
  },
  {
    destination: 'AE',
    sourceUrl: 'https://en.wikipedia.org/wiki/Visa_requirements_for_Azerbaijani_citizens',
    appointmentUrl: null,
    appointmentProvider: null,
    intro: {
      az: 'BƏƏ-yə viza lazım deyil (180 gün ərzində 90 günə qədər). Giriş icazəsi hava limanında verilir.',
      en: 'No visa needed for the UAE (up to 90 days within 180 days). The entry permit is issued at the airport.',
      ru: 'Для ОАЭ виза не нужна (до 90 дней в течение 180 дней). Разрешение на въезд выдают в аэропорту.',
      tr: 'BAE için vize gerekmez (180 gün içinde 90 güne kadar). Giriş izni havalimanında verilir.',
    },
    waitlistInfo: null,
    items: [
      {
        label: {
          az: 'Pasport (ən azı 6 ay etibarlı)',
          en: 'Passport (valid for at least 6 months)',
          ru: 'Паспорт (действителен не менее 6 месяцев)',
          tr: 'Pasaport (en az 6 ay geçerli)',
        },
        required: true,
      },
      {
        label: {
          az: 'Gediş-dönüş bileti',
          en: 'Return ticket',
          ru: 'Билет туда и обратно',
          tr: 'Gidiş-dönüş bileti',
        },
        description: {
          az: 'Sərhəddə soruşula bilər.',
          en: 'May be asked at the border.',
          ru: 'Могут спросить на границе.',
          tr: 'Sınırda sorulabilir.',
        },
        required: false,
      },
      {
        label: {
          az: 'Otel rezervasiyası və ya ünvan',
          en: 'Hotel booking or address',
          ru: 'Бронь отеля или адрес проживания',
          tr: 'Otel rezervasyonu veya adres',
        },
        description: {
          az: 'Sərhəddə soruşula bilər.',
          en: 'May be asked at the border.',
          ru: 'Могут спросить на границе.',
          tr: 'Sınırda sorulabilir.',
        },
        required: false,
      },
      {
        label: {
          az: 'Səyahət sığortası',
          en: 'Travel insurance',
          ru: 'Туристическая страховка',
          tr: 'Seyahat sigortası',
        },
        description: {
          az: 'Məcburi deyil, amma tövsiyə olunur.',
          en: 'Not mandatory, but recommended.',
          ru: 'Не обязательна, но рекомендуется.',
          tr: 'Zorunlu değil ama önerilir.',
        },
        required: false,
      },
    ],
  },
  {
    destination: 'CN',
    sourceUrl: 'https://en.wikipedia.org/wiki/Visa_requirements_for_Azerbaijani_citizens',
    appointmentUrl: null,
    appointmentProvider: null,
    intro: {
      az: 'Çinə viza lazım deyil: hər səfər 30 günə qədər, 180 gün ərzində cəmi 90 gün. Turizm, ailə ziyarəti və işgüzar səfər üçündür; işləmək və təhsil üçün viza lazımdır. Honkonq və Makao bu rejimə daxil deyil.',
      en: 'No visa needed for China: up to 30 days per trip, 90 days in total within 180 days. For tourism, family visits and business trips; work and study need a visa. Hong Kong and Macao are not covered.',
      ru: 'Для Китая виза не нужна: до 30 дней за поездку, всего 90 дней в течение 180 дней. Для туризма, визитов к родным и деловых поездок; для работы и учёбы нужна виза. Гонконг и Макао не входят.',
      tr: 'Çin için vize gerekmez: her seyahatte 30 güne kadar, 180 gün içinde toplam 90 gün. Turizm, aile ziyareti ve iş seyahati için; çalışma ve eğitim için vize gerekir. Hong Kong ve Makao dahil değildir.',
    },
    waitlistInfo: null,
    items: [
      {
        label: {
          az: 'Pasport (ən azı 6 ay etibarlı)',
          en: 'Passport (valid for at least 6 months)',
          ru: 'Паспорт (действителен не менее 6 месяцев)',
          tr: 'Pasaport (en az 6 ay geçerli)',
        },
        required: true,
      },
      {
        label: {
          az: 'Gediş-dönüş bileti',
          en: 'Return ticket',
          ru: 'Билет туда и обратно',
          tr: 'Gidiş-dönüş bileti',
        },
        description: {
          az: 'Sərhəddə soruşula bilər.',
          en: 'May be asked at the border.',
          ru: 'Могут спросить на границе.',
          tr: 'Sınırda sorulabilir.',
        },
        required: false,
      },
      {
        label: {
          az: 'Otel rezervasiyası və ya ünvan',
          en: 'Hotel booking or address',
          ru: 'Бронь отеля или адрес проживания',
          tr: 'Otel rezervasyonu veya adres',
        },
        description: {
          az: 'Sərhəddə soruşula bilər.',
          en: 'May be asked at the border.',
          ru: 'Могут спросить на границе.',
          tr: 'Sınırda sorulabilir.',
        },
        required: false,
      },
      {
        label: {
          az: 'Səyahət sığortası',
          en: 'Travel insurance',
          ru: 'Туристическая страховка',
          tr: 'Seyahat sigortası',
        },
        description: {
          az: 'Məcburi deyil, amma tövsiyə olunur.',
          en: 'Not mandatory, but recommended.',
          ru: 'Не обязательна, но рекомендуется.',
          tr: 'Zorunlu değil ama önerilir.',
        },
        required: false,
      },
    ],
  },
  {
    // Visa-free entry: documents checked at the border. Source: vizam.az travel guide — confirm officially.
    destination: 'EC',
    sourceUrl: 'https://vizam.az/en/blog/auto-2026-visa-free-countries-for-azerbaijani-citizens',
    appointmentUrl: null,
    appointmentProvider: null,
    intro: {
      az: 'Ekvadora viza lazım deyil (90 günə qədər). Sərhəddə bu sənədlər soruşula bilər.',
      en: 'No visa needed for Ecuador (up to 90 days). Border officers may ask for these documents.',
      ru: 'Для Эквадора виза не нужна (до 90 дней). На границе могут попросить эти документы.',
      tr: 'Ekvador için vize gerekmez (90 güne kadar). Sınırda bu belgeler istenebilir.',
    },
    waitlistInfo: null,
    items: [
      {
        label: {
          az: 'Pasport (ən azı 6 ay etibarlı)',
          en: 'Passport (valid for at least 6 months)',
          ru: 'Паспорт (действителен не менее 6 месяцев)',
          tr: 'Pasaport (en az 6 ay geçerli)',
        },
        required: true,
      },
      {
        label: {
          az: 'Gediş-dönüş bileti',
          en: 'Return ticket',
          ru: 'Билет туда и обратно',
          tr: 'Gidiş-dönüş bileti',
        },
        required: true,
      },
      {
        label: {
          az: 'Otel rezervasiyası və ya dəvət məktubu',
          en: 'Hotel booking or invitation letter',
          ru: 'Бронь отеля или приглашение',
          tr: 'Otel rezervasyonu veya davet mektubu',
        },
        required: true,
      },
      {
        label: {
          az: 'Maliyyə vəziyyətini sübut edən sənəd',
          en: 'Proof of funds',
          ru: 'Документ, подтверждающий финансовое положение',
          tr: 'Mali durumu gösteren belge',
        },
        description: {
          az: 'Tövsiyə olunur: bank çıxarışı, kart və ya nağd pul.',
          en: 'Recommended: bank statement, card or cash.',
          ru: 'Рекомендуется: выписка из банка, карта или наличные.',
          tr: 'Önerilir: banka dökümü, kart veya nakit.',
        },
        required: false,
      },
      {
        label: {
          az: 'Səyahət sığortası',
          en: 'Travel insurance',
          ru: 'Туристическая страховка',
          tr: 'Seyahat sigortası',
        },
        description: {
          az: 'Məcburi deyil, amma tövsiyə olunur.',
          en: 'Not mandatory, but recommended.',
          ru: 'Не обязательна, но рекомендуется.',
          tr: 'Zorunlu değil ama önerilir.',
        },
        required: false,
      },
    ],
  },
  {
    destination: 'DE',
    sourceUrl: 'https://baku.diplo.de/',
    appointmentUrl: 'https://baku.diplo.de/',
    appointmentProvider: 'Embassy',
    intro: {
      az: 'Qısamüddətli Şengen vizası (C tipi), 90 günə qədər.',
      en: 'Short-stay Schengen visa (type C), up to 90 days.',
      ru: 'Краткосрочная шенгенская виза (тип C), до 90 дней.',
      tr: 'Kısa süreli Schengen vizesi (C tipi), 90 güne kadar.',
    },
    waitlistInfo: schengenWaitlist,
    items: schengenItems,
  },
  {
    destination: 'IT',
    sourceUrl: 'https://ambbaku.esteri.it/',
    appointmentUrl: 'https://ambbaku.esteri.it/',
    appointmentProvider: 'Embassy',
    intro: {
      az: 'Qısamüddətli Şengen vizası (C tipi), 90 günə qədər.',
      en: 'Short-stay Schengen visa (type C), up to 90 days.',
      ru: 'Краткосрочная шенгенская виза (тип C), до 90 дней.',
      tr: 'Kısa süreli Schengen vizesi (C tipi), 90 güne kadar.',
    },
    waitlistInfo: schengenWaitlist,
    items: schengenItems,
  },
  {
    destination: 'GB',
    sourceUrl: 'https://www.gov.uk/standard-visitor',
    appointmentUrl: 'https://www.gov.uk/standard-visitor/apply-standard-visitor-visa',
    appointmentProvider: 'GOV.UK',
    intro: {
      az: 'Standart Visitor viza (turizm, ailə ziyarəti), adətən 6 aya qədər. Müraciət onlayn edilir, sonra biometrik məlumat verilir.',
      en: 'Standard Visitor visa (tourism, visiting family), usually up to 6 months. Apply online, then give biometrics.',
      ru: 'Стандартная гостевая виза (туризм, визит к родным), обычно до 6 месяцев. Подача онлайн, затем сдача биометрии.',
      tr: 'Standart Ziyaretçi vizesi (turizm, aile ziyareti), genellikle 6 aya kadar. Online başvuru, ardından biyometri.',
    },
    waitlistInfo: null,
    items: [
      {
        label: {
          az: 'Etibarlı pasport',
          en: 'Valid passport',
          ru: 'Действующий паспорт',
          tr: 'Geçerli pasaport',
        },
        required: true,
      },
      {
        label: {
          az: 'GOV.UK saytında onlayn müraciət',
          en: 'Online application on GOV.UK',
          ru: 'Онлайн-заявка на GOV.UK',
          tr: 'GOV.UK üzerinden online başvuru',
        },
        required: true,
      },
      {
        label: {
          az: 'Maliyyə vəziyyətini göstərən sənədlər (bank çıxarışı)',
          en: 'Proof of funds (bank statements)',
          ru: 'Подтверждение средств (банковская выписка)',
          tr: 'Mali durum belgesi (banka dökümü)',
        },
        required: true,
      },
      {
        label: {
          az: 'İş və ya təhsil yerindən arayış',
          en: 'Letter from employer or school',
          ru: 'Справка с работы или учёбы',
          tr: 'İşveren veya okul yazısı',
        },
        required: true,
      },
      {
        label: {
          az: 'Səfər planı və yaşayış yeri',
          en: 'Travel plans and accommodation',
          ru: 'План поездки и проживание',
          tr: 'Seyahat planı ve konaklama',
        },
        required: true,
      },
      {
        label: {
          az: 'Sənədlərin ingiliscə tərcüməsi',
          en: 'English translations of documents',
          ru: 'Переводы документов на английский',
          tr: 'Belgelerin İngilizce çevirileri',
        },
        description: {
          az: 'İngiliscə olmayan hər sənəd üçün.',
          en: 'For every document not in English.',
          ru: 'Для каждого документа не на английском.',
          tr: 'İngilizce olmayan her belge için.',
        },
        required: true,
      },
      {
        label: {
          az: 'Biometrik məlumatların verilməsi (görüş)',
          en: 'Biometrics appointment',
          ru: 'Сдача биометрии (запись)',
          tr: 'Biyometri randevusu',
        },
        required: true,
      },
    ],
  },
];
