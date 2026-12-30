'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, Trash2 } from 'lucide-react';
import {
  canPublish,
  formPublishInput,
  guidePublishInput,
  missingByLanguage,
  type GuideSourceHostEntry,
  type PublishCheckInput,
  type PublishProblem,
} from '@travelapp/core';
import { LOCALES, LOCALE_LABELS, format, type Locale, type Messages } from '@travelapp/i18n';
import {
  saveFormGuideAction,
  saveVisaGuideAction,
  type GuideEditorState,
} from '@/app/[locale]/admin/visa-guide-actions';
import { Field, inputCls } from './ui';

type L10n = Record<Locale, string>;
type T = Messages['admin'];
const blank = (): L10n => ({ az: '', en: '', ru: '', tr: '' });

let uid = 0;
const key = () => `r${++uid}`;

export interface GuideDraftValues {
  intro: L10n;
  officialApplyUrl: string;
  feesSourceUrl: string;
  sourceUrl: string;
  formCode: string;
  steps: { title: L10n; text: L10n; officialUrl: string; sourceUrl: string; verifiedBy: string }[];
  mistakes: { wrong: L10n; right: L10n; sourceUrl: string }[];
  fees: {
    category: L10n;
    amount: string;
    currency: string;
    processingText: L10n;
    sourceUrl: string;
    adminNote: string;
  }[];
  documents: {
    label: L10n;
    description: L10n;
    required: boolean;
    sourceUrl: string;
    kind: 'official' | 'practical';
    verifiedBy: string;
  }[];
}

export interface FormDraftValues {
  name: L10n;
  intro: L10n;
  officialFormUrl: string;
  sourceUrl: string;
  fields: {
    section: L10n;
    fieldRef: string;
    officialLabel: string;
    meaning: L10n;
    whatToWrite: L10n;
    sampleValue: string;
    tip: L10n;
    sourceUrl: string;
    verifiedBy: string;
  }[];
}

export interface SourceChangeInfo {
  reason: 'source_changed' | 'source_unreachable';
  since: string | null;
  url: string;
  excerpt: string | null;
  previousExcerpt: string | null;
}

// ---------- Shared pieces ----------

