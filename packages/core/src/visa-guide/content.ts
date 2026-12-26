import { z } from 'zod';
import { CONTENT_LOCALES, pickLocalized, type LocalizedText } from '../checklist/checklist';
import { isValidSourceUrl } from '../visa/source';
import { isAllowedGuideSource, type GuideSourceHostEntry } from './sources';

/**
 * Visa application guide ("Viza müraciəti bələdçisi"): content records, publishing rules and
 * the merged page view. Client-safe (no Node imports).
 *
 * A publishable record is a guide (shared Schengen, one country, US, GB; with its steps,
 * mistakes and fees) or a form guide (with its fields). Admins edit the working copy; users and
 * the AI helper only ever see the `published` snapshot written when an admin publishes after
 * checking the official source. Changed sources only flag a record, they never publish it.
 */

export const VISA_KINDS = ['tourist'] as const;
export type VisaKind = (typeof VISA_KINDS)[number];
export const DEFAULT_VISA_KIND: VisaKind = 'tourist';

export const COUNTRY_GROUPS = ['SCHENGEN'] as const;
export type CountryGroupCode = (typeof COUNTRY_GROUPS)[number];

export const FORM_CODES = ['schengen_c', 'us_ds160', 'uk_visitor'] as const;
export type FormCode = (typeof FORM_CODES)[number];

/** Verifier of seeded skeletons; such a record can never be published as is. */
export const GUIDE_SEED_VERIFIER = 'seed-draft';
/** Marker in placeholder texts of seeded skeletons ("DRAFT — verify …"). */
export const GUIDE_DRAFT_MARKER = 'DRAFT — verify';
const DRAFT_RE = /\bDRAFT\b/;

export const MAX_GUIDE_STEPS = 30;
export const MAX_GUIDE_MISTAKES = 30;
export const MAX_GUIDE_FEES = 15;
export const MAX_FORM_FIELDS = 250;
export const MAX_GUIDE_DOCUMENTS = 40;

export type Localized = Record<(typeof CONTENT_LOCALES)[number], string>;

const text = (max: number) => z.string().trim().max(max, 'tooLong');

/** All four languages as strings (may be empty while drafting; `canPublish` requires them). */
export const localizedDraft = (max: number) =>
  z.preprocess(
    (v) => (v == null || typeof v !== 'object' ? {} : v),
    z.object({
      az: text(max).default(''),
      en: text(max).default(''),
      ru: text(max).default(''),
      tr: text(max).default(''),
    }),
  );

/** az, en, ru and tr all non-empty (publishing rule for every guide text). */
export const localizedAllRequired = (max: number) =>
  localizedDraft(max).refine((v) => CONTENT_LOCALES.every((l) => !!v[l]), 'allLanguages');

const optionalUrl = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .refine((v) => v === null || isValidSourceUrl(v), 'url');

const requiredUrl = z.string().trim().refine(isValidSourceUrl, 'sourceUrl');

/** Exact official page one item was taken from (optional; checked like the record source). */
const itemSource = optionalUrl.optional().transform((v) => v ?? null);

/** Who wrote an item's wording when not the agent draft, e.g. "owner:2026-12-26" (admin only). */
const itemVerifiedBy = z
  .string()
  .trim()
  .max(100, 'tooLong')
  .nullish()
  .transform((v) => v || null);

/** Guide document kinds: required by an official source, or practical advice (not a rule). */
export const GUIDE_DOCUMENT_KINDS = ['official', 'practical'] as const;
export type GuideDocumentKind = (typeof GUIDE_DOCUMENT_KINDS)[number];
export const documentKindOf = (v: unknown): GuideDocumentKind =>
  v === 'practical' ? 'practical' : 'official';

export const guideStepSchema = z.object({
  title: localizedDraft(200),
  text: localizedDraft(1500),
  officialUrl: optionalUrl.default(null),
  sourceUrl: itemSource,
  verifiedBy: itemVerifiedBy,
});

