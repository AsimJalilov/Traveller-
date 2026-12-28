'use client';
import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  BellPlus,
  CalendarDays,
  ChevronDown,
  FileWarning,
  PartyPopper,
  Plus,
  Star,
} from 'lucide-react';
import type { MonthView } from '@/lib/best-time/view';
import { ConfidenceTag } from './confidence-tag';

export interface MonthBarsLabels {
  title: string;
  list: string;
  viewLabel: string;
  chart: string;
  table: string;
  caption: string;
  colMonth: string;
  colFrom: string;
  colTypical: string;
  colRank: string;
  colConfidence: string;
  colNote: string;
  colActions: string;
  tie: string;
  noData: string;
  failed: string;
  visaLate: string;
  calendar: string;
  alert: string;
  trip: string;
}

/** Event the AI panel sends to open a month row ("Mart 2027 →"). */
export const OPEN_MONTH_EVENT = 'best-time:open-month';

const STRIPES: React.CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(45deg, var(--color-brand-600) 0 4px, var(--color-brand-100) 4px 8px)',
};

function RankPill({ rank }: { rank: number | null }) {
  if (rank === null || rank > 3) return <span aria-hidden className="inline-block w-6 shrink-0" />;
  return (
    <span
      aria-hidden
      className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center gap-0.5 rounded-full bg-ink-100 px-1.5 text-xs font-bold text-ink-900"
    >
      {rank === 1 && <Star className="size-3" />}
      {rank}
    </span>
  );
}

function Actions({ m, l }: { m: MonthView; l: MonthBarsLabels }) {
  if (!m.actions) return null;
  const btn =
    'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600';
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={m.actions.calendarHref} className={btn}>
        <CalendarDays aria-hidden className="size-4" />
        {l.calendar}
      </Link>
      <Link href={m.actions.alertHref} className={btn}>
        <BellPlus aria-hidden className="size-4" />
        {l.alert}
      </Link>
      {/* The trip form itself shows the plan limit (TripLimitCard) when it is reached. */}
      <Link href={m.actions.tripHref} className={btn}>
        <Plus aria-hidden className="size-4" />
        {l.trip}
      </Link>
    </div>
  );
}

function Notes({ m, l }: { m: MonthView; l: MonthBarsLabels }) {
  return (
    <>
      {m.holidays.map((h) => (
        <span key={h.id} className="flex items-start gap-1 text-xs text-ink-700">
          <PartyPopper aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {h.line}
        </span>
      ))}
      {m.visaLate && (
        <span className="flex items-start gap-1 text-xs text-ink-700">
          <FileWarning aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {l.visaLate}
        </span>
      )}
    </>
  );
}

/**
 * Months in calendar order as horizontal bars (one series, shared zero baseline), every value
 * labelled; rank, confidence, holiday and visa notes as text + icon. Each row expands its
 * breakdown and actions. "Cədvəl" shows the same rows as a real table.
 */
