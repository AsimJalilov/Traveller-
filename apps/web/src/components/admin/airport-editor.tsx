'use client';

import { useActionState, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  AIRPORT_LIMITS,
  AIRPORT_TRANSIT_STATUSES,
  AIRPORT_TRANSPORT_KINDS,
  type AirportPublishProblem,
} from '@travelapp/core';
import { format, type Messages } from '@travelapp/i18n';
import type { AirportAdminState } from '@/app/[locale]/admin/airports/actions';
import { Field, inputCls } from './ui';

type T = Messages['admin']['airports'];
type Loc = { az: string; en: string; ru: string; tr: string };
const LOCALES = ['az', 'en', 'ru', 'tr'] as const;

export interface EditorTransport {
  kind: string;
  title: Loc;
  text: Loc;
  priceMin: string;
  priceMax: string;
  currency: string;
  durationMin: string;
  officialUrl: string;
  sourceUrl: string;
}

export interface EditorValues {
  code: string;
  cityCode: string;
  countryCode: string;
  timeZone: string;
  officialUrl: string;
  sourceUrl: string;
  adminNote: string;
  name: Loc;
  city: Loc;
  terminals: Loc;
  cityNote: Loc;
  transport: EditorTransport[];
}

/** One readable line per publish problem. */
export function problemText(t: T, p: AirportPublishProblem) {
  if (p.code === 'routeCheck') return t.problem.routeCheck;
  if (p.code === 'missingLanguage')
    return format(t.problem.missingLanguage, { field: p.field, locale: p.locale });
  return format(t.problem[p.code], { field: p.field });
}

export function ProblemList({ t, problems }: { t: T; problems: AirportPublishProblem[] }) {
  if (problems.length === 0)
    return <p className="text-sm font-medium text-emerald-800">{t.ready}</p>;
  return (
    <div
      role="alert"
      className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200"
    >
      <p className="font-semibold">{t.problemsTitle}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5" data-testid="publish-problems">
        {problems.map((p, i) => (
          <li key={i}>{problemText(t, p)}</li>
        ))}
      </ul>
    </div>
  );
}

const emptyLoc = (): Loc => ({ az: '', en: '', ru: '', tr: '' });