export const guideMistakeSchema = z.object({
  wrong: localizedDraft(400),
  right: localizedDraft(400),
  sourceUrl: itemSource,
});

export const guideDocumentSchema = z.object({
  label: localizedDraft(200),
  description: localizedDraft(600),
  required: z.boolean().default(true),
  sourceUrl: itemSource,
  kind: z.enum(GUIDE_DOCUMENT_KINDS).default('official'),
  verifiedBy: itemVerifiedBy,
});

export const guideFeeSchema = z.object({
  category: localizedDraft(200),
  /** Whole currency units with up to 2 decimals as typed by the admin, stored in cents. */
  amount: z
    .union([z.number(), z.string()])
    .nullable()
    .default(null)
    .transform((v, ctx) => {
      if (v === null || v === '') return null;
      const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
      if (!Number.isFinite(n) || n < 0 || n > 100_000) {
        ctx.addIssue({ code: 'custom', message: 'amount' });
        return z.NEVER;
      }
      return Math.round(n * 100);
    }),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null)
    .refine((v) => v === null || /^[A-Z]{3}$/.test(v), 'currency'),
  processingText: localizedDraft(400),
  sourceUrl: itemSource,
  /** Admin-only note (never in the published snapshot). */
  adminNote: z
    .string()
    .trim()
    .max(500, 'tooLong')
    .nullish()
    .transform((v) => v || null),
});

/** Admin save of a guide working copy (drafts may have empty languages). */
export const guideInputSchema = z.object({
  intro: localizedDraft(1500),
  officialApplyUrl: optionalUrl,
  feesSourceUrl: optionalUrl,
  sourceUrl: requiredUrl,
  formCode: z.enum(FORM_CODES).nullable().default(null),
  steps: z.array(guideStepSchema).max(MAX_GUIDE_STEPS, 'tooMany'),
  mistakes: z.array(guideMistakeSchema).max(MAX_GUIDE_MISTAKES, 'tooMany'),
  fees: z.array(guideFeeSchema).max(MAX_GUIDE_FEES, 'tooMany'),
  documents: z.array(guideDocumentSchema).max(MAX_GUIDE_DOCUMENTS, 'tooMany').default([]),
});
export type GuideInput = z.output<typeof guideInputSchema>;

export const formFieldSchema = z.object({
  section: localizedDraft(120),
  fieldRef: z.string().trim().min(1, 'fieldRef').max(20, 'tooLong'),
  officialLabel: z.string().trim().min(1, 'officialLabel').max(300, 'tooLong'),
  meaning: localizedDraft(800),
  whatToWrite: localizedDraft(800),
  sampleValue: z
    .string()
    .trim()
    .max(200, 'tooLong')
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .default(null),
  tip: localizedDraft(600),
  sourceUrl: itemSource,
  verifiedBy: itemVerifiedBy,
});

export const formGuideInputSchema = z.object({
  name: localizedDraft(160),
  intro: localizedDraft(1000),
  officialFormUrl: optionalUrl,
  sourceUrl: requiredUrl,
  fields: z.array(formFieldSchema).max(MAX_FORM_FIELDS, 'tooMany'),
});
export type FormGuideInput = z.output<typeof formGuideInputSchema>;

