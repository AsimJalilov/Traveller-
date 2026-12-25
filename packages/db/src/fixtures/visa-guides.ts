import {
  GUIDE_DRAFT_MARKER,
  GUIDE_SEED_VERIFIER,
  type FormSnapshot,
  type GuideSnapshot,
} from '@travelapp/core';
import { SCHENGEN_STATES } from './insurance-requirements';

/**
 * Visa application guide: DRAFT skeletons only (structure and placeholders, no guidance).
 * Real texts are written from the official pages and verified by an admin in all four languages
 * before publishing; until then users see the checklist and official links only.
 */

export const GUIDE_SEED_VERIFIED_AT = new Date('2026-12-25T00:00:00Z');

export const SCHENGEN_GROUP = {
  code: 'SCHENGEN',
  name: { az: 'Şengen zonası', en: 'Schengen area', ru: 'Шенгенская зона', tr: 'Schengen bölgesi' },
  sourceUrl:
    'https://home-affairs.ec.europa.eu/policies/schengen-borders-and-visa/schengen-area_en',
  lastVerifiedAt: GUIDE_SEED_VERIFIED_AT,
  verifiedBy: GUIDE_SEED_VERIFIER,
  members: SCHENGEN_STATES,
};

const EU_VISA_POLICY =
  'https://home-affairs.ec.europa.eu/policies/schengen-borders-and-visa/visa-policy_en';

const draft = (what: string) => ({
  az: `${GUIDE_DRAFT_MARKER}: ${what} (az)`,
  en: `${GUIDE_DRAFT_MARKER}: ${what} (en)`,
  ru: `${GUIDE_DRAFT_MARKER}: ${what} (ru)`,
  tr: `${GUIDE_DRAFT_MARKER}: ${what} (tr)`,
});

export interface FormSkeleton {
  code: 'schengen_c' | 'us_ds160' | 'uk_visitor';
  name: Record<'az' | 'en' | 'ru' | 'tr', string>;
  sourceUrl: string;
}

export const formSkeletons: FormSkeleton[] = [
  {
    code: 'schengen_c',
    name: {
      az: 'Şengen vizası üçün vahid ərizə forması',
      en: 'Harmonised Schengen visa application form',
      ru: 'Единая анкета на шенгенскую визу',
      tr: 'Schengen vizesi ortak başvuru formu',
    },
    sourceUrl: EU_VISA_POLICY,
  },
  {
    code: 'us_ds160',
    name: {
      az: 'DS-160 onlayn qeyri-immiqrant viza ərizəsi',
      en: 'DS-160 Online Nonimmigrant Visa Application',
      ru: 'Онлайн-анкета DS-160 на неиммиграционную визу',
      tr: 'DS-160 çevrim içi göçmen olmayan vize başvurusu',
    },
    sourceUrl: 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html',
  },
  {
    code: 'uk_visitor',
    name: {
      az: 'Böyük Britaniya standart qonaq vizası onlayn forması',
      en: 'UK Standard Visitor visa online form',
      ru: 'Онлайн-форма стандартной гостевой визы Великобритании',
      tr: 'Birleşik Krallık standart ziyaretçi vizesi çevrim içi formu',
    },
    sourceUrl: 'https://www.gov.uk/standard-visitor',
  },
];

/** Placeholder rows of a skeleton (all marked DRAFT; canPublish refuses them). */
export const skeletonGuideRows = {
  intro: draft('intro from the official page'),
  steps: [{ title: draft('step title'), text: draft('step text'), officialUrl: null }],
  mistakes: [{ wrong: draft('common mistake'), right: draft('correct way') }],
  fees: [
    {
      category: draft('applicant category'),
      amountCents: null,
      currency: null,
      processingText: draft('processing time'),
    },
  ],
};

export const skeletonFormField = {
  section: draft('section'),
  fieldRef: '?',
  officialLabel: `${GUIDE_DRAFT_MARKER}: label as printed on the official form`,
  meaning: draft('meaning'),
  whatToWrite: draft('what to write'),
  sampleValue: null,
  tip: draft('tip'),
};

export interface GuideSkeleton {
  target: { groupCode: string } | { destinationCode: string };
  formCode: FormSkeleton['code'] | null;
  sourceUrl: string;
}

export const guideSkeletons: GuideSkeleton[] = [
  { target: { groupCode: 'SCHENGEN' }, formCode: 'schengen_c', sourceUrl: EU_VISA_POLICY },
  // Country records hold the differences; the admin sets the national ministry page as source.
  ...SCHENGEN_STATES.map((code) => ({
    target: { destinationCode: code },
    formCode: null,
    sourceUrl: EU_VISA_POLICY,
  })),
  {
    target: { destinationCode: 'US' },
    formCode: 'us_ds160',
    sourceUrl: 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html',
  },
  {
    target: { destinationCode: 'GB' },
    formCode: 'uk_visitor',
    sourceUrl: 'https://www.gov.uk/standard-visitor',
  },
];