/** Airport working copy: basics, language tabs, transport rows; save draft or publish. */
export function AirportEditor({
  t,
  locale,
  action,
  initial,
  isNew,
  problems,
  publishDisabled,
}: {
  t: T;
  locale: string;
  action: (prev: AirportAdminState, form: FormData) => Promise<AirportAdminState>;
  initial: EditorValues;
  isNew: boolean;
  problems: AirportPublishProblem[];
  publishDisabled: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [tab, setTab] = useState<(typeof LOCALES)[number]>('az');
  const [rows, setRows] = useState<EditorTransport[]>(initial.transport);
  const [texts, setTexts] = useState({ terminals: initial.terminals, cityNote: initial.cityNote });
  const f = t.fields;
  const errs = state?.errors ?? {};
  const errorText = (k: string) => {
    const code = errs[k];
    return code ? ((t.errors as Record<string, string>)[code] ?? t.errors.invalid) : undefined;
  };
  const shownProblems = state?.problems ?? problems;
  const setRow = (i: number, patch: Partial<EditorTransport>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...rows];
    const [r] = next.splice(i, 1);
    if (r) next.splice(i + d, 0, r);
    setRows(next);
  };
  const filled = (l: (typeof LOCALES)[number]) => !!texts.terminals[l] || !!texts.cityNote[l];
  const box = 'rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-ink-100';

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="locale" value={locale} />
      {!isNew && <input type="hidden" name="existing" value={initial.code} />}
      <input
        type="hidden"
        name="transport"
        value={JSON.stringify(
          rows.map((r) => ({
            ...r,
            priceMin: r.priceMin,
            priceMax: r.priceMax,
            durationMin: r.durationMin,
          })),
        )}
      />
      {state?.failed && (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {t.actionError}
        </p>
      )}

      <section className={box} aria-labelledby="ap-main">
        <h2 id="ap-main" className="mb-4 text-lg font-bold">
          {t.sections.main}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={f.code} error={errorText('code')}>
            <input
              name="code"
              defaultValue={initial.code}
              readOnly={!isNew}
              maxLength={3}
              className={`${inputCls} uppercase ${isNew ? '' : 'bg-ink-50'}`}
              aria-invalid={!!errs.code}
            />
          </Field>
          <Field label={f.cityCode} error={errorText('cityCode')}>
            <input
              name="cityCode"
              defaultValue={initial.cityCode}
              maxLength={3}
              className={`${inputCls} uppercase`}
            />
          </Field>
          <Field label={f.countryCode} error={errorText('countryCode')}>
            <input
              name="countryCode"
              defaultValue={initial.countryCode}
              maxLength={2}
              className={`${inputCls} uppercase`}
            />
          </Field>
          <Field label={f.timeZone} error={errorText('timeZone')}>
            <input name="timeZone" defaultValue={initial.timeZone} className={inputCls} />
          </Field>
          <Field label={f.officialUrl} error={errorText('officialUrl')}>
            <input
              name="officialUrl"
              type="url"
              defaultValue={initial.officialUrl}
              className={inputCls}
            />
          </Field>
          <Field label={f.sourceUrl} hint={f.sourceHint} error={errorText('sourceUrl')}>
            <input
              name="sourceUrl"
              type="url"
              defaultValue={initial.sourceUrl}
              className={inputCls}
            />
          </Field>
        </div>
        <Field
          label={t.adminNote}
          hint={t.adminNoteHint}
          error={errorText('adminNote')}
          className="mt-4"
        >
          <textarea
            name="adminNote"
            defaultValue={initial.adminNote}
            maxLength={AIRPORT_LIMITS.adminNote}
            rows={2}
            className={inputCls}
          />
        </Field>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {LOCALES.map((l) => (
            <Field key={`name-${l}`} label={`${f.name} (${l})`} error={errorText('name')}>
              <input
                name={`name.${l}`}
                defaultValue={initial.name[l]}
                maxLength={AIRPORT_LIMITS.name}
                className={inputCls}
              />
            </Field>
          ))}
          {LOCALES.map((l) => (
            <Field key={`city-${l}`} label={`${f.city} (${l})`} error={errorText('city')}>
              <input
                name={`city.${l}`}
                defaultValue={initial.city[l]}
                maxLength={AIRPORT_LIMITS.city}
                className={inputCls}
              />
            </Field>
          ))}
        </div>
      </section>

      <section className={box} aria-labelledby="ap-texts">
        <h2 id="ap-texts" className="mb-4 text-lg font-bold">
          {t.sections.texts}
        </h2>
        <div role="tablist" className="mb-4 flex flex-wrap gap-1.5">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              aria-selected={tab === l}
              onClick={() => setTab(l)}
              className={`min-h-11 rounded-full px-3.5 text-sm font-semibold ring-1 ${
                tab === l
                  ? 'bg-brand-600 text-on-fill ring-brand-600'
                  : 'bg-surface text-ink-700 ring-ink-200'
              }`}
            >
              {l.toUpperCase()}{' '}
              <span className="font-normal">{filled(l) ? t.langFilled : t.langEmpty}</span>
            </button>
          ))}
        </div>
        {LOCALES.map((l) => (
          <div key={l} hidden={tab !== l} className="space-y-4">
            <Field
              label={`${f.terminals} — ${format(f.counter, { n: texts.terminals[l].length, max: AIRPORT_LIMITS.terminals })}`}
              error={errorText('terminals')}
            >
              <textarea
                name={`terminals.${l}`}
                value={texts.terminals[l]}
                onChange={(e) =>
                  setTexts({ ...texts, terminals: { ...texts.terminals, [l]: e.target.value } })
                }
                maxLength={AIRPORT_LIMITS.terminals}
                rows={5}
                className={inputCls}
              />
            </Field>
            <Field label={f.cityNote} error={errorText('cityNote')}>
              <textarea
                name={`cityNote.${l}`}
                value={texts.cityNote[l]}
                onChange={(e) =>
                  setTexts({ ...texts, cityNote: { ...texts.cityNote, [l]: e.target.value } })
                }
                maxLength={AIRPORT_LIMITS.cityNote}
                rows={2}
                className={inputCls}
              />
            </Field>
          </div>
        ))}
      </section>

      <section className={box} aria-labelledby="ap-transport">
        <h2 id="ap-transport" className="mb-4 text-lg font-bold">
          {t.sections.transport}
        </h2>
        {errs.transport && <p className="mb-3 text-sm text-rose-700">{errorText('transport')}</p>}
        <ol className="space-y-4">
          {rows.map((r, i) => {
            const title = r.title.az || format(t.transportN, { n: i + 1 });
            return (
              <li
                key={i}
                className="rounded-xl p-4 ring-1 ring-ink-200"
                data-testid="transport-row"
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <p className="mr-auto font-semibold">{format(t.transportN, { n: i + 1 })}</p>
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                    aria-label={format(t.moveUp, { title })}
                    className="grid size-11 place-items-center rounded-lg ring-1 ring-ink-200 disabled:opacity-40"
                  >
                    <ArrowUp aria-hidden className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={i === rows.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label={format(t.moveDown, { title })}
                    className="grid size-11 place-items-center rounded-lg ring-1 ring-ink-200 disabled:opacity-40"
                  >
                    <ArrowDown aria-hidden className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRows(rows.filter((_, j) => j !== i))}
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 aria-hidden className="size-4" /> {t.removeTransport}
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label={f.kind}>
                    <select
                      value={r.kind}
                      onChange={(e) => setRow(i, { kind: e.target.value })}
                      className={inputCls}
                    >
                      {AIRPORT_TRANSPORT_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={f.priceMin}>
                    <input
                      inputMode="decimal"
                      value={r.priceMin}
                      onChange={(e) => setRow(i, { priceMin: e.target.value })}
                      className={inputCls}
                    />
                  </Field>
                  <Field label={f.priceMax}>
                    <input
                      inputMode="decimal"
                      value={r.priceMax}
                      onChange={(e) => setRow(i, { priceMax: e.target.value })}
                      className={inputCls}
                    />
                  </Field>
                  <Field label={f.currency}>
                    <input
                      maxLength={3}
                      value={r.currency}
                      onChange={(e) => setRow(i, { currency: e.target.value.toUpperCase() })}
                      className={inputCls}
                    />
                  </Field>
                  <Field label={f.duration}>
                    <input
                      inputMode="numeric"
                      value={r.durationMin}
                      onChange={(e) => setRow(i, { durationMin: e.target.value })}
                      className={inputCls}
                    />
                  </Field>
                  <Field label={f.officialUrl}>
                    <input
                      type="url"
                      value={r.officialUrl}
                      onChange={(e) => setRow(i, { officialUrl: e.target.value })}
                      className={inputCls}
                    />
                  </Field>
                </div>
                <Field label={f.sourceUrl} className="mt-3">
                  <input
                    type="url"
                    value={r.sourceUrl}
                    onChange={(e) => setRow(i, { sourceUrl: e.target.value })}
                    className={inputCls}
                  />
                </Field>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {LOCALES.map((l) => (
                    <div key={l} className="space-y-2">
                      <Field label={`${f.title} (${l})`}>
                        <input
                          value={r.title[l]}
                          maxLength={AIRPORT_LIMITS.transportTitle}
                          onChange={(e) =>
                            setRow(i, { title: { ...r.title, [l]: e.target.value } })
                          }
                          className={inputCls}
                        />
                      </Field>
                      <Field
                        label={`${f.text} (${l}) — ${format(f.counter, { n: r.text[l].length, max: AIRPORT_LIMITS.transportText })}`}
                      >
                        <textarea
                          value={r.text[l]}
                          maxLength={AIRPORT_LIMITS.transportText}
                          rows={2}
                          onChange={(e) => setRow(i, { text: { ...r.text, [l]: e.target.value } })}
                          className={inputCls}
                        />
                      </Field>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          onClick={() =>
            setRows([
              ...rows,
              {
                kind: 'bus',
                title: emptyLoc(),
                text: emptyLoc(),
                priceMin: '',
                priceMax: '',
                currency: '',
                durationMin: '',
                officialUrl: '',
                sourceUrl: '',
              },
            ])
          }
          className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline"
        >
          <Plus aria-hidden className="size-4" /> {t.addTransport.replace(/^\+\s*/, '')}
        </button>
      </section>

      <section className={box} aria-labelledby="ap-publish">
        <h2 id="ap-publish" className="mb-4 text-lg font-bold">
          {t.sections.publish}
        </h2>
        {!isNew && <ProblemList t={t} problems={shownProblems} />}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            name="intent"
            value="draft"
            disabled={pending}
            className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
          >
            {t.saveDraft}
          </button>
          {!isNew && (
            <button
              name="intent"
              value="publish"
              disabled={pending || publishDisabled}
              className="inline-flex min-h-11 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-50"
            >
              {t.publish}
            </button>
          )}
        </div>
      </section>
    </form>
  );
}

/** One transit rule form (AZ in MVP): saving makes it unverified until "Təsdiqlə". */
export function TransitRuleForm({
  t,
  locale,
  code,
  action,
  initial,
}: {
  t: T;
  locale: string;
  code: string;
  action: (prev: AirportAdminState, form: FormData) => Promise<AirportAdminState>;
  initial: {
    passportCountryCode: string;
    status: string;
    conditions: Loc;
    maxHours: string;
    sourceUrl: string;
    reviewNote: string;
  };
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const f = t.fields;
  const errs = state?.errors ?? {};
  const errorText = (k: string) => {
    const c = errs[k];
    return c ? ((t.errors as Record<string, string>)[c] ?? t.errors.invalid) : undefined;
  };
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="code" value={code} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={f.passport} error={errorText('passportCountryCode')}>
          <input
            name="passportCountryCode"
            defaultValue={initial.passportCountryCode}
            maxLength={2}
            className={`${inputCls} uppercase`}
          />
        </Field>
        <Field label={f.status} error={errorText('status')}>
          <select name="status" defaultValue={initial.status} className={inputCls}>
            {AIRPORT_TRANSIT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.status[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={f.maxHours} error={errorText('maxHours')}>
          <input
            name="maxHours"
            inputMode="numeric"
            defaultValue={initial.maxHours}
            className={inputCls}
          />
        </Field>
      </div>
      <Field label={f.sourceUrl} hint={f.sourceHint} error={errorText('sourceUrl')}>
        <input name="sourceUrl" type="url" defaultValue={initial.sourceUrl} className={inputCls} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        {LOCALES.map((l) => (
          <Field key={l} label={`${f.conditions} (${l})`} error={errorText('conditions')}>
            <textarea
              name={`conditions.${l}`}
              defaultValue={initial.conditions[l]}
              maxLength={AIRPORT_LIMITS.conditions}
              rows={2}
              className={inputCls}
            />
          </Field>
        ))}
      </div>
      <Field label={f.reviewNote} hint={t.adminNoteHint}>
        <textarea
          name="reviewNote"
          defaultValue={initial.reviewNote}
          maxLength={AIRPORT_LIMITS.reviewNote}
          rows={2}
          className={inputCls}
        />
      </Field>
      <button
        disabled={pending}
        className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
      >
        {t.saveRule}
      </button>
    </form>
  );
}