/** Rows arrive from the admin editors as one JSON string field. */
export function parseJsonField(raw: unknown): unknown {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// ---------- Sample values (fictional person only) ----------

export type SampleProblem = 'email' | 'passportNumber' | 'phone';

/**
 * Sample values belong to the fictional person "Aysel Nümunəova". Rejected: e-mails outside
 * example.com, values that look like a passport number (letters + 6–9 digits, or 7–9 digits),
 * and phone numbers other than the reserved fictional pattern +994 00 000 00 00.
 */
export function validateSampleValue(value: string | null | undefined): SampleProblem | null {
  if (!value) return null;
  const v = value.trim();
  for (const m of v.matchAll(/[^\s@]+@([^\s@]+)/g)) {
    const host = (m[1] ?? '').toLowerCase().replace(/[.,;)]+$/, '');
    if (host !== 'example.com' && !host.endsWith('.example.com')) return 'email';
  }
  const noSpaces = v.replace(/\s/g, '');
  if (/(^|[^A-Za-z0-9])[A-Za-z]{1,3}\d{6,9}(?![A-Za-z0-9])/.test(noSpaces)) return 'passportNumber';
  if (/^\d{7,9}$/.test(noSpaces)) return 'passportNumber';
  const phone = v.replace(/[\s\-()]/g, '');
  if (/^\+?\d{10,15}$/.test(phone) && !/^\+?99400\d+$/.test(phone)) return 'phone';
  return null;
}

// ---------- Publishing ----------

export type PublishProblem =
  | { code: 'missingLanguage'; field: string; locale: (typeof CONTENT_LOCALES)[number] }
  | { code: 'draftMarker'; field: string }
  | { code: 'seedVerifier' }
  | { code: 'sourceNotAllowed'; field: string }
  | { code: 'notConfirmed' }
  | { code: 'sample'; field: string; problem: SampleProblem }
  | { code: 'empty' };

interface LocalizedField {
  field: string;
  value: unknown;
  /** Optional texts may be empty in every language, but then in all four. */
  optional?: boolean;
}

export interface PublishCheckInput {
  kind: 'guide' | 'form';
  texts: LocalizedField[];
  /** URLs that must be allowed official sources (sourceUrl, feesSourceUrl). */
  sources: { field: string; url: string | null }[];
  samples: { field: string; value: string | null }[];
  /** Who is publishing (an admin's e-mail); the seed verifier is refused. */
  verifiedBy: string;
  /** "Rəsmi mənbə ilə yoxladım" ticked. */
  confirmed: boolean;
  /** At least one step / field. */
  hasContent: boolean;
  hosts: readonly GuideSourceHostEntry[];
}

const valueOf = (raw: unknown, l: string) => {
  if (!raw || typeof raw !== 'object') return '';
  const v = (raw as Record<string, unknown>)[l];
  return typeof v === 'string' ? v.trim() : '';
};

/** Languages that are empty in one localized value. */
export function missingLanguages(raw: unknown) {
  return CONTENT_LOCALES.filter((l) => !valueOf(raw, l));
}

/** Why a record cannot be published yet (empty list = may be published). */
export function canPublish(input: PublishCheckInput): PublishProblem[] {
  const problems: PublishProblem[] = [];
  if (!input.hasContent) problems.push({ code: 'empty' });
  for (const t of input.texts) {
    const missing = missingLanguages(t.value);
    if (!(t.optional && missing.length === CONTENT_LOCALES.length)) {
      for (const locale of missing)
        problems.push({ code: 'missingLanguage', field: t.field, locale });
    }
    if (CONTENT_LOCALES.some((l) => DRAFT_RE.test(valueOf(t.value, l)))) {
      problems.push({ code: 'draftMarker', field: t.field });
    }
  }
  for (const s of input.samples) {
    if (s.value && DRAFT_RE.test(s.value)) problems.push({ code: 'draftMarker', field: s.field });
    const problem = validateSampleValue(s.value);
    if (problem) problems.push({ code: 'sample', field: s.field, problem });
  }
  for (const s of input.sources) {
    if (s.url && !isAllowedGuideSource(s.url, input.hosts).ok) {
      problems.push({ code: 'sourceNotAllowed', field: s.field });
    }
  }
  if (!input.verifiedBy.trim() || input.verifiedBy.trim() === GUIDE_SEED_VERIFIER) {
    problems.push({ code: 'seedVerifier' });
  }
  if (!input.confirmed) problems.push({ code: 'notConfirmed' });
  return problems;
}

// ---------- Snapshots (what users see) ----------

