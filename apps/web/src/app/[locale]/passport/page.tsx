import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  IdCard,
  Luggage,
  XCircle,
} from 'lucide-react';
import { flagEmoji } from '@travelapp/core';
import { getPrisma } from '@travelapp/db';
import {
  format,
  getMessages,
  isLocale,
  passportDay,
  plural,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { latestDayText, ruleReason } from '@/components/passport/passport-ui';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { passportPageData, viewerPassportCheck, type PassportListRow } from '@/lib/passport';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/passport'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getMessages(locale).passportValidity;
  // Personal page: never indexed, not in the sitemap.
  return pageMetadata(locale, {
    title: t.title,
    description: t.subtitle,
    path: '/passport',
    index: false,
  });
}

const card = 'rounded-group bg-surface p-6 ring-1 ring-separator sm:p-8';

function CountryRow({
  tp,
  locale,
  row,
  soon,
}: {
  tp: Messages['passportValidity'];
  locale: Locale;
  row: PassportListRow;
  soon: boolean;
}) {
  const body = (
    <>
      <span aria-hidden className="text-2xl leading-none">
        {row.flag}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{row.name}</span>
        <span className="block text-sm text-ink-500">
          {soon ? latestDayText(tp, locale, row.basis, row.latestDay) : ruleReason(tp, row)}
        </span>
        {row.idCardAccepted && <span className="block text-sm text-ink-500">{tp.idCard}</span>}
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-500" aria-hidden />
    </>
  );
  const cls = 'flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 hover:bg-ink-50';
  return (
    <li>
      {row.slug ? (
        <Link href={`/${locale}/country/${row.slug}`} className={cls}>
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

/** Schengen states collapse into one row with the shared reason. */
function CountryList({
  tp,
  locale,
  rows,
  soon,
}: {
  tp: Messages['passportValidity'];
  locale: Locale;
  rows: PassportListRow[];
  soon: boolean;
}) {
  const schengen = rows.filter((r) => r.schengen);
  const others = rows.filter((r) => !r.schengen);
  const first = schengen[0];
  return (
    <ul className="mt-3 divide-y divide-ink-100">
      {first && schengen.length > 1 && (
        <li>
          <details className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-2 py-2 hover:bg-ink-50 [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="text-2xl leading-none">
                {flagEmoji('EU')}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {format(tp.schengenGroup, { n: schengen.length })}
                </span>
                <span className="block text-sm text-ink-500">
                  {soon
                    ? latestDayText(tp, locale, first.basis, first.latestDay)
                    : ruleReason(tp, first)}
                </span>
              </span>
              <ChevronDown
                className="size-5 shrink-0 text-ink-500 transition group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <ul className="mb-2 ml-4 border-l border-ink-100 pl-2">
              {schengen.map((r) => (
                <CountryRow key={r.code} tp={tp} locale={locale} row={r} soon={soon} />
              ))}
            </ul>
          </details>
        </li>
      )}
      {schengen.length === 1 && first && (
        <CountryRow tp={tp} locale={locale} row={first} soon={soon} />
      )}
      {others.map((r) => (
        <CountryRow key={r.code} tp={tp} locale={locale} row={r} soon={soon} />
      ))}
    </ul>
  );
}

export default async function PassportPage({ params }: PageProps<'/[locale]/passport'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const t = getMessages(locale);
  const tp = t.passportValidity;
  const user = await getCurrentUser().catch(() => null);

  const shell = (children: React.ReactNode) => (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        {children}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );

  if (!user) {
    return shell(
      <>
        <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
          {tp.title}
        </h1>
        <div className="flex flex-col gap-3 rounded-group bg-surface px-5 py-4 ring-1 ring-separator sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-3 font-medium text-ink-700">
            <IdCard aria-hidden className="size-6 shrink-0 text-brand-600" />
            {tp.signIn}
          </p>
          <Link
            href={`/${locale}/sign-in?${new URLSearchParams({ next: `/${locale}/passport` })}`}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700"
          >
            {t.nav.signIn} <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </>,
    );
  }

  const pv = await viewerPassportCheck(user);
  const [data, tripCount] = await Promise.all([
    passportPageData(pv, locale),
    getPrisma().trip.count({ where: { userId: user.id } }),
  ]);
  const country = regionName(locale, data.countryCode);

  if (!data.expiresOn) {
    return shell(
      <>
        <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
          {tp.title}
        </h1>
        <section className={`${card} text-center`}>
          <IdCard className="mx-auto size-10 text-brand-600" aria-hidden />
          <h2 className="mt-3 text-xl font-bold">{tp.emptyTitle}</h2>
          <p className="mx-auto mt-2 max-w-md text-ink-500">{tp.emptyBody}</p>
          <Link
            href={`/${locale}/profile#passport`}
            className="mt-5 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700"
          >
            {tp.addDate} <ArrowRight aria-hidden className="size-4" />
          </Link>
        </section>
      </>,
    );
  }

  const expired = data.status === 'expired';
  const pill = expired ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-sm font-semibold text-rose-800 ring-1 ring-rose-200">
      <XCircle className="size-4" aria-hidden /> {tp.expiredPill}
    </span>
  ) : data.blocked.length > 0 ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800 ring-1 ring-amber-200">
      <AlertTriangle className="size-4" aria-hidden />{' '}
      {plural(locale, tp.blockedPill, data.blocked.length)}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-ink-50 px-3 py-1 text-sm font-semibold text-ink-700 ring-1 ring-ink-200">
      <CheckCircle2 className="size-4" aria-hidden /> {format(tp.timeLeft, { n: data.monthsLeft })}
    </span>
  );

  return shell(
    <>
      <section className={card}>
        <div className="flex items-start gap-4">
          <span aria-hidden className="text-4xl leading-none">
            {flagEmoji(data.countryCode)}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
              {tp.title}
            </h1>
            <p className="mt-1 text-ink-700">
              {format(tp.expiresOn, { country, date: passportDay(locale, data.expiresOn) })}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {pill}
              <Link
                href={`/${locale}/profile#passport`}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
              >
                {tp.changeDate}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {expired ? (
        <section className={`${card} bg-rose-50 ring-rose-200`}>
          <p className="flex items-start gap-2 font-semibold text-rose-800">
            <XCircle className="mt-0.5 size-5 shrink-0" aria-hidden /> {tp.expiredBody}
          </p>
        </section>
      ) : data.blocked.length === 0 && data.soon.length === 0 ? (
        <section className={card}>
          <p className="flex items-start gap-2 text-ink-700">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-ink-500" aria-hidden />
            {tp.noneBlocked}
          </p>
        </section>
      ) : (
        <>
          {data.blocked.length > 0 && (
            <section aria-labelledby="pv-blocked" className={card}>
              <h2 id="pv-blocked" className="text-lg font-bold">
                {plural(locale, tp.blockedTitle, data.blocked.length)}
              </h2>
              <CountryList tp={tp} locale={locale} rows={data.blocked} soon={false} />
            </section>
          )}
          {data.soon.length > 0 && (
            <section aria-labelledby="pv-soon" className={card}>
              <h2 id="pv-soon" className="text-lg font-bold">
                {plural(locale, tp.soonTitle, data.soon.length)}
              </h2>
              <CountryList tp={tp} locale={locale} rows={data.soon} soon />
            </section>
          )}
        </>
      )}

      <section className="rounded-group bg-ink-50 p-6 text-sm text-ink-700 ring-1 ring-ink-100 sm:p-8">
        <p>{format(tp.coverage, { r: data.ruleCount, k: data.noRuleCount })}</p>
        <p className="mt-2 text-xs text-ink-500">{tp.disclaimer}</p>
      </section>

      {tripCount > 0 && (
        <Link
          href={`/${locale}/trips`}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 underline-offset-2 hover:underline"
        >
          <Luggage className="size-4" aria-hidden /> {tp.tripsLink}
        </Link>
      )}
    </>,
  );
}
