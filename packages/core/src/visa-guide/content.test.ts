import { describe, expect, it } from 'vitest';
import {
  buildGuideSnapshot,
  canPublish,
  filterFormFields,
  documentKindOf,
  formPublishInput,
  formView,
  guideInputSchema,
  guidePublishInput,
  localizedAllRequired,
  mergeGuide,
  missingByLanguage,
  validateSampleValue,
  type FormRows,
  type GuideRows,
} from './content';

const all = (s: string) => ({ az: `${s} az`, en: `${s} en`, ru: `${s} ru`, tr: `${s} tr` });

const guide = (over: Partial<GuideRows> = {}): GuideRows => ({
  intro: all('intro'),
  officialApplyUrl: null,
  feesSourceUrl: null,
  sourceUrl: 'https://www.gov.uk/standard-visitor',
  formCode: 'uk_visitor',
  steps: [{ title: all('t'), text: all('x'), officialUrl: null }],
  mistakes: [{ wrong: all('w'), right: all('r') }],
  fees: [{ category: all('c'), amountCents: 12700, currency: 'GBP', processingText: all('p') }],
  ...over,
});
const extra = { verifiedBy: 'admin@example.test', confirmed: true, hosts: [] };

describe('localizedAllRequired', () => {
  it('requires az, en, ru and tr', () => {
    expect(localizedAllRequired(100).safeParse(all('a')).success).toBe(true);
    expect(localizedAllRequired(100).safeParse({ ...all('a'), tr: ' ' }).success).toBe(false);
  });
});

describe('canPublish', () => {
  it('passes a complete, verified guide', () => {
    expect(canPublish(guidePublishInput(guide(), extra))).toEqual([]);
  });

  it('lists every missing language per field', () => {
    const g = guide({ steps: [{ title: { az: 'Başlıq' }, text: all('x'), officialUrl: null }] });
    const problems = canPublish(guidePublishInput(g, extra));
    expect(problems).toEqual([
      { code: 'missingLanguage', field: 'steps.0.title', locale: 'en' },
      { code: 'missingLanguage', field: 'steps.0.title', locale: 'ru' },
      { code: 'missingLanguage', field: 'steps.0.title', locale: 'tr' },
    ]);
    expect(missingByLanguage(guidePublishInput(g, extra))).toEqual({ az: 0, en: 1, ru: 1, tr: 1 });
  });

  it('allows an optional text empty in all languages, not in some', () => {
    expect(canPublish(guidePublishInput(guide({ intro: {} }), extra))).toEqual([]);
    expect(canPublish(guidePublishInput(guide({ intro: { az: 'x' } }), extra))).toHaveLength(3);
  });

  it('refuses DRAFT markers, the seed verifier, disallowed sources and an unticked box', () => {
    const g = guide({
      intro: { ...all('i'), en: 'DRAFT — verify: intro' },
      sourceUrl: 'https://visa.vfsglobal.com/aze/en/gbr',
    });
    const codes = canPublish(
      guidePublishInput(g, { verifiedBy: 'seed-draft', confirmed: false, hosts: [] }),
    ).map((p) => p.code);
    expect(codes).toEqual(['draftMarker', 'sourceNotAllowed', 'seedVerifier', 'notConfirmed']);
  });

  it('refuses an empty record', () => {
    const g = guide({ steps: [], mistakes: [], fees: [] });
    expect(canPublish(guidePublishInput(g, extra))).toEqual([{ code: 'empty' }]);
  });

  it('checks form sample values', () => {
    const form: FormRows = {
      code: 'schengen_c',
      name: all('n'),
      intro: null,
      officialFormUrl: null,
      sourceUrl:
        'https://home-affairs.ec.europa.eu/policies/schengen-borders-and-visa/visa-policy_en',
      fields: [
        {
          section: null,
          fieldRef: '1',
          officialLabel: 'Surname',
          meaning: all('m'),
          whatToWrite: all('w'),
          sampleValue: 'aysel@gmail.com',
          tip: null,
        },
      ],
    };
    expect(canPublish(formPublishInput(form, extra))).toEqual([
      { code: 'sample', field: 'fields.0.sampleValue', problem: 'email' },
    ]);
  });
});

describe('validateSampleValue', () => {
  it('accepts fictional values', () => {
    for (const v of [
      'NÜMUNƏOVA',
      'AYSEL',
      'aysel@example.com',
      '01-01-1990',
      '+994 00 000 00 00',
      null,
    ]) {
      expect(validateSampleValue(v)).toBeNull();
    }
  });
  it('rejects real-looking e-mails, passport numbers and phones', () => {
    expect(validateSampleValue('aysel@gmail.com')).toBe('email');
    expect(validateSampleValue('C12345678')).toBe('passportNumber');
    expect(validateSampleValue('AA 1234567')).toBe('passportNumber');
    expect(validateSampleValue('12345678')).toBe('passportNumber');
    expect(validateSampleValue('+994 50 123 45 67')).toBe('phone');
  });
});