export interface GuideSnapshot {
  version: 1;
  /** Dev-only illustrative sample (never rendered in production). */
  illustrative?: boolean;
  intro: LocalizedText | null;
  officialApplyUrl: string | null;
  feesSourceUrl: string | null;
  sourceUrl: string;
  formCode: string | null;
  steps: {
    title: LocalizedText;
    text: LocalizedText;
    officialUrl: string | null;
    sourceUrl?: string | null;
  }[];
  mistakes: { wrong: LocalizedText; right: LocalizedText; sourceUrl?: string | null }[];
  fees: {
    category: LocalizedText;
    amountCents: number | null;
    currency: string | null;
    processingText: LocalizedText;
    sourceUrl?: string | null;
  }[];
  /** Guide documents (older snapshots have none). */
  documents?: {
    label: LocalizedText;
    description: LocalizedText | null;
    required: boolean;
    sourceUrl: string | null;
    /** Older snapshots have none (= official). */
    kind?: GuideDocumentKind;
  }[];
}

export interface FormSnapshot {
  version: 1;
  illustrative?: boolean;
  code: string;
  name: LocalizedText;
  intro: LocalizedText | null;
  officialFormUrl: string | null;
  sourceUrl: string;
  fields: {
    section: LocalizedText | null;
    fieldRef: string;
    officialLabel: string;
    meaning: LocalizedText;
    whatToWrite: LocalizedText;
    sampleValue: string | null;
    tip: LocalizedText | null;
    sourceUrl?: string | null;
  }[];
}

const loc = (raw: unknown): LocalizedText => {
  const out: LocalizedText = {};
  for (const l of CONTENT_LOCALES) {
    const v = valueOf(raw, l);
    if (v) out[l] = v;
  }
  return out;
};
const locOrNull = (raw: unknown) => {
  const v = loc(raw);
  return Object.keys(v).length ? v : null;
};

export interface GuideRows {
  intro: unknown;
  officialApplyUrl: string | null;
  feesSourceUrl: string | null;
  sourceUrl: string;
  formCode: string | null;
  steps: { title: unknown; text: unknown; officialUrl: string | null; sourceUrl?: string | null }[];
  mistakes: { wrong: unknown; right: unknown; sourceUrl?: string | null }[];
  fees: {
    category: unknown;
    amountCents: number | null;
    currency: string | null;
    processingText: unknown;
    sourceUrl?: string | null;
    adminNote?: string | null;
  }[];
  documents?: {
    label: unknown;
    description: unknown;
    required: boolean;
    sourceUrl?: string | null;
    kind?: string | null;
  }[];
}

export function buildGuideSnapshot(g: GuideRows, illustrative = false): GuideSnapshot {
  return {
    version: 1,
    ...(illustrative ? { illustrative: true } : {}),
    intro: locOrNull(g.intro),
    officialApplyUrl: g.officialApplyUrl,
    feesSourceUrl: g.feesSourceUrl,
    sourceUrl: g.sourceUrl,
    formCode: g.formCode,
    steps: g.steps.map((s) => ({
      title: loc(s.title),
      text: loc(s.text),
      officialUrl: s.officialUrl,
      sourceUrl: s.sourceUrl ?? null,
    })),
    mistakes: g.mistakes.map((m) => ({
      wrong: loc(m.wrong),
      right: loc(m.right),
      sourceUrl: m.sourceUrl ?? null,
    })),
    fees: g.fees.map((f) => ({
      category: loc(f.category),
      amountCents: f.amountCents,
      currency: f.currency,
      processingText: loc(f.processingText),
      sourceUrl: f.sourceUrl ?? null,
    })),
    documents: (g.documents ?? []).map((d) => ({
      label: loc(d.label),
      description: locOrNull(d.description),
      required: d.required,
      sourceUrl: d.sourceUrl ?? null,
      kind: documentKindOf(d.kind),
    })),
  };
}

