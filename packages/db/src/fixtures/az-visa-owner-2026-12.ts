import type { AltEntry, VisaType } from '@travelapp/core';

/**
 * Entry rules the platform owner supplied on 14 Dec 2026 for ORDINARY Azerbaijani passports.
 * They take precedence over the Wikipedia import and are never changed by the automatic
 * refresh: when the source disagrees, an admin gets a review item instead.
 * The official place to confirm them is the Ministry of Foreign Affairs page below.
 */
export const OWNER_SOURCE_URL = 'https://mfa.gov.az/en/category/visa/visa-free-countries';
export const OWNER_VERIFIED_AT = new Date('2026-12-14T00:00:00Z');
export const OWNER_VERIFIED_BY = 'Owner list 2026-12-14';

export interface OwnerRule {
  destination: string;
  type: VisaType;
  /** undefined keeps the stay from the import; null means "not stated". */
  maxStayDays?: number | null;
  altEntry?: AltEntry;
}

/** Destinations missing from the UN-based country list that the owner's list mentions. */
export const ownerCountries = [
  {
    code: 'HK',
    iso3: 'HKG',
    slug: 'hong-kong',
    nameEn: 'Hong Kong',
    nameAz: 'Honkonq',
    nameRu: 'Гонконг',
    nameTr: 'Hong Kong',
    flagEmoji: '🇭🇰',
  },
  {
    code: 'MO',
    iso3: 'MAC',
    slug: 'macao',
    nameEn: 'Macao',
    nameAz: 'Makao',
    nameRu: 'Макао',
    nameTr: 'Makao',
    flagEmoji: '🇲🇴',
  },
];

const free = (destination: string, maxStayDays?: number | null): OwnerRule => ({
  destination,
  type: 'visa_free',
  maxStayDays,
});
const voa = (destination: string, maxStayDays?: number | null): OwnerRule => ({
  destination,
  type: 'visa_on_arrival',
  maxStayDays,
});
const eta = (destination: string, maxStayDays?: number | null): OwnerRule => ({
  destination,
  type: 'eta',
  maxStayDays,
});
const required = (destination: string): OwnerRule => ({
  destination,
  type: 'visa_required',
  maxStayDays: null,
});
const evisa = (destination: string, maxStayDays?: number | null): OwnerRule => ({
  destination,
  type: 'evisa',
  maxStayDays,
});