describe('guideInputSchema', () => {
  it('turns fee amounts into cents and keeps empty languages for drafts', () => {
    const r = guideInputSchema.parse({
      intro: { az: 'x' },
      officialApplyUrl: '',
      feesSourceUrl: '',
      sourceUrl: 'https://www.gov.uk/standard-visitor',
      formCode: 'uk_visitor',
      steps: [],
      mistakes: [],
      fees: [{ category: { az: 'Böyük' }, amount: '127,50', currency: 'gbp', processingText: {} }],
    });
    expect(r.fees[0]).toMatchObject({ amount: 12750, currency: 'GBP' });
    expect(r.intro).toEqual({ az: 'x', en: '', ru: '', tr: '' });
    expect(r.officialApplyUrl).toBeNull();
  });
});

describe('mergeGuide', () => {
  const shared = buildGuideSnapshot(guide({ formCode: 'schengen_c' }));
  const fr = buildGuideSnapshot(
    guide({
      formCode: null,
      officialApplyUrl: 'https://fr.example.gov/visa',
      sourceUrl: 'https://fr.example.gov/visa-info',
      steps: [{ title: all('fr'), text: all('fr text'), officialUrl: null }],
      mistakes: [],
      fees: [
        { category: all('fr fee'), amountCents: 9000, currency: 'EUR', processingText: all('15') },
      ],
    }),
  );

  it('puts country items after shared ones and lets country fees replace shared fees', () => {
    const m = mergeGuide(shared, fr, 'ru');
    expect(m?.steps.map((s) => [s.title, s.scope])).toEqual([
      ['t ru', 'shared'],
      ['fr ru', 'country'],
    ]);
    expect(m?.mistakes).toHaveLength(1);
    expect(m?.fees).toEqual([
      { category: 'fr fee ru', amountCents: 9000, currency: 'EUR', processing: '15 ru' },
    ]);
    expect(m?.formCode).toBe('schengen_c');
    expect(m?.officialApplyUrl).toBe('https://fr.example.gov/visa');
    expect(m?.sources).toEqual([
      'https://www.gov.uk/standard-visitor',
      'https://fr.example.gov/visa-info',
    ]);
  });

  it('uses shared fees when the country has none', () => {
    const m = mergeGuide(shared, { ...fr, fees: [] }, 'en');
    expect(m?.fees[0]?.currency).toBe('GBP');
  });
});

describe('formView + filterFormFields', () => {
  const view = formView(
    {
      version: 1,
      code: 'schengen_c',
      name: all('Form'),
      intro: null,
      officialFormUrl: null,
      sourceUrl: 'https://www.gov.uk/x',
      fields: [
        {
          section: all('Şəxsi'),
          fieldRef: '1',
          officialLabel: 'Surname',
          meaning: { az: 'Soyad' },
          whatToWrite: all('w'),
          sampleValue: 'NÜMUNƏOVA',
          tip: null,
        },
        {
          section: all('Şəxsi'),
          fieldRef: '2',
          officialLabel: 'First name',
          meaning: { az: 'Ad' },
          whatToWrite: all('w'),
          sampleValue: null,
          tip: null,
        },
        {
          section: all('Pasport'),
          fieldRef: '13',
          officialLabel: 'Travel document',
          meaning: { az: 'Pasport' },
          whatToWrite: all('w'),
          sampleValue: null,
          tip: null,
        },
      ],
    },
    'az',
  );
  it('builds the section index', () => {
    expect(view.sections).toEqual([
      { title: 'Şəxsi az', index: 0, count: 2 },
      { title: 'Pasport az', index: 2, count: 1 },
    ]);
  });
  it('searches without case or accents', () => {
    expect(filterFormFields(view.fields, 'SOYAD').map((f) => f.fieldRef)).toEqual(['1']);
    expect(filterFormFields(view.fields, 'pasport').map((f) => f.fieldRef)).toEqual(['13']);
    expect(filterFormFields(view.fields, '')).toHaveLength(3);
    expect(filterFormFields(view.fields, 'zzz')).toEqual([]);
  });
});

