'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BedDouble,
  ExternalLink,
  FileWarning,
  History,
  Info,
  Loader2,
  Plane,
  Search,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { TravelStyle, VisaType } from '@travelapp/core';
import { format, plural, type Locale, type Messages } from '@travelapp/i18n';
import { estimateAction } from '@/app/[locale]/country/[slug]/actions';
import { saveTripBudgetAction } from '@/app/[locale]/trips/actions';
import type { EstimateView } from '@/lib/search/estimate';
import { Stepper } from './stepper';
import { DisclosureSummary } from './ui/disclosure';
import { SaveTripButton, type SaveTripLabels } from './trips/save-trip-button';
import { VisaBadge } from './visa-badge';

export interface CalculatorLabels {
  c: Messages['calculator'];
  visaType: Messages['visaType'];
  mockNotice: string;
  rateLimited: string;
  retry: string;
  flightLink: string;
  hotelLink: string;
  opensPartner: string;
  sponsored: string;
}

export interface CalculatorConfig {
  styles: readonly TravelStyle[];
  factors: Readonly<Record<TravelStyle, number>>;
  maxDays: number;
  maxTravelers: number;
  defaultDays: number;
  defaultTravelers: number;
  defaultStyle: TravelStyle;
  /** Server "today" (UTC): earliest allowed start date. */
  today: string;
  defaultStartDate: string;
  /** Display currency (for the own-daily-cost field). */
  currency: string;
  /** False: no CountryGuide, so the traveller may type their own daily cost. */
  hasGuide: boolean;
}

type Status = 'loading' | 'ok' | 'error' | 'rate_limited';

const DEBOUNCE_MS = 400;
const DAILY_PATTERN = /^\d{1,6}([.,]\d{1,2})?$/;