function LangTabs({
  t,
  lang,
  setLang,
  missing,
}: {
  t: T['visaGuide'];
  lang: Locale;
  setLang: (l: Locale) => void;
  missing: Record<string, number>;
}) {
  return (
    <div>
      <div
        role="tablist"
        aria-label={t.editor.languagesHint}
        className="flex flex-wrap gap-1.5"
        onKeyDown={(e) => {
          // Roving tabindex: arrows move between languages, Home / End jump to the ends.
          const i = LOCALES.indexOf(lang);
          const to =
            e.key === 'ArrowRight'
              ? (i + 1) % LOCALES.length
              : e.key === 'ArrowLeft'
                ? (i - 1 + LOCALES.length) % LOCALES.length
                : e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? LOCALES.length - 1
                    : null;
          const next = to === null ? undefined : LOCALES[to];
          if (!next) return;
          e.preventDefault();
          setLang(next);
          e.currentTarget.querySelector<HTMLButtonElement>(`[data-lang="${next}"]`)?.focus();
        }}
      >
        {LOCALES.map((l) => {
          const n = missing[l] ?? 0;
          return (
            <button
              key={l}
              type="button"
              role="tab"
              data-lang={l}
              aria-selected={lang === l}
              tabIndex={lang === l ? 0 : -1}
              onClick={() => setLang(l)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${
                lang === l ? 'bg-ink-900 text-on-fill' : 'bg-ink-50 text-ink-700 hover:bg-ink-100'
              }`}
            >
              {LOCALE_LABELS[l]}
              {n > 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium">
                  <span aria-hidden className="size-2 rounded-full bg-rose-500" />
                  {format(t.editor.missing, { count: n })}
                </span>
              ) : (
                <span className="text-xs font-medium opacity-80">{`✓ ${t.editor.complete}`}</span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-ink-500">{t.editor.languagesHint}</p>
    </div>
  );
}

function LocalizedInput({
  label,
  value,
  lang,
  onChange,
  rows,
  max,
  optional,
}: {
  label: string;
  value: L10n;
  lang: Locale;
  onChange: (v: L10n) => void;
  rows?: number;
  max: number;
  optional?: boolean;
}) {
  const empty = !value[lang].trim();
  const props = {
    lang,
    maxLength: max,
    value: value[lang],
    'aria-invalid': empty && !optional,
    placeholder: lang === 'az' ? undefined : value.az,
    className: inputCls,
  };
  return (
    <Field label={`${label} · ${LOCALE_LABELS[lang]}`}>
      {rows ? (
        <textarea
          {...props}
          rows={rows}
          onChange={(e) => onChange({ ...value, [lang]: e.target.value })}
        />
      ) : (
        <input {...props} onChange={(e) => onChange({ ...value, [lang]: e.target.value })} />
      )}
    </Field>
  );
}

function RowTools({
  t,
  index,
  count,
  onMove,
  onRemove,
}: {
  t: T['visaGuide'];
  index: number;
  count: number;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
}) {
  const btn = 'grid size-11 place-items-center rounded-lg transition disabled:opacity-30';
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-semibold text-ink-500">
        {format(t.editor.item, { n: index + 1 })}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={t.editor.moveUp}
          title={t.editor.moveUp}
          disabled={index === 0}
          onClick={() => onMove(-1)}
          className={`${btn} text-ink-500 hover:bg-surface`}
        >
          <ArrowUp className="size-4" />
        </button>
        <button
          type="button"
          aria-label={t.editor.moveDown}
          title={t.editor.moveDown}
          disabled={index === count - 1}
          onClick={() => onMove(1)}
          className={`${btn} text-ink-500 hover:bg-surface`}
        >
          <ArrowDown className="size-4" />
        </button>
        <button
          type="button"
          aria-label={t.editor.remove}
          title={t.editor.remove}
          onClick={onRemove}
          className={`${btn} text-rose-600 hover:bg-rose-50`}
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  );
}

function useRows<R>(initial: R[]) {
  const [rows, setRows] = useState(() => initial.map((r) => ({ ...r, key: key() })));
  return {
    rows,
    update: (k: string, fn: (r: R) => R) =>
      setRows((list) => list.map((r) => (r.key === k ? { ...fn(r), key: k } : r))),
    move: (i: number, d: -1 | 1) =>
      setRows((list) => {
        const j = i + d;
        if (j < 0 || j >= list.length) return list;
        const next = [...list];
        const a = next[i];
        const b = next[j];
        if (!a || !b) return list;
        next[i] = b;
        next[j] = a;
        return next;
      }),
    remove: (k: string) => setRows((list) => list.filter((r) => r.key !== k)),
    add: (r: R) => setRows((list) => [...list, { ...r, key: key() }]),
  };
}

function strip<R extends { key: string }>(rows: R[]): Omit<R, 'key'>[] {
  return rows.map((r) => {
    const copy: Partial<R> = { ...r };
    delete copy.key;
    return copy as Omit<R, 'key'>;
  });
}

function problemText(t: T['visaGuide'], p: PublishProblem, fieldName: (f: string) => string) {
  const pr = t.problems;
  switch (p.code) {
    case 'missingLanguage':
      return format(pr.missingLanguage, { field: fieldName(p.field), lang: t.langNames[p.locale] });
    case 'draftMarker':
      return format(pr.draftMarker, { field: fieldName(p.field) });
    case 'sourceNotAllowed':
      return format(pr.sourceNotAllowed, { field: fieldName(p.field) });
    case 'sample':
      return format(pr.sample, { field: fieldName(p.field), problem: pr[p.problem] });
    case 'seedVerifier':
      return pr.seedVerifier;
    case 'notConfirmed':
      return pr.notConfirmed;
    case 'empty':
      return pr.empty;
  }
}

function SourcePanel({ t, info }: { t: T['visaGuide']; info: SourceChangeInfo | null }) {
  if (!info) return null;
  const c = t.changed;
  return (
    <aside className="rounded-2xl bg-amber-50 p-5 ring-1 ring-amber-200">
      <h2 className="font-semibold text-amber-900">
        {info.reason === 'source_changed' ? c.title : c.unreachable}
        {info.since && (
          <span className="font-normal"> · {format(c.since, { date: info.since })}</span>
        )}
      </h2>
      <p className="mt-1 text-sm text-amber-900">{c.hint}</p>
      <a
        href={info.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-amber-900 underline"
      >
        {c.open} <ExternalLink className="size-4" aria-hidden />
      </a>
      {(info.previousExcerpt || info.excerpt) && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold text-amber-900 uppercase">{c.old}</h3>
            <p className="mt-1 text-xs whitespace-pre-line text-ink-700">
              {info.previousExcerpt ?? '—'}
            </p>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-amber-900 uppercase">{c.new}</h3>
            <p className="mt-1 text-xs whitespace-pre-line text-ink-700">{info.excerpt ?? '—'}</p>
          </div>
        </div>
      )}
    </aside>
  );
}

function Footer({
  t,
  locale,
  backHref,
  check,
  confirmed,
  setConfirmed,
  pending,
  state,
  fieldName,
  hasPublished,
}: {
  t: T['visaGuide'];
  locale: Locale;
  backHref: string;
  check: PublishCheckInput;
  confirmed: boolean;
  setConfirmed: (v: boolean) => void;
  pending: boolean;
  state: GuideEditorState;
  fieldName: (f: string) => string;
  hasPublished: boolean;
}) {
  const problems = canPublish({ ...check, confirmed });
  const serverProblems = state && 'problems' in state ? state.problems : [];
  const shown = problems.length ? problems : serverProblems;
  return (
    <div className="space-y-4 rounded-2xl bg-ink-50 p-5 ring-1 ring-ink-100">
      <input type="hidden" name="locale" value={locale} />
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ink-900">
        <input
          type="checkbox"
          name="confirmed"
          value="1"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="size-5 rounded accent-brand-600"
        />
        {t.editor.confirm}
      </label>
      {shown.length > 0 && (
        <div role="status" className="rounded-xl bg-surface p-4 text-sm ring-1 ring-amber-200">
          <p className="font-semibold text-amber-900">{t.editor.cannotPublish}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-700">
            {shown.slice(0, 25).map((p, i) => (
              <li key={i}>{problemText(t, p, fieldName)}</li>
            ))}
            {shown.length > 25 && <li>{`… +${shown.length - 25}`}</li>}
          </ul>
        </div>
      )}
      {state && 'errors' in state && (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200"
        >
          {Object.entries(state.errors)
            .map(([f, c]) => `${fieldName(f)}: ${c}`)
            .join(' · ')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          name="intent"
          value="draft"
          disabled={pending}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-surface px-5 text-sm font-semibold text-ink-900 ring-1 ring-ink-200 hover:bg-ink-50 disabled:opacity-60"
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {t.editor.saveDraft}
        </button>
        <button
          type="submit"
          name="intent"
          value="publish"
          disabled={pending || problems.length > 0}
          aria-describedby={problems.length ? 'publish-blocked' : undefined}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-50"
        >
          {hasPublished ? t.editor.reverify : t.editor.publish}
        </button>
        {problems.length > 0 && (
          <span id="publish-blocked" className="sr-only">
            {t.editor.cannotPublish}
          </span>
        )}
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-medium text-ink-500 hover:bg-surface lg:min-h-10"
        >
          {t.editor.back}
        </Link>
      </div>
    </div>
  );
}

const cents = (v: string) => {
  if (!v.trim()) return null;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};

// ---------- Guide editor ----------

export function VisaGuideEditor({
  locale,
  t,
  id,
  initial,
  hosts,
  formOptions,
  verifiedBy,
  hasPublished,
  sourceChange,
}: {
  locale: Locale;
  t: T;
  id: string;
  initial: GuideDraftValues;
  hosts: GuideSourceHostEntry[];
  formOptions: { code: string; name: string }[];
  verifiedBy: string;
  hasPublished: boolean;
  sourceChange: SourceChangeInfo | null;
}) {
  const g = t.visaGuide;
  const e = g.editor;
  const [state, action, pending] = useActionState<GuideEditorState, FormData>(
    saveVisaGuideAction,
    null,
  );
  const [lang, setLang] = useState<Locale>('az');
  const [confirmed, setConfirmed] = useState(false);
  const [intro, setIntro] = useState(initial.intro);
  const [officialApplyUrl, setApply] = useState(initial.officialApplyUrl);
  const [feesSourceUrl, setFeesSource] = useState(initial.feesSourceUrl);
  const [sourceUrl, setSource] = useState(initial.sourceUrl);
  const [formCode, setFormCode] = useState(initial.formCode);
  const steps = useRows(initial.steps);
  const mistakes = useRows(initial.mistakes);
  const fees = useRows(initial.fees);
  const documents = useRows(initial.documents);

  const payload = {
    intro,
    officialApplyUrl,
    feesSourceUrl,
    sourceUrl,
    formCode: formCode || null,
    steps: strip(steps.rows),
    mistakes: strip(mistakes.rows),
    fees: strip(fees.rows),
    documents: strip(documents.rows),
  };
  const orNull = (v: string) => v || null;
  const check = guidePublishInput(
    {
      ...payload,
      formCode: payload.formCode,
      steps: payload.steps.map((s) => ({
        ...s,
        officialUrl: orNull(s.officialUrl),
        sourceUrl: orNull(s.sourceUrl),
      })),
      mistakes: payload.mistakes.map((m) => ({ ...m, sourceUrl: orNull(m.sourceUrl) })),
      documents: payload.documents.map((d) => ({ ...d, sourceUrl: orNull(d.sourceUrl) })),
      feesSourceUrl: feesSourceUrl || null,
      officialApplyUrl: officialApplyUrl || null,
      fees: payload.fees.map((f) => ({
        category: f.category,
        amountCents: cents(f.amount),
        currency: f.currency || null,
        processingText: f.processingText,
        sourceUrl: orNull(f.sourceUrl),
      })),
    },
    { verifiedBy, confirmed, hosts },
  );
  const missing = missingByLanguage(check);
  const fieldName = (f: string) => {
    const [part, i, sub] = f.split('.');
    const n = i !== undefined ? ` #${Number(i) + 1}` : '';
    const label: Record<string, string> = {
      intro: e.intro,
      sourceUrl: e.sourceUrl,
      feesSourceUrl: e.feesSourceUrl,
      officialApplyUrl: e.officialApplyUrl,
      steps: e.steps,
      mistakes: e.mistakes,
      fees: e.fees,
      title: e.stepTitle,
      text: e.stepText,
      wrong: e.wrong,
      right: e.right,
      category: e.category,
      processingText: e.processing,
      documents: e.documents,
      label: e.docLabel,
      description: e.docDescription,
    };
    return `${label[part ?? ''] ?? part}${n}${sub ? ` · ${label[sub] ?? sub}` : ''}`;
  };
  const box = 'rounded-2xl bg-ink-50 p-4 ring-1 ring-ink-100';

  return (
    <form
      action={action}
      className="space-y-6 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <SourcePanel t={g} info={sourceChange} />
      <LangTabs t={g} lang={lang} setLang={setLang} missing={missing} />

      <LocalizedInput
        label={e.intro}
        value={intro}
        lang={lang}
        onChange={setIntro}
        rows={3}
        max={1500}
        optional
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={e.sourceUrl} hint={e.sourceHint}>
          <input
            type="url"
            required
            value={sourceUrl}
            onChange={(ev) => setSource(ev.target.value)}
            placeholder="https://"
            className={inputCls}
          />
        </Field>
        <Field label={e.officialApplyUrl} hint={e.linkOnly}>
          <input
            type="url"
            value={officialApplyUrl}
            onChange={(ev) => setApply(ev.target.value)}
            placeholder="https://"
            className={inputCls}
          />
        </Field>
        <Field label={e.feesSourceUrl} hint={e.sourceHint}>
          <input
            type="url"
            value={feesSourceUrl}
            onChange={(ev) => setFeesSource(ev.target.value)}
            placeholder="https://"
            className={inputCls}
          />
        </Field>
        <Field label={e.formCode}>
          <select
            value={formCode}
            onChange={(ev) => setFormCode(ev.target.value)}
            className={inputCls}
          >
            <option value="">{e.noForm}</option>
            {formOptions.map((f) => (
              <option key={f.code} value={f.code}>
                {f.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink-900">
          {e.steps} · {LOCALE_LABELS[lang]}
        </legend>
        {steps.rows.map((s, i) => (
          <div key={s.key} className={box}>
            <RowTools
              t={g}
              index={i}
              count={steps.rows.length}
              onMove={(d) => steps.move(i, d)}
              onRemove={() => steps.remove(s.key)}
            />
            <div className="mt-2 grid gap-3">
              <LocalizedInput
                label={e.stepTitle}
                value={s.title}
                lang={lang}
                max={200}
                onChange={(v) => steps.update(s.key, (r) => ({ ...r, title: v }))}
              />
              <LocalizedInput
                label={e.stepText}
                value={s.text}
                lang={lang}
                rows={3}
                max={1500}
                onChange={(v) => steps.update(s.key, (r) => ({ ...r, text: v }))}
              />
              <Field label={e.stepUrl} hint={e.linkOnly}>
                <input
                  type="url"
                  value={s.officialUrl}
                  onChange={(ev) =>
                    steps.update(s.key, (r) => ({ ...r, officialUrl: ev.target.value }))
                  }
                  placeholder="https://"
                  className={inputCls}
                />
              </Field>
              <WordingBy t={e.wordingBy} who={s.verifiedBy} />
              <ItemSource
                label={e.itemSource}
                hint={e.sourceHint}
                value={s.sourceUrl}
                onChange={(v) => steps.update(s.key, (r) => ({ ...r, sourceUrl: v }))}
              />
            </div>
          </div>
        ))}
        <AddButton
          label={e.addStep}
          onClick={() =>
            steps.add({
              title: blank(),
              text: blank(),
              officialUrl: '',
              sourceUrl: '',
              verifiedBy: '',
            })
          }
        />
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink-900">
          {e.mistakes} · {LOCALE_LABELS[lang]}
        </legend>
        {mistakes.rows.map((m, i) => (
          <div key={m.key} className={box}>
            <RowTools
              t={g}
              index={i}
              count={mistakes.rows.length}
              onMove={(d) => mistakes.move(i, d)}
              onRemove={() => mistakes.remove(m.key)}
            />
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <LocalizedInput
                label={e.wrong}
                value={m.wrong}
                lang={lang}
                rows={2}
                max={400}
                onChange={(v) => mistakes.update(m.key, (r) => ({ ...r, wrong: v }))}
              />
              <LocalizedInput
                label={e.right}
                value={m.right}
                lang={lang}
                rows={2}
                max={400}
                onChange={(v) => mistakes.update(m.key, (r) => ({ ...r, right: v }))}
              />
              <div className="sm:col-span-2">
                <ItemSource
                  label={e.itemSource}
                  hint={e.sourceHint}
                  value={m.sourceUrl}
                  onChange={(v) => mistakes.update(m.key, (r) => ({ ...r, sourceUrl: v }))}
                />
              </div>
            </div>
          </div>
        ))}
        <AddButton
          label={e.addMistake}
          onClick={() => mistakes.add({ wrong: blank(), right: blank(), sourceUrl: '' })}
        />
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink-900">
          {e.fees} · {LOCALE_LABELS[lang]}
        </legend>
        {fees.rows.map((f, i) => (
          <div key={f.key} className={box}>
            <RowTools
              t={g}
              index={i}
              count={fees.rows.length}
              onMove={(d) => fees.move(i, d)}
              onRemove={() => fees.remove(f.key)}
            />
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <LocalizedInput
                label={e.category}
                value={f.category}
                lang={lang}
                max={200}
                onChange={(v) => fees.update(f.key, (r) => ({ ...r, category: v }))}
              />
              <LocalizedInput
                label={e.processing}
                value={f.processingText}
                lang={lang}
                max={400}
                onChange={(v) => fees.update(f.key, (r) => ({ ...r, processingText: v }))}
              />
              <Field label={e.amount}>
                <input
                  inputMode="decimal"
                  value={f.amount}
                  onChange={(ev) => fees.update(f.key, (r) => ({ ...r, amount: ev.target.value }))}
                  className={inputCls}
                />
              </Field>
              <Field label={e.currency}>
                <input
                  maxLength={3}
                  value={f.currency}
                  onChange={(ev) =>
                    fees.update(f.key, (r) => ({ ...r, currency: ev.target.value.toUpperCase() }))
                  }
                  placeholder="EUR"
                  className={inputCls}
                />
              </Field>
              <div className="sm:col-span-2">
                <ItemSource
                  label={e.itemSource}
                  hint={e.sourceHint}
                  value={f.sourceUrl}
                  onChange={(v) => fees.update(f.key, (r) => ({ ...r, sourceUrl: v }))}
                />
              </div>
              {f.adminNote.trim() && (
                <p
                  role="note"
                  className="rounded-xl border-2 border-dashed border-amber-400 bg-amber-50 p-3 text-sm font-semibold text-amber-900 sm:col-span-2"
                >
                  {e.adminNoteShown}: {f.adminNote}
                </p>
              )}
              <div className="sm:col-span-2">
                <Field label={e.adminNote}>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={f.adminNote}
                    onChange={(ev) =>
                      fees.update(f.key, (r) => ({ ...r, adminNote: ev.target.value }))
                    }
                    className={inputCls}
                  />
                </Field>
              </div>
            </div>
          </div>
        ))}
        <AddButton
          label={e.addFee}
          onClick={() =>
            fees.add({
              category: blank(),
              amount: '',
              currency: '',
              processingText: blank(),
              sourceUrl: '',
              adminNote: '',
            })
          }
        />
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink-900">
          {e.documents} · {LOCALE_LABELS[lang]}
        </legend>
        <p className="text-xs text-ink-500">{e.documentsHint}</p>
        {documents.rows.map((d, i) => (
          <div key={d.key} className={box}>
            <RowTools
              t={g}
              index={i}
              count={documents.rows.length}
              onMove={(dir) => documents.move(i, dir)}
              onRemove={() => documents.remove(d.key)}
            />
            <div className="mt-2 grid gap-3">
              <LocalizedInput
                label={e.docLabel}
                value={d.label}
                lang={lang}
                max={200}
                onChange={(v) => documents.update(d.key, (r) => ({ ...r, label: v }))}
              />
              <LocalizedInput
                label={e.docDescription}
                value={d.description}
                lang={lang}
                rows={2}
                max={600}
                optional
                onChange={(v) => documents.update(d.key, (r) => ({ ...r, description: v }))}
              />
              <label className="flex min-h-11 items-center gap-2 text-sm text-ink-700">
                <input
                  type="checkbox"
                  checked={d.required}
                  onChange={(ev) =>
                    documents.update(d.key, (r) => ({ ...r, required: ev.target.checked }))
                  }
                  className="size-4"
                />
                {e.docRequired}
              </label>
              <Field label={e.docKind}>
                <select
                  value={d.kind}
                  onChange={(ev) =>
                    documents.update(d.key, (r) => ({
                      ...r,
                      kind: ev.target.value === 'practical' ? 'practical' : 'official',
                    }))
                  }
                  className={inputCls}
                >
                  <option value="official">{e.docKindOfficial}</option>
                  <option value="practical">{e.docKindPractical}</option>
                </select>
              </Field>
              <WordingBy t={e.wordingBy} who={d.verifiedBy} />
              <ItemSource
                label={e.itemSource}
                hint={e.sourceHint}
                value={d.sourceUrl}
                onChange={(v) => documents.update(d.key, (r) => ({ ...r, sourceUrl: v }))}
              />
            </div>
          </div>
        ))}
        <AddButton
          label={e.addDocument}
          onClick={() =>
            documents.add({
              label: blank(),
              description: blank(),
              required: true,
              sourceUrl: '',
              kind: 'official',
              verifiedBy: '',
            })
          }
        />
      </fieldset>

      <Footer
        t={g}
        locale={locale}
        backHref={`/${locale}/admin/visa-guides`}
        check={check}
        confirmed={confirmed}
        setConfirmed={setConfirmed}
        pending={pending}
        state={state}
        fieldName={fieldName}
        hasPublished={hasPublished}
      />
    </form>
  );
}

/** Exact official page one row was taken from (optional, watched like the record source). */
/** Who wrote an item's wording (e.g. owner:2026-12-26); kept on save, admin only. */
function WordingBy({ t, who }: { t: string; who: string }) {
  if (!who) return null;
  return <p className="text-xs text-ink-500">{t.replace('{who}', who)}</p>;
}

function ItemSource({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        type="url"
        value={value}
        onChange={(ev) => onChange(ev.target.value)}
        placeholder="https://"
        className={inputCls}
      />
    </Field>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand-600 ring-1 ring-brand-200 hover:bg-brand-50"
    >
      <Plus className="size-4" aria-hidden /> {label}
    </button>
  );
}

// ---------- Form guide editor ----------

export function FormGuideEditor({
  locale,
  t,
  id,
  initial,
  hosts,
  verifiedBy,
  hasPublished,
  sourceChange,
}: {
  locale: Locale;
  t: T;
  id: string;
  initial: FormDraftValues;
  hosts: GuideSourceHostEntry[];
  verifiedBy: string;
  hasPublished: boolean;
  sourceChange: SourceChangeInfo | null;
}) {
  const g = t.visaGuide;
  const e = g.editor;
  const [state, action, pending] = useActionState<GuideEditorState, FormData>(
    saveFormGuideAction,
    null,
  );
  const [lang, setLang] = useState<Locale>('az');
  const [confirmed, setConfirmed] = useState(false);
  const [name, setName] = useState(initial.name);
  const [intro, setIntro] = useState(initial.intro);
  const [officialFormUrl, setFormUrl] = useState(initial.officialFormUrl);
  const [sourceUrl, setSource] = useState(initial.sourceUrl);
  const fields = useRows(initial.fields);

  const payload = { name, intro, officialFormUrl, sourceUrl, fields: strip(fields.rows) };
  const check = formPublishInput(
    {
      code: '',
      name,
      intro,
      officialFormUrl: officialFormUrl || null,
      sourceUrl,
      fields: payload.fields.map((f) => ({
        ...f,
        sampleValue: f.sampleValue || null,
        sourceUrl: f.sourceUrl || null,
      })),
    },
    { verifiedBy, confirmed, hosts },
  );
  const missing = missingByLanguage(check);
  const fieldName = (f: string) => {
    const [part, i, sub] = f.split('.');
    const label: Record<string, string> = {
      name: e.name,
      intro: e.intro,
      sourceUrl: e.sourceUrl,
      fields: e.fields,
      section: e.section,
      meaning: e.meaning,
      whatToWrite: e.whatToWrite,
      tip: e.tip,
      sampleValue: e.sampleValue,
    };
    const ref = i !== undefined ? fields.rows[Number(i)]?.fieldRef : undefined;
    return `${label[part ?? ''] ?? part}${i !== undefined ? ` #${Number(i) + 1}${ref ? ` (${ref})` : ''}` : ''}${sub ? ` · ${label[sub] ?? sub}` : ''}`;
  };

  return (
    <form
      action={action}
      className="space-y-6 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <SourcePanel t={g} info={sourceChange} />
      <LangTabs t={g} lang={lang} setLang={setLang} missing={missing} />

      <div className="grid gap-5 sm:grid-cols-2">
        <LocalizedInput label={e.name} value={name} lang={lang} onChange={setName} max={160} />
        <LocalizedInput
          label={e.intro}
          value={intro}
          lang={lang}
          onChange={setIntro}
          rows={2}
          max={1000}
          optional
        />
        <Field label={e.sourceUrl} hint={e.sourceHint}>
          <input
            type="url"
            required
            value={sourceUrl}
            onChange={(ev) => setSource(ev.target.value)}
            placeholder="https://"
            className={inputCls}
          />
        </Field>
        <Field label={e.officialFormUrl} hint={e.linkOnly}>
          <input
            type="url"
            value={officialFormUrl}
            onChange={(ev) => setFormUrl(ev.target.value)}
            placeholder="https://"
            className={inputCls}
          />
        </Field>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-ink-900">
          {e.fields} · {LOCALE_LABELS[lang]}
        </legend>
        {fields.rows.map((f, i) => (
          <div key={f.key} className="rounded-2xl bg-ink-50 p-4 ring-1 ring-ink-100">
            <RowTools
              t={g}
              index={i}
              count={fields.rows.length}
              onMove={(d) => fields.move(i, d)}
              onRemove={() => fields.remove(f.key)}
            />
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <Field label={e.fieldRef}>
                <input
                  maxLength={20}
                  value={f.fieldRef}
                  onChange={(ev) =>
                    fields.update(f.key, (r) => ({ ...r, fieldRef: ev.target.value }))
                  }
                  className={inputCls}
                />
              </Field>
              <Field label={e.officialLabel}>
                <input
                  lang="en"
                  maxLength={300}
                  value={f.officialLabel}
                  onChange={(ev) =>
                    fields.update(f.key, (r) => ({ ...r, officialLabel: ev.target.value }))
                  }
                  className={inputCls}
                />
              </Field>
              <LocalizedInput
                label={e.section}
                value={f.section}
                lang={lang}
                max={120}
                optional
                onChange={(v) => fields.update(f.key, (r) => ({ ...r, section: v }))}
              />
              <Field label={e.sampleValue} hint={e.sampleHint}>
                <input
                  maxLength={200}
                  value={f.sampleValue}
                  onChange={(ev) =>
                    fields.update(f.key, (r) => ({ ...r, sampleValue: ev.target.value }))
                  }
                  className={`${inputCls} font-mono`}
                />
              </Field>
              <LocalizedInput
                label={e.meaning}
                value={f.meaning}
                lang={lang}
                rows={2}
                max={800}
                onChange={(v) => fields.update(f.key, (r) => ({ ...r, meaning: v }))}
              />
              <LocalizedInput
                label={e.whatToWrite}
                value={f.whatToWrite}
                lang={lang}
                rows={2}
                max={800}
                onChange={(v) => fields.update(f.key, (r) => ({ ...r, whatToWrite: v }))}
              />
              <LocalizedInput
                label={e.tip}
                value={f.tip}
                lang={lang}
                rows={2}
                max={600}
                optional
                onChange={(v) => fields.update(f.key, (r) => ({ ...r, tip: v }))}
              />
              <ItemSource
                label={e.itemSource}
                hint={e.sourceHint}
                value={f.sourceUrl}
                onChange={(v) => fields.update(f.key, (r) => ({ ...r, sourceUrl: v }))}
              />
              <WordingBy t={e.wordingBy} who={f.verifiedBy} />
            </div>
          </div>
        ))}
        <AddButton
          label={e.addField}
          onClick={() =>
            fields.add({
              section: fields.rows.at(-1)?.section ?? blank(),
              fieldRef: '',
              officialLabel: '',
              meaning: blank(),
              whatToWrite: blank(),
              sampleValue: '',
              tip: blank(),
              sourceUrl: '',
              verifiedBy: '',
            })
          }
        />
      </fieldset>

      <Footer
        t={g}
        locale={locale}
        backHref={`/${locale}/admin/visa-forms`}
        check={check}
        confirmed={confirmed}
        setConfirmed={setConfirmed}
        pending={pending}
        state={state}
        fieldName={fieldName}
        hasPublished={hasPublished}
      />
    </form>
  );
}
