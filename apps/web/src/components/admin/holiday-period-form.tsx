'use client';

import { useActionState, useMemo, useState } from 'react';
import { Plus, Save, X } from 'lucide-react';
import {
  HOLIDAY_KINDS,
  LUNAR_HOLIDAY_KINDS,
  tryRestSpan,
  validateHolidayPeriod,
  type GuideSourceHostEntry,
  type HolidayKind,
  type PublishedSpan,
} from '@travelapp/core';
import { format, holidayDayLong, holidayRange, type Locale, type Messages } from '@travelapp/i18n';
import { HolidayDayStrip } from '@/components/holidays/day-strip';
import { saveHolidayPeriod, type HolidayAdminState } from '@/app/[locale]/admin/holidays/actions';
import { issueText } from './holiday-issue-text';
import { Field, inputCls } from './ui';

type Th = Messages['holidays'];
const LANGS = ['az', 'en', 'ru', 'tr'] as const;
type DateKey = 'holidayDates' | 'transferredRestDates' | 'workingSaturdays';

export interface HolidayFormValues {
  id: string | null;
  kind: HolidayKind;
  year: number;
  lunar: boolean;
  names: Record<(typeof LANGS)[number], string>;
  holidayDates: string[];
  transferredRestDates: string[];
  workingSaturdays: string[];
  sourceUrls: string;
  adminNote: string;
  published: boolean;
  restStart: string | null;
  restEnd: string | null;
}