export function BudgetCalculator({
  locale,
  slug,
  labels,
  config,
  visa,
  save,
  saveToTrip,
  embedded = false,
  collapsible = false,
}: {
  locale: Locale;
  slug: string;
  labels: CalculatorLabels;
  config: CalculatorConfig;
  /** "Save as trip" (Səfərlərim) with these inputs; guests get a sign-in link. */
  save?: { countryCode: string; signedIn: boolean; labels: SaveTripLabels };
  /** Visa rule type for the viewer's passport (null = unknown) and the visa helper link. */
  visa: { type: VisaType | null; helperHref: string | null };
  /** On a trip page: "Save to trip" writes the inputs back to that trip. */
  saveToTrip?: { tripId: string; labels: SaveToTripLabels };
  /** Inside another card (trip page): no own card, title or visa box; one column. */
  embedded?: boolean;
  /**
   * Country page: a closed summary row ("5 gün, 1 nəfər · Qənaətcil" and the total) that opens
   * the calculator in place.
   */
  collapsible?: boolean;
}) {
  const c = labels.c;
  const [startDate, setStartDate] = useState(config.defaultStartDate);
  const [days, setDays] = useState(config.defaultDays);
  const [travelers, setTravelers] = useState(config.defaultTravelers);
  const [style, setStyle] = useState<TravelStyle>(config.defaultStyle);
  const [daily, setDaily] = useState('');
  const [result, setResult] = useState<EstimateView | null>(null);
  const [retry, setRetry] = useState(0);
  /** Outcome of the last answered request, keyed by its inputs. */
  const [done, setDone] = useState<{ key: string; status: Exclude<Status, 'loading'> } | null>(
    null,
  );
  const [badDate, setBadDate] = useState<string | null>(null);
  const request = useRef(0);
  const first = useRef(true);

  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(startDate) && startDate >= config.today;
  const dateError = !validDate || badDate === startDate;
  const dailyTrim = daily.trim();
  const dailyError =
    dailyTrim !== '' &&
    (!DAILY_PATTERN.test(dailyTrim) || Number(dailyTrim.replace(',', '.')) <= 0);
  const dailyParam = config.hasGuide || dailyError ? '' : dailyTrim;
  const valid = validDate && !dailyError;
  const key = `${startDate}|${days}|${travelers}|${style}|${dailyParam}|${retry}`;
  // Inputs changed since the last answer: still calculating (previous numbers stay, dimmed).
  const status: Status = done?.key === key ? done.status : valid ? 'loading' : 'ok';

  useEffect(() => {
    if (!valid) return;
    const id = ++request.current;
    const timer = setTimeout(
      async () => {
        first.current = false;
        const finish = (s: Exclude<Status, 'loading'>) => setDone({ key, status: s });
        try {
          const r = await estimateAction(locale, slug, {
            days: String(days),
            travelers: String(travelers),
            style,
            startDate,
            dailyCustom: dailyParam,
          });
          if (id !== request.current) return;
          if (r.kind === 'ok') {
            setResult(r.estimate);
            finish('ok');
          } else if (r.kind === 'rate_limited') finish('rate_limited');
          else if (r.kind === 'invalid' && r.field === 'startDate') {
            setBadDate(startDate);
            finish('ok');
          } else finish('error');
        } catch {
          if (id === request.current) finish('error');
        }
      },
      first.current ? 0 : DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [locale, slug, startDate, days, travelers, style, dailyParam, valid, key]);

  const styleName: Record<TravelStyle, string> = {
    budget: c.styleBudget,
    standard: c.styleStandard,
    comfort: c.styleComfort,
  };
  const styleHotel: Record<TravelStyle, string> = {
    budget: c.hintBudget,
    standard: c.hintStandard,
    comfort: c.hintComfort,
  };
  const visaFree = visa.type === 'visa_free';
  // The result matches the inputs on screen only when the last request for them succeeded.
  const fresh = status === 'ok' && !dateError;

  const Wrapper = embedded ? 'div' : 'section';
  const title = (
    <div className="flex flex-wrap items-center gap-2">
      <h2 id="calculator-title" className="text-lg font-bold">
        {c.title}
      </h2>
      <EstimateBadge text={c.estimateBadge} />
    </div>
  );
  const visaBox = !visaFree && !embedded && (
    <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
      <div className="flex flex-wrap items-center gap-2">
        <AlertTriangle aria-hidden className="size-4 shrink-0" />
        {visa.type && <VisaBadge type={visa.type} label={labels.visaType[visa.type]} />}
        <span className="font-semibold">{c.visaFeeNotIncluded}</span>
      </div>
      <p className="mt-2 leading-relaxed">
        {visa.type ? format(c.visaWarning, { type: labels.visaType[visa.type] }) : c.visaUnknown}
      </p>
      {visa.helperHref && (
        <Link
          href={visa.helperHref}
          className="mt-1 inline-flex min-h-11 items-center gap-1 font-semibold text-amber-900 underline underline-offset-2"
        >
          {c.visaHelper}
        </Link>
      )}
    </div>
  );
  const body = (
    <>
      <div className={`grid gap-6 ${embedded ? '' : 'mt-5 lg:grid-cols-2 lg:items-start'}`}>
        {/* Inputs */}
        <div className="space-y-5">
          <div>
            <label htmlFor="calc-start" className="block text-sm font-semibold text-ink-700">
              {c.startDate}
            </label>
            <input
              id="calc-start"
              type="date"
              className="input mt-1.5"
              min={config.today}
              value={startDate}
              aria-invalid={dateError}
              aria-describedby={dateError ? 'calc-start-error' : 'calc-start-range'}
              onChange={(e) => setStartDate(e.target.value)}
            />
            {dateError ? (
              <p id="calc-start-error" className="mt-1.5 text-sm font-medium text-rose-700">
                {c.errorPastDate}
              </p>
            ) : (
              result &&
              fresh && (
                <p id="calc-start-range" className="mt-1.5 text-sm text-ink-500">
                  {result.display.range}
                </p>
              )
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Stepper
              label={c.days}
              value={days}
              min={1}
              max={config.maxDays}
              onChange={setDays}
              decreaseLabel={format(c.decrease, { label: c.days })}
              increaseLabel={format(c.increase, { label: c.days })}
            />
            <Stepper
              label={c.travelers}
              value={travelers}
              min={1}
              max={config.maxTravelers}
              onChange={setTravelers}
              decreaseLabel={format(c.decrease, { label: c.travelers })}
              increaseLabel={format(c.increase, { label: c.travelers })}
            />
          </div>

          <StylePicker
            legend={c.style}
            styles={config.styles}
            names={styleName}
            value={style}
            onChange={setStyle}
          />
          <p className="-mt-3 text-sm text-ink-500">
            {format(c.styleHint, { factor: config.factors[style], hotel: styleHotel[style] })}
          </p>

          {!config.hasGuide && (
            <div>
              <label htmlFor="calc-daily" className="block text-sm font-semibold text-ink-700">
                {format(c.dailyCustom, { currency: config.currency })}
              </label>
              <input
                id="calc-daily"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                className="input mt-1.5 tabular-nums"
                value={daily}
                aria-invalid={dailyError}
                aria-describedby="calc-daily-hint"
                onChange={(e) => setDaily(e.target.value)}
              />
              <p
                id="calc-daily-hint"
                className={`mt-1.5 text-sm ${dailyError ? 'font-medium text-rose-700' : 'text-ink-500'}`}
              >
                {dailyError ? c.errorDaily : c.dailyCustomHint}
              </p>
            </div>
          )}
        </div>

        {/* Result */}
        <div className={embedded ? '' : 'lg:sticky lg:top-24'}>
          <ResultBlock
            labels={labels}
            result={result}
            status={status}
            stale={!fresh}
            visaFree={visaFree}
            onRetry={() => setRetry((n) => n + 1)}
          />
          {save && result && fresh && (
            <SaveTripButton
              className="mt-3"
              locale={locale}
              labels={save.labels}
              signedIn={save.signedIn}
              returnPath={`/country/${slug}`}
              payload={{
                destinationCode: save.countryCode,
                startDate: result.startDate,
                endDate: result.endDate,
                travelers: result.travelers,
                style: result.style,
                originAirport: result.origin,
                flightUrl: result.flight?.href ?? null,
                hotelUrl: result.hotel?.href ?? null,
                savedPriceCents: result.flight?.totalCents ?? null,
                savedHotelCents: result.hotel?.totalCents ?? null,
                savedCurrency: result.currency,
              }}
            />
          )}
          {saveToTrip && result && fresh && (
            <SaveToTripButton
              tripId={saveToTrip.tripId}
              labels={saveToTrip.labels}
              values={{
                startDate: result.startDate,
                days: result.days,
                travelers: result.travelers,
                style: result.style,
              }}
            />
          )}
        </div>
      </div>
    </>
  );

  if (collapsible)
    return (
      <section id="calculator" aria-labelledby="calculator-title" className="scroll-mt-24">
        <details className="group/disclosure overflow-hidden rounded-group bg-surface ring-1 ring-separator">
          <DisclosureSummary
            icon={<Wallet className="size-[1.125rem]" />}
            title={c.title}
            heading="h2"
            headingId="calculator-title"
            subtitle={`${plural(locale, c.daysCount, days)}, ${plural(locale, c.travelersCount, travelers)} · ${styleName[style]}`}
            value={result && fresh ? result.display.total : undefined}
          />
          <div className="px-4 pb-5">
            <EstimateBadge text={c.estimateBadge} />
            {visaBox}
            {body}
          </div>
        </details>
      </section>
    );

  return (
    <Wrapper
      id={embedded ? undefined : 'calculator'}
      aria-labelledby={embedded ? undefined : 'calculator-title'}
      className={
        embedded
          ? ''
          : 'scroll-mt-24 rounded-group bg-surface p-6 ring-1 ring-separator sm:p-8 lg:col-span-5'
      }
    >
      {!embedded && title}
      {visaBox}
      {body}
    </Wrapper>
  );
}

function EstimateBadge({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 ring-inset">
      <Sparkles aria-hidden className="size-3.5" />
      {text}
    </span>
  );
}

export interface SaveToTripLabels {
  save: string;
  saved: string;
  limit: string;
  error: string;
}

/** Event the trip page listens for to close the inline calculator. */
export const TRIP_BUDGET_SAVED = 'trip-budget-saved';

function SaveToTripButton({
  tripId,
  labels,
  values,
}: {
  tripId: string;
  labels: SaveToTripLabels;
  values: { startDate: string; days: number; travelers: number; style: TravelStyle };
}) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'limit' | 'error'>('idle');
  return (
    <div className="mt-3">
      <button
        type="button"
        disabled={state === 'saving'}
        onClick={async () => {
          setState('saving');
          const r = await saveTripBudgetAction(tripId, values).catch(() => null);
          if (r?.ok) {
            setState('saved');
            router.refresh();
            window.dispatchEvent(new Event(TRIP_BUDGET_SAVED));
          } else setState(r && r.reason === 'limit' ? 'limit' : 'error');
        }}
        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-fill hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-70"
      >
        {state === 'saving' && <Loader2 aria-hidden className="size-4 animate-spin" />}
        {labels.save}
      </button>
      <p role="status" className="mt-2 text-sm font-medium empty:hidden">
        {state === 'saved' ? (
          <span className="text-emerald-700">{labels.saved}</span>
        ) : state === 'limit' ? (
          <span className="text-amber-800">{labels.limit}</span>
        ) : state === 'error' ? (
          <span className="text-rose-700">{labels.error}</span>
        ) : null}
      </p>
    </div>
  );
}

function StylePicker({
  legend,
  styles,
  names,
  value,
  onChange,
}: {
  legend: string;
  styles: readonly TravelStyle[];
  names: Record<TravelStyle, string>;
  value: TravelStyle;
  onChange: (s: TravelStyle) => void;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (i + step + styles.length) % styles.length;
    const s = styles[next];
    if (!s) return;
    onChange(s);
    refs.current[next]?.focus();
  };
  return (
    <fieldset>
      <legend className="block text-sm font-semibold text-ink-700">{legend}</legend>
      <div role="radiogroup" aria-label={legend} className="mt-1.5 grid grid-cols-3 gap-1.5">
        {styles.map((s, i) => {
          const active = s === value;
          return (
            <button
              key={s}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(s)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`min-h-11 min-w-0 truncate rounded-full px-2 text-sm font-semibold ring-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                active
                  ? 'bg-brand-600 text-on-fill ring-brand-600'
                  : 'bg-surface text-ink-700 ring-ink-200 hover:bg-brand-50'
              }`}
            >
              {names[s]}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function ResultBlock({
  labels,
  result,
  status,
  stale,
  visaFree,
  onRetry,
}: {
  labels: CalculatorLabels;
  result: EstimateView | null;
  status: Status;
  /** The numbers shown are from earlier inputs (recalculating, or the new request failed). */
  stale: boolean;
  visaFree: boolean;
  onRetry: () => void;
}) {
  const c = labels.c;
  const loading = status === 'loading';
  const failed = status === 'error' || status === 'rate_limited';
  const errorText = status === 'rate_limited' ? labels.rateLimited : c.error;

  if (!result) {
    return (
      <div className="rounded-2xl bg-ink-50 p-5 ring-1 ring-ink-100" aria-busy={loading}>
        {failed ? (
          <ErrorLine text={errorText} retry={labels.retry} onRetry={onRetry} />
        ) : (
          <div className="space-y-3" aria-label={c.calculating}>
            <div className="h-9 w-40 animate-pulse rounded-lg bg-ink-100" />
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-ink-100" />
            ))}
          </div>
        )}
        <p className="mt-4 text-xs leading-relaxed text-ink-500">{c.disclaimer}</p>
      </div>
    );
  }

  const d = result.display;
  const allFailed = result.failed.length === 2;

  return (
    <div className="rounded-2xl bg-ink-50 p-5 ring-1 ring-ink-100">
      {failed && (
        <div className="mb-3 space-y-2">
          <ErrorLine text={errorText} retry={labels.retry} onRetry={onRetry} />
          <p className="flex items-start gap-1.5 text-sm font-medium text-ink-700">
            <History aria-hidden className="mt-0.5 size-4 shrink-0" />
            {c.previousValues}
          </p>
        </div>
      )}
      <div aria-live="polite" aria-busy={loading} className={stale ? 'opacity-60' : undefined}>
        <p className="text-sm font-medium text-ink-500">{d.totalLabel}</p>
        <p className="mt-0.5 flex items-center gap-2 text-3xl font-extrabold tracking-tight tabular-nums">
          {d.total}
          {loading && (
            <Loader2 aria-label={c.calculating} className="size-5 animate-spin text-brand-600" />
          )}
        </p>
        <p className="text-sm text-ink-500 tabular-nums">{d.perPerson}</p>

        <dl className="mt-4 divide-y divide-ink-100 border-y border-ink-100">
          <Row
            icon={<Plane className="size-4" />}
            label={d.flightLabel}
            amount={d.flight}
            missing={c.noPriceYet}
          />
          <Row
            icon={<BedDouble className="size-4" />}
            label={d.hotelLabel}
            sub={
              <>
                <span aria-hidden>{d.hotelDetail}</span>
                <span className="sr-only">{d.hotelDetailA11y}</span>
              </>
            }
            amount={d.hotel}
            missing={c.noPriceYet}
          />
          <Row
            icon={<Wallet className="size-4" />}
            label={d.dailyLabel}
            amount={d.daily}
            missing={c.dailyNoData}
          />
          {!visaFree && (
            <Row
              icon={<FileWarning className="size-4" />}
              label={c.visaFeeNotIncluded}
              amount={null}
              missing="—"
            />
          )}
        </dl>
      </div>

      {allFailed && !failed && (
        <div className="mt-3">
          <ErrorLine text={c.error} retry={labels.retry} onRetry={onRetry} />
        </div>
      )}

      <p className="mt-4 text-xs leading-relaxed text-ink-500">{c.disclaimer}</p>
      {result.isMock && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-ink-500">
          <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {labels.mockNotice}
        </p>
      )}

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <Link
          href={result.searchHref}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-on-fill transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:col-span-2"
        >
          <Search aria-hidden className="size-4" />
          {c.search}
        </Link>
        {result.flight && (
          <PartnerLink href={result.flight.href} label={labels.flightLink} labels={labels} />
        )}
        {result.hotel && (
          <PartnerLink href={result.hotel.href} label={labels.hotelLink} labels={labels} />
        )}
      </div>
    </div>
  );
}

function Row({
  icon,
  label,
  sub,
  amount,
  missing,
}: {
  icon: ReactNode;
  label: string;
  sub?: ReactNode;
  amount: string | null;
  missing: string;
}) {
  return (
    <div className="flex items-start gap-3 py-3">
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface text-brand-600"
      >
        {icon}
      </span>
      <dt className="min-w-0 flex-1 text-sm">
        <span className="block font-medium text-ink-900">{label}</span>
        {sub && <span className="line-clamp-2 block text-ink-500">{sub}</span>}
      </dt>
      <dd
        className={`shrink-0 text-right text-sm tabular-nums ${amount ? 'font-semibold text-ink-900' : 'text-ink-500'}`}
      >
        {amount ?? missing}
      </dd>
    </div>
  );
}

function ErrorLine({ text, retry, onRetry }: { text: string; retry: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-2">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
        {text}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-11 rounded-xl bg-surface px-4 font-semibold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100"
      >
        {retry}
      </button>
    </div>
  );
}

function PartnerLink({
  href,
  label,
  labels,
}: {
  href: string;
  label: string;
  labels: CalculatorLabels;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="sponsored nofollow noopener"
      title={labels.sponsored}
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-700 transition hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
    >
      {label}
      <ExternalLink aria-hidden className="size-4" />
      <span className="sr-only"> {labels.opensPartner}</span>
    </a>
  );
}