export interface FormRows {
  code: string;
  name: unknown;
  intro: unknown;
  officialFormUrl: string | null;
  sourceUrl: string;
  fields: {
    section: unknown;
    fieldRef: string;
    officialLabel: string;
    meaning: unknown;
    whatToWrite: unknown;
    sampleValue: string | null;
    tip: unknown;
    sourceUrl?: string | null;
  }[];
}

export function buildFormSnapshot(f: FormRows, illustrative = false): FormSnapshot {
  return {
    version: 1,
    ...(illustrative ? { illustrative: true } : {}),
    code: f.code,
    name: loc(f.name),
    intro: locOrNull(f.intro),
    officialFormUrl: f.officialFormUrl,
    sourceUrl: f.sourceUrl,
    fields: f.fields.map((x) => ({
      section: locOrNull(x.section),
      fieldRef: x.fieldRef,
      officialLabel: x.officialLabel,
      meaning: loc(x.meaning),
      whatToWrite: loc(x.whatToWrite),
      sampleValue: x.sampleValue,
      tip: locOrNull(x.tip),
      sourceUrl: x.sourceUrl ?? null,
    })),
  };
}

/** Publish checks for a guide working copy. */
export function guidePublishInput(
  g: GuideRows,
  extra: Pick<PublishCheckInput, 'verifiedBy' | 'confirmed' | 'hosts'>,
): PublishCheckInput {
  return {
    kind: 'guide',
    hasContent: g.steps.length + g.mistakes.length + g.fees.length + (g.documents?.length ?? 0) > 0,
    texts: [
      { field: 'intro', value: g.intro, optional: true },
      ...g.steps.flatMap((s, i) => [
        { field: `steps.${i}.title`, value: s.title },
        { field: `steps.${i}.text`, value: s.text },
      ]),
      ...g.mistakes.flatMap((m, i) => [
        { field: `mistakes.${i}.wrong`, value: m.wrong },
        { field: `mistakes.${i}.right`, value: m.right },
      ]),
      ...g.fees.flatMap((f, i) => [
        { field: `fees.${i}.category`, value: f.category },
        { field: `fees.${i}.processingText`, value: f.processingText },
      ]),
      ...(g.documents ?? []).flatMap((d, i) => [
        { field: `documents.${i}.label`, value: d.label },
        { field: `documents.${i}.description`, value: d.description, optional: true },
      ]),
    ],
    sources: [
      { field: 'sourceUrl', url: g.sourceUrl },
      { field: 'feesSourceUrl', url: g.feesSourceUrl },
      ...g.steps.map((s, i) => ({ field: `steps.${i}.sourceUrl`, url: s.sourceUrl ?? null })),
      ...g.mistakes.map((m, i) => ({ field: `mistakes.${i}.sourceUrl`, url: m.sourceUrl ?? null })),
      ...g.fees.map((f, i) => ({ field: `fees.${i}.sourceUrl`, url: f.sourceUrl ?? null })),
      ...(g.documents ?? []).map((d, i) => ({
        field: `documents.${i}.sourceUrl`,
        url: d.sourceUrl ?? null,
      })),
    ],
    samples: [],
    ...extra,
  };
}

/** Publish checks for a form guide working copy. */
export function formPublishInput(
  f: FormRows,
  extra: Pick<PublishCheckInput, 'verifiedBy' | 'confirmed' | 'hosts'>,
): PublishCheckInput {
  return {
    kind: 'form',
    hasContent: f.fields.length > 0,
    texts: [
      { field: 'name', value: f.name },
      { field: 'intro', value: f.intro, optional: true },
      ...f.fields.flatMap((x, i) => [
        { field: `fields.${i}.section`, value: x.section, optional: true },
        { field: `fields.${i}.meaning`, value: x.meaning },
        { field: `fields.${i}.whatToWrite`, value: x.whatToWrite },
        { field: `fields.${i}.tip`, value: x.tip, optional: true },
      ]),
    ],
    sources: [
      { field: 'sourceUrl', url: f.sourceUrl },
      ...f.fields.map((x, i) => ({ field: `fields.${i}.sourceUrl`, url: x.sourceUrl ?? null })),
    ],
    samples: f.fields.map((x, i) => ({ field: `fields.${i}.sampleValue`, value: x.sampleValue })),
    ...extra,
  };
}

