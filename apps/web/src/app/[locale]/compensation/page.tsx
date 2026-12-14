import type { Metadata } from 'next';
import Form from 'next/form';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  AlertTriangle,
  BadgeEuro,
  CheckCircle2,
  ExternalLink,
  Info,
  Plane,
  Scale,
  XCircle,
} from 'lucide-react';
import { format, getMessages, isLocale, type Locale, type Messages } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import {
  DISRUPTIONS,
  REASONS,
  readCheckValues,
  runCheck,
  type CheckErrorCode,
  type CheckField,
  type CheckResult,
  type CheckValues,
} from '@/lib/compensation';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { REQUEST_LIMITS } from '@travelapp/core';
import { SUCCESS_FEE_PERCENT } from '@travelapp/core/compensation';
import { todayUtc } from '@/lib/search/search';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/compensation'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).compensation;
  return pageMetadata(locale, {
    title: t.metaTitle,
    description: t.metaDescription,
    path: '/compensation',
  });
}

export default async function CompensationPage({
  params,
  searchParams,
}: PageProps<'/[locale]/compensation'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale);
  const c = t.compensation;
  const sp = await searchParams;
  const values = readCheckValues(sp);
  const submitted = typeof sp.flight === 'string';
  const today = todayUtc();

  let errors: Partial<Record<CheckField, CheckErrorCode>> = {};
  let result: CheckResult | null = null;
  let limited = false;
  if (submitted) {
    if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp()))) limited = true;
    else {
      const r = await runCheck(values, today);
      if (r.ok) result = r.result;
      else errors = r.errors;
    }
  }
  const user = await getCurrentUser().catch(() => null);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <Scale className="size-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-balance">{c.title}</h1>
            <p className="mt-1.5 text-ink-500">{c.subtitle}</p>
          </div>
        </div>

        <CheckForm t={c} locale={locale} values={values} errors={errors} today={today} />

        {limited && (
          <p role="alert" className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {t.rateLimit.message}
          </p>
        )}
        {result && (
          <ResultCard
            t={t}
            locale={locale}
            result={result}
            query={new URLSearchParams(
              Object.entries(values).filter(([, v]) => v !== ''),
            ).toString()}
          />
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}

function CheckForm({
  t,
  locale,
  values,
  errors,
  today,
}: {
  t: Messages['compensation'];
  locale: Locale;
  values: CheckValues;
  errors: Partial<Record<CheckField, CheckErrorCode>>;
  today: string;
}) {
  const f = t.form;
  const err = (k: CheckField) => (errors[k] ? (t.errors[errors[k]] ?? t.errors.generic) : null);
  return (
    <Form
      action={`/${locale}/compensation`}
      aria-label={t.title}
      className="mt-8 grid grid-cols-2 gap-4 rounded-[1.75rem] bg-white p-5 shadow-lift ring-1 ring-ink-100 sm:grid-cols-4 sm:p-6"
    >
      <Field id="flight" label={f.flight} hint={f.flightHint} error={err('flight')}>
        <input
          id="flight"
          name="flight"
          required
          defaultValue={values.flight}
          maxLength={8}
          autoComplete="off"
          className="input uppercase"
          aria-invalid={!!errors.flight}
          aria-describedby="flight-hint flight-error"
        />
      </Field>
      <Field id="date" label={f.date} error={err('date')}>
        <input
          id="date"
          name="date"
          type="date"
          required
          max={today}
          defaultValue={values.date}
          className="input"
          aria-invalid={!!errors.date}
          aria-describedby="date-error"
        />
      </Field>
      <Field id="from" label={f.from} hint={f.airportHint} error={err('from')}>
        <input
          id="from"
          name="from"
          required
          maxLength={3}
          pattern="[A-Za-z]{3}"
          autoComplete="off"
          defaultValue={values.from}
          className="input uppercase"
          aria-invalid={!!errors.from}
          aria-describedby="from-hint from-error"
        />
      </Field>
      <Field id="to" label={f.to} error={err('to')}>
        <input
          id="to"
          name="to"
          required
          maxLength={3}
          pattern="[A-Za-z]{3}"
          autoComplete="off"
          defaultValue={values.to}
          className="input uppercase"
          aria-invalid={!!errors.to}
          aria-describedby="to-error"
        />
      </Field>

      <fieldset className="col-span-2 sm:col-span-4">
        <legend className="text-sm font-semibold text-ink-700">{f.type}</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {DISRUPTIONS.map((d) => (
            <label
              key={d}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3.5 py-3 text-sm font-medium ring-1 ring-ink-200 has-[:checked]:bg-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-brand-600"
            >
              <input
                type="radio"
                name="type"
                value={d}
                defaultChecked={values.type === d}
                className="accent-brand-600"
              />
              {f.types[d]}
            </label>
          ))}
        </div>
      </fieldset>

      <Field id="delay" label={f.delay} hint={f.delayHint} error={err('delay')} wide>
        <input
          id="delay"
          name="delay"
          type="number"
          inputMode="numeric"
          min={0}
          max={2880}
          defaultValue={values.delay}
          className="input"
          aria-invalid={!!errors.delay}
          aria-describedby="delay-hint delay-error"
        />
      </Field>
      <Field id="reason" label={f.reason} wide>
        <select id="reason" name="reason" defaultValue={values.reason} className="input">
          {REASONS.map((r) => (
            <option key={r} value={r}>
              {f.reasons[r]}
            </option>
          ))}
        </select>
      </Field>

      <details
        className="col-span-2 rounded-2xl bg-ink-50 px-4 py-3 sm:col-span-4"
        open={!!(values.notice || values.earlier || values.later || values.volunteered)}
      >
        <summary className="cursor-pointer text-sm font-semibold text-ink-700">
          {f.types.cancellation} · {f.types.denied_boarding}
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field id="notice" label={f.noticeDays} error={err('notice')} wide>
            <input
              id="notice"
              name="notice"
              type="number"
              min={0}
              max={365}
              defaultValue={values.notice}
              className="input bg-white"
              aria-invalid={!!errors.notice}
              aria-describedby="notice-error"
            />
          </Field>
          <Field id="earlier" label={f.rerouteEarlier}>
            <input
              id="earlier"
              name="earlier"
              type="number"
              min={0}
              max={2880}
              defaultValue={values.earlier}
              className="input bg-white"
              aria-describedby="reroute-note"
            />
          </Field>
          <Field id="later" label={f.rerouteLater}>
            <input
              id="later"
              name="later"
              type="number"
              min={0}
              max={2880}
              defaultValue={values.later}
              className="input bg-white"
              aria-describedby="reroute-note"
            />
          </Field>
          <p id="reroute-note" className="col-span-2 text-xs text-ink-500 sm:col-span-3">
            {f.reroute}
          </p>
          <label className="col-span-2 flex items-center gap-2.5 text-sm sm:col-span-3">
            <input
              type="checkbox"
              name="volunteered"
              value="1"
              defaultChecked={values.volunteered === '1'}
              className="size-4 accent-brand-600"
            />
            {f.volunteered}
          </label>
        </div>
      </details>

      <button
        type="submit"
        className="col-span-2 h-12 rounded-2xl bg-brand-600 font-semibold text-white transition hover:bg-brand-700 sm:col-span-4"
      >
        {f.submit}
      </button>
    </Form>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  wide,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={wide ? 'col-span-2' : 'col-span-1'}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink-700">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-ink-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

function ResultCard({
  t,
  locale,
  result,
  query,
}: {
  t: Messages;
  locale: Locale;
  result: CheckResult;
  query: string;
}) {
  const c = t.compensation;
  const r = c.result;
  const a = result.assessment;
  const money = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: a.currency,
    maximumFractionDigits: 0,
  }).format(a.amount);
  const positive = a.outcome === 'eligible' || a.outcome === 'reduced';
  const title =
    a.outcome === 'eligible'
      ? format(r.eligibleTitle, { amount: money })
      : a.outcome === 'reduced'
        ? format(r.reducedTitle, { amount: money })
        : a.outcome === 'not_covered'
          ? r.notCoveredTitle
          : a.outcome === 'invalid'
            ? r.invalidTitle
            : r.notEligibleTitle;
  const reasonText = (k: string) => (c.reasons as Record<string, string>)[k] ?? k;
  const rightText = (k: string) => (c.rights as Record<string, string>)[k] ?? k;

  return (
    <section
      aria-live="polite"
      aria-labelledby="result-title"
      className={`mt-8 overflow-hidden rounded-[1.75rem] ring-1 ${positive ? 'bg-emerald-50/60 ring-emerald-200' : 'bg-white ring-ink-100'}`}
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-start gap-3">
          {positive ? (
            <CheckCircle2 className="mt-1 size-7 shrink-0 text-emerald-600" aria-hidden />
          ) : (
            <XCircle className="mt-1 size-7 shrink-0 text-ink-400" aria-hidden />
          )}
          <div>
            <h2 id="result-title" className="text-2xl font-extrabold tracking-tight">
              {title}
            </h2>
            {positive && <p className="text-sm text-ink-500">{r.perPassenger}</p>}
            <ul className="mt-3 space-y-1 text-sm text-ink-700">
              {a.reasons.map((k) => (
                <li key={k}>{reasonText(k)}</li>
              ))}
            </ul>
          </div>
        </div>

        {result.status?.state === 'cancelled' && (
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-white px-3 py-2 text-sm text-ink-700 ring-1 ring-ink-100">
            <Info className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />{' '}
            {r.statusCancelled}
          </p>
        )}
        {result.usedStatusDelay && result.status?.arrivalDelayMinutes != null && (
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-white px-3 py-2 text-sm text-ink-700 ring-1 ring-ink-100">
            <Plane className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
            {format(r.fromStatus, { minutes: result.status.arrivalDelayMinutes })}
            {result.isMockStatus && ` (${r.demo})`}
          </p>
        )}

        {a.regime && (
          <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-white p-3 ring-1 ring-ink-100">
              <dt className="text-xs text-ink-500">{r.regime}</dt>
              <dd className="font-semibold">{r.regimes[a.regime]}</dd>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-ink-100">
              <dt className="text-xs text-ink-500">{r.distance}</dt>
              <dd className="font-semibold">
                {new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilometer' }).format(
                  a.distanceKm ?? 0,
                )}
              </dd>
            </div>
            <div className="rounded-xl bg-white p-3 ring-1 ring-ink-100">
              <dt className="text-xs text-ink-500">{r.carrier}</dt>
              <dd className="font-semibold">{result.carrier}</dd>
            </div>
          </dl>
        )}

        {a.otherRights.length > 0 && (
          <div className="mt-6">
            <h3 className="text-sm font-semibold">{r.otherRightsTitle}</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-ink-700">
              {a.otherRights.map((k) => (
                <li key={k} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                  {rightText(k)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {positive && (
          <div className="mt-6 flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-ink-100 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm text-ink-700">
              <BadgeEuro className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
              {format(r.fee, { fee: SUCCESS_FEE_PERCENT })}
            </p>
            <Link
              href={`/${locale}/compensation/claim?${query}`}
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              {r.startClaim}
            </Link>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-ink-100 bg-white/70 px-6 py-4 text-xs text-ink-500 sm:px-8">
        <p className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {r.disclaimer}
        </p>
        {a.sourceUrl && (
          <a
            href={a.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline"
          >
            {r.source} <ExternalLink className="size-3" aria-hidden />
          </a>
        )}
      </div>
    </section>
  );
}