describe('item sources and guide documents', () => {
  const doc = { label: all('Passport'), description: null, required: true };

  it('refuses an item taken from a page that is not an allowed official source', () => {
    const g = guide({
      steps: [
        { title: all('t'), text: all('x'), officialUrl: null, sourceUrl: 'https://example.org/x' },
      ],
      documents: [{ ...doc, sourceUrl: 'https://www.vfsglobal.com/x' }],
    });
    const fields = canPublish(guidePublishInput(g, extra))
      .filter((p) => p.code === 'sourceNotAllowed')
      .map((p) => ('field' in p ? p.field : ''));
    expect(fields).toEqual(['steps.0.sourceUrl', 'documents.0.sourceUrl']);
  });

  it('needs all four languages in a document label and keeps documents in the snapshot', () => {
    const g = guide({ documents: [{ ...doc, label: { az: 'Pasport' }, sourceUrl: null }] });
    expect(
      canPublish(guidePublishInput(g, extra)).filter((p) => p.code === 'missingLanguage'),
    ).toHaveLength(3);
    const ok = guide({
      documents: [{ ...doc, sourceUrl: 'https://www.gov.uk/standard-visitor' }],
    });
    expect(canPublish(guidePublishInput(ok, extra))).toEqual([]);
    expect(buildGuideSnapshot(ok).documents).toEqual([
      {
        label: all('Passport'),
        description: null,
        required: true,
        sourceUrl: 'https://www.gov.uk/standard-visitor',
        kind: 'official',
      },
    ]);
  });

  it('accepts item sources and documents from the admin editor', () => {
    const parsed = guideInputSchema.parse({
      intro: {},
      officialApplyUrl: '',
      feesSourceUrl: '',
      sourceUrl: 'https://www.gov.uk/standard-visitor',
      steps: [{ title: all('t'), text: all('x'), sourceUrl: '' }],
      mistakes: [],
      fees: [],
      documents: [{ label: all('d'), sourceUrl: 'https://www.gov.uk/standard-visitor' }],
    });
    expect(parsed.steps[0]?.sourceUrl).toBeNull();
    expect(parsed.documents[0]).toMatchObject({ required: true, sourceUrl: expect.any(String) });
  });
});

describe('published guide documents and admin notes', () => {
  const doc = (label: string, sourceUrl: string | null) => ({
    label: all(label),
    description: null,
    required: true,
    sourceUrl,
  });

  it('merges shared documents before the country extras, with their sources', () => {
    const shared = buildGuideSnapshot(
      guide({ documents: [doc('Passport', 'https://home-affairs.ec.europa.eu/x')] }),
    );
    const country = buildGuideSnapshot(guide({ documents: [doc('Extra', null)] }));
    const m = mergeGuide(shared, country, 'en');
    expect(m?.documents).toEqual([
      {
        label: 'Passport en',
        description: null,
        required: true,
        sourceUrl: 'https://home-affairs.ec.europa.eu/x',
        scope: 'shared',
        kind: 'official',
      },
      {
        label: 'Extra en',
        description: null,
        required: true,
        sourceUrl: null,
        scope: 'country',
        kind: 'official',
      },
    ]);
    // Older snapshots without documents merge to an empty list.
    const old = { ...shared, documents: undefined };
    expect(mergeGuide(old, null, 'en')?.documents).toEqual([]);
  });

  it('keeps practical tips labelled and never publishes who wrote an item', () => {
    const parsed = guideInputSchema.parse({
      intro: {},
      officialApplyUrl: '',
      feesSourceUrl: '',
      sourceUrl: 'https://www.gov.uk/standard-visitor',
      steps: [{ title: all('t'), text: all('x'), sourceUrl: '', verifiedBy: 'owner:2026-12-26' }],
      mistakes: [],
      fees: [],
      documents: [
        { label: all('Tip'), sourceUrl: '', kind: 'practical', verifiedBy: 'owner:2026-12-26' },
        { label: all('Passport'), sourceUrl: 'https://www.gov.uk/standard-visitor' },
      ],
    });
    expect(parsed.documents.map((d) => d.kind)).toEqual(['practical', 'official']);
    expect(parsed.steps[0]?.verifiedBy).toBe('owner:2026-12-26');
    const snap = buildGuideSnapshot(guide({ documents: parsed.documents }));
    expect(snap.documents?.map((d) => d.kind)).toEqual(['practical', 'official']);
    expect(JSON.stringify(snap)).not.toContain('owner:2026-12-26');
    expect(documentKindOf('anything else')).toBe('official');
  });

  it('never puts an admin note into the published snapshot', () => {
    const g = guide({
      fees: [
        {
          category: all('c'),
          amountCents: 9000,
          currency: 'EUR',
          processingText: all('p'),
          adminNote: 'verify €80 vs €90',
        },
      ],
    });
    expect(JSON.stringify(buildGuideSnapshot(g))).not.toContain('verify');
  });
});