/** Languages missing anywhere in a guide or form (for the admin tab markers). */
export function missingByLanguage(input: PublishCheckInput): Record<string, number> {
  const out: Record<string, number> = { az: 0, en: 0, ru: 0, tr: 0 };
  for (const t of input.texts) {
    const missing = missingLanguages(t.value);
    if (t.optional && missing.length === CONTENT_LOCALES.length) continue;
    for (const l of missing) out[l] = (out[l] ?? 0) + 1;
  }
  return out;
}

/** A stored snapshot, or null when the JSON is not one (never trust the DB blindly). */
export function asGuideSnapshot(raw: unknown): GuideSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<GuideSnapshot>;
  if (s.version !== 1 || typeof s.sourceUrl !== 'string') return null;
  if (!Array.isArray(s.steps) || !Array.isArray(s.mistakes) || !Array.isArray(s.fees)) return null;
  return s as GuideSnapshot;
}

export function asFormSnapshot(raw: unknown): FormSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<FormSnapshot>;
  if (s.version !== 1 || typeof s.sourceUrl !== 'string' || !Array.isArray(s.fields)) return null;
  return s as FormSnapshot;
}

/** Illustrative samples are a development aid only; production never shows them. */
export function isShowableSnapshot(
  s: { illustrative?: boolean } | null,
  production: boolean,
): boolean {
  return !!s && !(s.illustrative && production);
}

// ---------- Merged page view ----------

export interface MergedGuide {
  illustrative: boolean;
  intro: string | null;
  officialApplyUrl: string | null;
  formCode: string | null;
  steps: { title: string; text: string; officialUrl: string | null; scope: 'shared' | 'country' }[];
  mistakes: { wrong: string; right: string; scope: 'shared' | 'country' }[];
  /** Published guide documents (shared first, then the country's extras). */
  documents: {
    label: string;
    description: string | null;
    required: boolean;
    sourceUrl: string | null;
    scope: 'shared' | 'country';
    /** official = required by an official source; practical = advice, not a rule. */
    kind: GuideDocumentKind;
  }[];
  fees: {
    category: string;
    amountCents: number | null;
    currency: string | null;
    processing: string;
  }[];
  feesSourceUrl: string | null;
  /** Official sources the page is based on (shared first). */
  sources: string[];
}

const t = (raw: unknown, locale: string) => pickLocalized(raw, locale) ?? '';

/**
 * Shared (group) guide + country guide → page content in one language. Country steps and
 * mistakes come after the shared ones; country fees replace the shared fees when it has any.
 * Either side may be missing (US/GB have only their own guide).
 */
export function mergeGuide(
  shared: GuideSnapshot | null,
  country: GuideSnapshot | null,
  locale: string,
): MergedGuide | null {
  if (!shared && !country) return null;
  const parts = [
    ...(shared ? [{ s: shared, scope: 'shared' as const }] : []),
    ...(country ? [{ s: country, scope: 'country' as const }] : []),
  ];
  const feeSource = country && country.fees.length ? country : shared;
  const sources: string[] = [];
  for (const { s } of parts) {
    for (const u of [s.sourceUrl, s.feesSourceUrl]) if (u && !sources.includes(u)) sources.push(u);
  }
  return {
    illustrative: parts.some(({ s }) => !!s.illustrative),
    intro: pickLocalized(country?.intro, locale) ?? pickLocalized(shared?.intro, locale),
    officialApplyUrl: country?.officialApplyUrl ?? shared?.officialApplyUrl ?? null,
    formCode: country?.formCode ?? shared?.formCode ?? null,
    steps: parts.flatMap(({ s, scope }) =>
      s.steps.map((x) => ({
        title: t(x.title, locale),
        text: t(x.text, locale),
        officialUrl: x.officialUrl,
        scope,
      })),
    ),
    mistakes: parts.flatMap(({ s, scope }) =>
      s.mistakes.map((x) => ({ wrong: t(x.wrong, locale), right: t(x.right, locale), scope })),
    ),
    documents: parts.flatMap(({ s, scope }) =>
      (s.documents ?? []).map((d) => ({
        label: t(d.label, locale),
        description: pickLocalized(d.description, locale),
        required: d.required,
        sourceUrl: d.sourceUrl,
        scope,
        kind: documentKindOf(d.kind),
      })),
    ),
    fees: (feeSource?.fees ?? []).map((f) => ({
      category: t(f.category, locale),
      amountCents: f.amountCents,
      currency: f.currency,
      processing: t(f.processingText, locale),
    })),
    feesSourceUrl: feeSource?.feesSourceUrl ?? feeSource?.sourceUrl ?? null,
    sources,
  };
}