// prettier-ignore
export const ownerRules: OwnerRule[] = [
  // Owner correction 2026-12-14: visa required
  required('TN'), required('TM'),
  // 1. Visa-free
  free('TR', 90), free('GE', 90), free('RU', 90), free('BY', 90), free('UA', 90), free('MD', 90),
  free('RS', 90), free('AL', 90), free('BA', 90),
  free('KZ', 90), free('UZ', 90), free('KG', 90), free('TJ', 90),
  free('AE', 90), free('QA', 30), free('JO', 90), free('MV', 90), free('CN', 30), free('MY', 30), free('IR', 15),
  free('MA', 90),
  free('CO', 90), free('AG', 180), free('BS', 90), free('BB', 28), free('DM', 21), free('VC', 90), free('SR', 90),
  free('VU', 120), free('FM', 30),
  // 2. Visa on arrival
  voa('TH', 15), voa('ID', 30), voa('KH', 30), voa('LA', 30), voa('NP'), voa('BD', 30), voa('LB', 30),
  voa('MO', 30), voa('TL', 30),
  voa('EG', 30), voa('TZ', 90), voa('MG'), voa('MU', 60), voa('KM', 45), voa('BI', 30), voa('DJ'),
  voa('GW', 90), voa('MW'), voa('MZ'), voa('NA'), voa('ZW', 30),
  voa('JM'), voa('GD', null), voa('MH'), voa('TV', 30),
  // 3. ETA and e-Visa
  eta('LK', 30), eta('KE', 90), eta('SC', 90), eta('CI', 90),
  evisa('IN'), evisa('VN'), evisa('BH', null), evisa('OM', null), evisa('SG', null), evisa('HK', null),
  evisa('CU'), evisa('ET'), evisa('GA'), evisa('GH'), evisa('NG'), evisa('NZ', null), evisa('PG'),
  evisa('IQ'), evisa('MR'),
  // 4. Visa required, but a valid visa of another country is accepted
  {
    destination: 'ME', type: 'visa_required', maxStayDays: null,
    altEntry: {
      visas: ['SCHENGEN', 'US', 'GB', 'IE', 'CA', 'AU', 'JP', 'NZ'], maxStayDays: 30,
      conditions: {
        az: 'Viza və ya yaşayış icazəsi girişdə qüvvədə olmalıdır; qalma vizanın bitmə tarixini keçməməlidir. Fərdi mənzildə qalanda 24 saat ərzində qeydiyyat (Beli Karton) lazımdır. 2026-cı ildən vizasız rejim ləğv edilib; adi viza VFS Global vasitəsilə (35 avro).',
        en: 'The visa or residence permit must be valid on entry and the stay must not go past its expiry. Register within 24 hours when staying in private housing (Beli Karton). The visa-free regime ended in 2026; a regular visa is issued through VFS Global (EUR 35).',
        ru: 'Виза или вид на жительство должны действовать при въезде, пребывание не дольше срока визы. При проживании в частном жилье — регистрация в течение 24 часов (Beli Karton). Безвизовый режим отменён в 2026 году; обычная виза — через VFS Global (35 евро).',
        tr: 'Vize veya oturma izni girişte geçerli olmalı, kalış vizenin bitişini aşmamalı. Özel konutta kalınırsa 24 saat içinde kayıt (Beli Karton) gerekir. Vizesiz rejim 2026’da kaldırıldı; normal vize VFS Global üzerinden (35 avro).',
      },
    },
  },
  {
    destination: 'MX', type: 'visa_required', maxStayDays: null,
    altEntry: {
      visas: ['US', 'CA', 'GB', 'JP', 'SCHENGEN'], maxStayDays: 180,
      conditions: {
        az: 'Viza çoxdəfəlik olmalı və girişdə qüvvədə olmalıdır.',
        en: 'The visa must be multiple-entry and valid on entry.',
        ru: 'Виза должна быть многократной и действовать при въезде.',
        tr: 'Vize çok girişli olmalı ve girişte geçerli olmalıdır.',
      },
    },
  },
  {
    destination: 'DO', type: 'visa_required', maxStayDays: null,
    altEntry: {
      visas: ['US', 'CA', 'GB', 'SCHENGEN'], maxStayDays: 30,
      conditions: {
        az: 'Viza girişdə qüvvədə olmalıdır. Turist kartı adətən aviabiletin qiymətinə daxildir.',
        en: 'The visa must be valid on entry. The tourist card is usually included in the air fare.',
        ru: 'Виза должна действовать при въезде. Туристическая карта обычно включена в стоимость билета.',
        tr: 'Vize girişte geçerli olmalı. Turist kartı genellikle bilet fiyatına dahildir.',
      },
    },
  },
  {
    destination: 'PA', type: 'visa_required', maxStayDays: null,
    altEntry: {
      visas: ['US', 'CA', 'GB', 'AU', 'JP', 'KR', 'SG', 'SCHENGEN'], maxStayDays: 30,
      conditions: {
        az: 'Viza çoxdəfəlik olmalı, verildiyi ölkəyə ən azı 1 dəfə istifadə edilməli və Panamaya girişdə ən azı 6 ay qüvvədə qalmalıdır.',
        en: 'The visa must be multiple-entry, used at least once to enter the issuing country, and valid for at least 6 more months when entering Panama.',
        ru: 'Виза должна быть многократной, хотя бы раз использованной для въезда в выдавшую страну и действовать ещё не менее 6 месяцев при въезде в Панаму.',
        tr: 'Vize çok girişli olmalı, veren ülkeye en az 1 kez kullanılmış olmalı ve Panama’ya girişte en az 6 ay daha geçerli olmalıdır.',
      },
    },
  },
  {
    destination: 'CR', type: 'visa_required', maxStayDays: null,
    altEntry: {
      visas: ['US', 'CA'], maxStayDays: 30,
      conditions: {
        az: 'Yalnız ABŞ və ya Kanada turist/biznes vizası: çoxdəfəlik və giriş günü qüvvədə. Şengen və Böyük Britaniya vizaları keçərli deyil.',
        en: 'Only a US or Canadian tourist/business visa: multiple-entry and valid on the day of entry. Schengen and UK visas are not accepted.',
        ru: 'Только туристическая/деловая виза США или Канады: многократная и действующая в день въезда. Шенгенские и британские визы не принимаются.',
        tr: 'Yalnızca ABD veya Kanada turist/iş vizesi: çok girişli ve giriş günü geçerli. Schengen ve Birleşik Krallık vizeleri geçerli değildir.',
      },
    },
  },
  {
    destination: 'MK', type: 'visa_required', maxStayDays: null,
    altEntry: {
      visas: ['US', 'CA', 'GB', 'SCHENGEN'], maxStayDays: 15,
      conditions: {
        az: 'Hər girişdə 15 günə qədər, 180 gündə cəmi 90 gün. Viza (Şengen üçün C kateqoriyası) çoxdəfəlik olmalı və planlaşdırılan qalmadan ən azı 5 gün artıq qüvvədə qalmalıdır.',
        en: 'Up to 15 days per entry, 90 days in any 180. The visa (category C for Schengen) must be multiple-entry and valid at least 5 days beyond the planned stay.',
        ru: 'До 15 дней за въезд, не более 90 дней за 180. Виза (категории C для Шенгена) должна быть многократной и действовать минимум на 5 дней дольше пребывания.',
        tr: 'Her girişte 15 güne kadar, 180 günde toplam 90 gün. Vize (Schengen için C kategorisi) çok girişli olmalı ve planlanan kalıştan en az 5 gün fazla geçerli olmalıdır.',
      },
    },
  },
];