export function MonthBars({
  months,
  labels: l,
  initialView,
}: {
  months: MonthView[];
  labels: MonthBarsLabels;
  initialView: 'chart' | 'table';
}) {
  const id = useId();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [view, setView] = useState(initialView);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const month = (e as CustomEvent<string>).detail;
      setOpen(month);
      requestAnimationFrame(() => {
        const el = [`bt-month-${month}`, `bt-card-${month}`]
          .map((x) => document.getElementById(x))
          .find((x) => x && x.offsetParent !== null);
        el?.scrollIntoView({ block: 'center' });
      });
    };
    window.addEventListener(OPEN_MONTH_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MONTH_EVENT, onOpen);
  }, []);

  const pick = (v: 'chart' | 'table') => {
    setView(v);
    const q = new URLSearchParams(sp.toString());
    if (v === 'chart') q.delete('view');
    else q.set('view', v);
    router.replace(`${pathname}?${q}`, { scroll: false });
  };

  const chip = (v: 'chart' | 'table', text: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={view === v}
      onClick={() => pick(v)}
      className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${view === v ? 'bg-white text-ink-900 shadow-soft ring-1 ring-ink-200' : 'text-ink-700 hover:text-ink-900'}`}
    >
      {text}
    </button>
  );

  return (
    <section aria-labelledby={`${id}-h`} className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id={`${id}-h`} className="text-xl font-bold text-ink-900">
          {l.title}
        </h2>
        <div
          role="radiogroup"
          aria-label={l.viewLabel}
          className="inline-flex gap-1 rounded-2xl bg-ink-100 p-1"
        >
          {chip('chart', l.chart)}
          {chip('table', l.table)}
        </div>
      </div>

      {view === 'chart' ? (
        <ol
          aria-label={l.list}
          className="mt-4 space-y-2 rounded-[var(--radius-card)] bg-white p-3 shadow-soft ring-1 ring-ink-100 sm:p-4"
        >
          {months.map((m) => {
            const expanded = open === m.month;
            const panel = `${id}-${m.month}`;
            const hasBar = m.perPersonCents !== null;
            return (
              <li key={m.month} id={`bt-month-${m.month}`} className="scroll-mt-28">
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={panel}
                  aria-label={m.a11y}
                  title={m.breakdown.join(' · ') || undefined}
                  onClick={() => setOpen(expanded ? null : m.month)}
                  className="flex min-h-11 w-full flex-col gap-1.5 rounded-xl px-2 py-2 text-left hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:grid sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-start sm:gap-x-3 sm:gap-y-0"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex items-center gap-1.5">
                      <RankPill rank={m.rank} />
                      <span className="font-semibold break-words text-ink-900">{m.label}</span>
                    </span>
                    <span className="pl-7.5 text-xs text-ink-500">
                      {m.fromText ?? (m.failed ? l.failed : l.noData)}
                    </span>
                    <span className="flex flex-col gap-0.5 pl-7.5">
                      <Notes m={m} l={l} />
                    </span>
                  </span>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="flex items-center gap-2">
                      <span className="relative h-5 min-w-0 flex-1 border-l border-ink-200">
                        {hasBar && (
                          <span
                            className="bt-bar absolute inset-y-0 left-0 rounded-r bg-brand-600"
                            style={{ width: `${m.barPercent}%`, ...(m.visaLate ? STRIPES : {}) }}
                          />
                        )}
                      </span>
                      <span className="w-[4.75rem] shrink-0 text-right text-sm font-semibold text-ink-900 tabular-nums sm:w-24">
                        {m.typicalText ?? '—'}
                      </span>
                      <ChevronDown
                        aria-hidden
                        className={`size-4 shrink-0 text-ink-500 transition-transform motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
                      />
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <ConfidenceTag level={m.confidence} text={m.confidenceWord} />
                      {m.tieText && <span className="text-xs text-ink-700">{m.tieText}</span>}
                    </span>
                  </span>
                </button>
                <div
                  id={panel}
                  hidden={!expanded}
                  className="mx-2 mt-1 mb-2 space-y-3 rounded-xl bg-ink-50 p-3 text-sm text-ink-700"
                >
                  {m.breakdown.length > 0 && (
                    <ul className="space-y-1">
                      {m.breakdown.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  )}
                  <p className="text-xs text-ink-500">{m.pricedDaysText}</p>
                  {m.holidays.map((h) => (
                    <Link
                      key={h.id}
                      href={h.href}
                      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
                    >
                      <PartyPopper aria-hidden className="size-4" />
                      {h.line}
                    </Link>
                  ))}
                  <Actions m={m} l={l} />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <>
          <table className="mt-4 hidden w-full overflow-hidden rounded-[var(--radius-card)] bg-white text-sm shadow-soft ring-1 ring-ink-100 md:table">
            <caption className="sr-only">{l.caption}</caption>
            <thead className="bg-ink-50 text-left text-ink-700">
              <tr>
                {[
                  l.colMonth,
                  l.colFrom,
                  l.colTypical,
                  l.colRank,
                  l.colConfidence,
                  l.colNote,
                  l.colActions,
                ].map((c) => (
                  <th key={c} scope="col" className="px-3 py-2.5 font-semibold">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {months.map((m) => (
                <tr key={m.month} id={`bt-month-${m.month}`} className="align-top">
                  <th scope="row" className="px-3 py-3 text-left font-semibold text-ink-900">
                    {m.label}
                  </th>
                  <td className="px-3 py-3 text-ink-700 tabular-nums">{m.fromText ?? '—'}</td>
                  <td className="px-3 py-3 font-semibold text-ink-900 tabular-nums">
                    {m.typicalText ?? (m.failed ? l.failed : l.noData)}
                    {m.tieText && (
                      <span className="block text-xs font-normal text-ink-700">{m.tieText}</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-ink-900">{m.rank ?? '—'}</td>
                  <td className="px-3 py-3">
                    <ConfidenceTag level={m.confidence} text={m.confidenceWord} />
                  </td>
                  <td className="px-3 py-3">
                    <span className="flex flex-col gap-1">
                      <Notes m={m} l={l} />
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <Actions m={m} l={l} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul aria-label={l.caption} className="mt-4 space-y-2 md:hidden">
            {months.map((m) => (
              <li
                key={m.month}
                id={`bt-card-${m.month}`}
                className="scroll-mt-28 space-y-2 rounded-[var(--radius-card)] bg-white p-4 shadow-soft ring-1 ring-ink-100"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex items-center gap-1.5 font-semibold text-ink-900">
                    <RankPill rank={m.rank} />
                    {m.label}
                  </span>
                  <span className="text-right font-semibold text-ink-900 tabular-nums">
                    {m.typicalText ?? '—'}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                  <dt className="text-ink-500">{l.colFrom}</dt>
                  <dd className="text-ink-900">{m.fromText ?? (m.failed ? l.failed : l.noData)}</dd>
                  <dt className="text-ink-500">{l.colRank}</dt>
                  <dd className="text-ink-900">{m.rank ?? '—'}</dd>
                  <dt className="text-ink-500">{l.colConfidence}</dt>
                  <dd>
                    <ConfidenceTag level={m.confidence} text={m.confidenceWord} />
                  </dd>
                </dl>
                {m.tieText && <p className="text-xs text-ink-700">{m.tieText}</p>}
                <div className="flex flex-col gap-1">
                  <Notes m={m} l={l} />
                </div>
                <Actions m={m} l={l} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