// ---------- Development only: one fictional, illustrative sample ----------

/**
 * ILLUSTRATIVE SAMPLE, NOT VERIFIED — fictional content to test the guide and form pages in
 * development. Written only when GUIDE_DEV_SAMPLE=1 outside production, and the pages never
 * render illustrative snapshots in production.
 */
const sample = (az: string, en: string, ru: string, tr: string) => ({
  az: `[NÜMUNƏ — yoxlanmamış] ${az}`,
  en: `[SAMPLE — not verified] ${en}`,
  ru: `[ОБРАЗЕЦ — не проверено] ${ru}`,
  tr: `[ÖRNEK — doğrulanmadı] ${tr}`,
});

const sampleStep = (n: number) => ({
  title: sample(`Nümunə addım ${n}`, `Sample step ${n}`, `Пример шага ${n}`, `Örnek adım ${n}`),
  text: sample(
    'Yalnız dizayn yoxlaması üçün uydurma mətn.',
    'Made-up text for layout testing only.',
    'Вымышленный текст только для проверки вёрстки.',
    'Yalnızca tasarım testi için uydurma metin.',
  ),
  officialUrl: null,
});

export const devSampleShared: GuideSnapshot = {
  version: 1,
  illustrative: true,
  intro: sample(
    'Bu bölmə uydurma nümunədir, real bələdçi deyil.',
    'This section is a made-up sample, not real guidance.',
    'Этот раздел — вымышленный пример, а не настоящий гид.',
    'Bu bölüm uydurma bir örnektir, gerçek rehber değildir.',
  ),
  officialApplyUrl: null,
  feesSourceUrl: null,
  sourceUrl: EU_VISA_POLICY,
  formCode: 'schengen_c',
  steps: [sampleStep(1), sampleStep(2), sampleStep(3)],
  mistakes: [
    {
      wrong: sample('Nümunə səhv', 'Sample mistake', 'Пример ошибки', 'Örnek hata'),
      right: sample(
        'Nümunə düzgün yol',
        'Sample right way',
        'Пример как правильно',
        'Örnek doğru yol',
      ),
    },
  ],
  fees: [
    {
      category: sample(
        'Nümunə kateqoriya',
        'Sample category',
        'Пример категории',
        'Örnek kategori',
      ),
      amountCents: 1000,
      currency: 'EUR',
      processingText: sample('Nümunə müddət', 'Sample time', 'Пример срока', 'Örnek süre'),
    },
  ],
};

export const devSampleCountry: GuideSnapshot = {
  ...devSampleShared,
  formCode: null,
  steps: [sampleStep(4)],
  mistakes: [],
  fees: [],
};

const field = (
  ref: string,
  section: ReturnType<typeof sample>,
  label: string,
  sampleValue: string | null,
) => ({
  section,
  fieldRef: ref,
  officialLabel: label,
  meaning: sample(
    'Sahənin uydurma izahı.',
    'Made-up meaning.',
    'Вымышленное пояснение.',
    'Uydurma açıklama.',
  ),
  whatToWrite: sample(
    'Pasportdakı kimi (nümunə mətn).',
    'As in the passport (sample text).',
    'Как в паспорте (пример текста).',
    'Pasaporttaki gibi (örnek metin).',
  ),
  sampleValue,
  tip: sample('Nümunə ipucu.', 'Sample tip.', 'Пример совета.', 'Örnek ipucu.'),
});

const sec1 = sample('Şəxsi məlumat', 'Personal details', 'Личные данные', 'Kişisel bilgiler');
const sec2 = sample('Pasport', 'Passport', 'Паспорт', 'Pasaport');
const sec3 = sample('Əlaqə', 'Contact', 'Контакты', 'İletişim');

export const devSampleForm: FormSnapshot = {
  version: 1,
  illustrative: true,
  code: 'schengen_c',
  name: sample('Nümunə forma', 'Sample form', 'Пример анкеты', 'Örnek form'),
  intro: null,
  officialFormUrl: null,
  sourceUrl: EU_VISA_POLICY,
  fields: [
    field('1', sec1, 'Surname (Family name)', 'NÜMUNƏOVA'),
    field('2', sec1, 'Sample label B', null),
    field('3', sec1, 'Sample label C', 'AYSEL'),
    field('4', sec1, 'Sample label D', '01-01-1990'),
    field('5', sec2, 'Sample label E', 'NÜMUNƏ'),
    field('6', sec2, 'Sample label F', null),
    field('7', sec3, 'Sample label G', 'aysel.numuneova@example.com'),
    field('8', sec3, 'Sample label H', '+994 00 000 00 00'),
  ],
};

export const DEV_SAMPLE_DESTINATION = 'FR';