/** Editor: dates as lists, preview runs the same `restSpan` users see; issues block publishing. */
export function HolidayPeriodForm({
  t,
  locale,
  initial,
  hosts,
  published,
}: {
  t: Th;
  locale: Locale;
  initial: HolidayFormValues;
  hosts: GuideSourceHostEntry[];
  published: PublishedSpan[];
}) {
  const a = t.admin;
  const [state, action, pending] = useActionState<HolidayAdminState, FormData>(
    saveHolidayPeriod,
    null,
  );
  const [kind, setKind] = useState<HolidayKind>(initial.kind);
  const [year, setYear] = useState(initial.year);
  const [lunar, setLunar] = useState(initial.lunar);
  const [names, setNames] = useState(initial.names);
  const [lang, setLang] = useState<(typeof LANGS)[number]>('az');
  const [dates, setDates] = useState<Record<DateKey, string[]>>({
    holidayDates: initial.holidayDates,
    transferredRestDates: initial.transferredRestDates,
    workingSaturdays: initial.workingSaturdays,
  });
  const [sources, setSources] = useState(initial.sourceUrls);

  const input = {
    holidayDates: dates.holidayDates.filter(Boolean),
    transferredRestDates: dates.transferredRestDates.filter(Boolean),
    workingSaturdays: dates.workingSaturdays.filter(Boolean),
  };
  const span = tryRestSpan(input);
  const issues = useMemo(
    () =>
      validateHolidayPeriod(
        {
          id: initial.id,
          countryCode: 'AZ',
          year,
          names,
          ...input,
          sourceUrls: sources.split(/\r?\n/),
        },
        hosts,
        published,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [year, names, dates, sources, hosts, published, initial.id],
  );
  const spanMoved =
    initial.published &&
    !!span &&
    (span.start !== initial.restStart || span.end !== initial.restEnd);

  const setDate = (key: DateKey, i: number, v: string) =>
    setDates((d) => ({ ...d, [key]: d[key].map((x, j) => (j === i ? v : x)) }));
  const addDate = (key: DateKey) => setDates((d) => ({ ...d, [key]: [...d[key], ''] }));
  const removeDate = (key: DateKey, i: number) =>
    setDates((d) => ({ ...d, [key]: d[key].filter((_, j) => j !== i) }));

  const dateList = (key: DateKey, label: string) => (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ink-700">{label}</legend>
      <input type="hidden" name={key} value={JSON.stringify(input[key])} />
      {dates[key].map((d, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            type="date"
            value={d}
            aria-label={`${label} ${i + 1}`}
            onChange={(e) => setDate(key, i, e.target.value)}
            className={`${inputCls} mt-0 max-w-[12rem]`}
          />
          <button
            type="button"
            onClick={() => removeDate(key, i)}
            aria-label={format(a.removeDate, {
              date: d ? holidayDayLong(locale, d) : String(i + 1),
            })}
            className="inline-flex size-11 items-center justify-center rounded-xl text-ink-500 hover:bg-rose-50 hover:text-rose-700"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => addDate(key)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
      >
        <Plus aria-hidden className="size-4" /> {a.addDate}
      </button>
    </fieldset>
  );

  const serverIssues = state?.issues ?? [];
  return (
    <form action={action} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <input type="hidden" name="locale" value={locale} />
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="space-y-6 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={a.kindLabel}>
            <select
              name="kind"
              value={kind}
              onChange={(e) => {
                const k = e.target.value as HolidayKind;
                setKind(k);
                if (LUNAR_HOLIDAY_KINDS.includes(k)) setLunar(true);
              }}
              className={inputCls}
            >
              {HOLIDAY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t.kind[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={a.yearLabel}>
            <input
              name="year"
              type="number"
              min={2024}
              max={2100}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className={inputCls}
            />
          </Field>
          <label className="flex min-h-11 items-center gap-2 self-end text-sm font-medium text-ink-700">
            <input
              type="checkbox"
              name="lunar"
              checked={lunar}
              onChange={(e) => setLunar(e.target.checked)}
              className="size-5 rounded"
            />
            {a.lunarLabel}
          </label>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-ink-700">{a.names}</legend>
          <div role="tablist" aria-label={a.names} className="mt-2 flex flex-wrap gap-1.5">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={lang === l}
                onClick={() => setLang(l)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold uppercase ring-1 ${
                  lang === l
                    ? 'bg-brand-600 text-on-fill ring-brand-600'
                    : 'bg-surface text-ink-700 ring-ink-200'
                }`}
              >
                {l}
                {!names[l].trim() && (
                  <span className="text-xs font-medium normal-case opacity-90">
                    <span aria-hidden>{'• '}</span>
                    {a.nameMissing}
                  </span>
                )}
              </button>
            ))}
          </div>
          {LANGS.map((l) => (
            <input
              key={l}
              name={`name${l[0]?.toUpperCase()}${l[1]}`}
              type={lang === l ? 'text' : 'hidden'}
              aria-label={`${a.names} (${l})`}
              value={names[l]}
              maxLength={120}
              onChange={(e) => setNames((n) => ({ ...n, [l]: e.target.value }))}
              className={inputCls}
            />
          ))}
        </fieldset>

        <div className="grid gap-5 md:grid-cols-3">
          {dateList('holidayDates', a.holidayDates)}
          {dateList('transferredRestDates', a.transferredDates)}
          {dateList('workingSaturdays', a.workingSaturdays)}
        </div>

        <Field label={a.sources} hint={a.sourcesHint}>
          <textarea
            name="sourceUrls"
            rows={3}
            value={sources}
            onChange={(e) => setSources(e.target.value)}
            className={`${inputCls} font-mono text-xs`}
          />
        </Field>
        <Field label={a.note}>
          <textarea
            name="adminNote"
            rows={5}
            defaultValue={initial.adminNote}
            maxLength={1000}
            className={inputCls}
          />
        </Field>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100">
          <h2 className="font-semibold">{a.previewTitle}</h2>
          {issues.length > 0 && (
            <ul aria-live="polite" className="mt-3 space-y-1 text-sm text-rose-700">
              {issues.map((i) => (
                <li key={`${i.code}${i.date ?? ''}`}>{issueText(t, locale, i)}</li>
              ))}
            </ul>
          )}
          {span && (
            <>
              <p className="mt-3 text-sm font-medium text-ink-700">
                {format(a.preview, {
                  range: holidayRange(locale, span.start, span.end),
                  days: span.days.length,
                })}
              </p>
              <div className="mt-3">
                <HolidayDayStrip t={t} locale={locale} period={input} />
              </div>
            </>
          )}
          {spanMoved && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {a.spanChanged}
            </p>
          )}
        </div>
        {(state?.invalid || state?.duplicate || serverIssues.length > 0) && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 ring-1 ring-rose-200"
          >
            {state?.duplicate && <p>{a.duplicate}</p>}
            {state?.invalid && <p>{a.issue.span_empty}</p>}
            {serverIssues.map((i) => (
              <p key={`${i.code}${i.date ?? ''}`}>{issueText(t, locale, i)}</p>
            ))}
          </div>
        )}
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700 disabled:opacity-60"
        >
          <Save aria-hidden className="size-4" /> {a.save}
        </button>
      </aside>
    </form>
  );
}