export interface FormFieldView {
  section: string | null;
  fieldRef: string;
  officialLabel: string;
  meaning: string;
  whatToWrite: string;
  sampleValue: string | null;
  tip: string | null;
}

export interface FormView {
  illustrative: boolean;
  code: string;
  name: string;
  intro: string | null;
  officialFormUrl: string | null;
  sourceUrl: string;
  fields: FormFieldView[];
  sections: { title: string; index: number; count: number }[];
}

/** Form snapshot in one language, with the section index (fields keep their order). */
export function formView(s: FormSnapshot, locale: string): FormView {
  const fields = s.fields.map((f) => ({
    section: pickLocalized(f.section, locale),
    fieldRef: f.fieldRef,
    officialLabel: f.officialLabel,
    meaning: t(f.meaning, locale),
    whatToWrite: t(f.whatToWrite, locale),
    sampleValue: f.sampleValue,
    tip: pickLocalized(f.tip, locale),
  }));
  const sections: FormView['sections'] = [];
  let current: string | null = null;
  fields.forEach((f, i) => {
    if (f.section && f.section !== current) {
      current = f.section;
      sections.push({ title: f.section, index: i, count: 0 });
    }
    const last = sections.at(-1);
    if (last) last.count++;
  });
  return {
    illustrative: !!s.illustrative,
    code: s.code,
    name: t(s.name, locale),
    intro: pickLocalized(s.intro, locale),
    officialFormUrl: s.officialFormUrl,
    sourceUrl: s.sourceUrl,
    fields,
    sections,
  };
}

/** Case- and accent-insensitive field search over label, ref, meaning and what to write. */
export function filterFormFields<T extends FormFieldView>(
  fields: readonly T[],
  query: string,
): T[] {
  const norm = (s: string) =>
    s
      .toLocaleLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/ı/g, 'i')
      .replace(/ə/g, 'e');
  const q = norm(query.trim());
  if (!q) return [...fields];
  return fields.filter((f) =>
    norm(
      `${f.fieldRef} ${f.officialLabel} ${f.meaning} ${f.whatToWrite} ${f.section ?? ''}`,
    ).includes(q),
  );
}

// ---------- Review queue ----------

export const REVIEW_ORDER: Record<string, number> = {
  source_changed: 0,
  source_unreachable: 1,
  stale: 2,
};

/** Effective review reason: a stored one (source watcher) or "stale" after 30 days. */
export function effectiveReviewReason(
  r: { reviewReason: string | null; lastVerifiedAt: Date; published: unknown },
  stale: (d: Date) => boolean,
): 'source_changed' | 'source_unreachable' | 'stale' | null {
  if (r.reviewReason === 'source_changed' || r.reviewReason === 'source_unreachable') {
    return r.reviewReason;
  }
  if (r.reviewReason === 'stale') return 'stale';
  return r.published && stale(r.lastVerifiedAt) ? 'stale' : null;
}
