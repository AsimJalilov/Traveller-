import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BellRing, ChevronRight, PauseCircle, TrendingDown } from 'lucide-react';
import { addDays, flagEmoji, nightsBetween } from '@travelapp/core';
import { alertRepo, getPrisma, notificationRepo } from '@travelapp/db';
import {
  format,
  formatDate,
  formatDaysAgo,
  currencySymbol,
  formatMoney,
  getMessages,
  isLocale,
  plural,
  regionName,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { AlertForm, type AlertFormValues } from '@/components/alerts/alert-form';
import { Pill } from '@/components/alerts/pill';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { checkIntervalHours, destinationOptions } from '@/lib/alerts/alerts';
import { requireUser } from '@/lib/auth/session';
import { userMoney, type UserMoney } from '@/lib/currency';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/alerts'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return pageMetadata(locale, {
    title: getMessages(locale).alerts.metaTitle,
    path: '/alerts',
    index: false,
  });
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AlertsPage({ params, searchParams }: PageProps<'/[locale]/alerts'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const user = await requireUser(locale, '/alerts');
  const t = getMessages(locale);
  const passport = user.passports[0]?.countryCode ?? 'AZ';
  const today = new Date().toISOString().slice(0, 10);

  const [alerts, destinations, notify, m] = await Promise.all([
    alertRepo.listAlerts(getPrisma(), user.id),
    destinationOptions(passport, locale),
    notificationRepo.notificationStatus(getPrisma(), user.id),
    userMoney(user.currency),
  ]);
  // Search results link here with a USD price; the form takes the user's currency.
  const prefillPrice = Number(one(sp.maxPrice));

  // Prefill from "Track price" on a search result.
  const departFrom = one(sp.departFrom) || addDays(today, 30);
  const values: AlertFormValues = {
    origin: (one(sp.origin) || user.homeAirport || 'GYD').toUpperCase(),
    destination: (one(sp.destination) ?? '').toUpperCase(),
    departFrom,
    departTo: one(sp.departTo) || addDays(departFrom, 14),
    nights: one(sp.nights) || '5',
    maxPrice:
      prefillPrice > 0 ? String(Math.ceil(m.show(Math.round(prefillPrice * 100)) / 100)) : '',
    dropPercent: one(sp.dropPercent) ?? '10',
    notifyRise: true,
  };
  const prefilled = !!one(sp.destination);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-5xl px-4 pb-20 pt-10 sm:px-6">
        <Toast kind={one(sp.toast)} t={t.alerts.toast} />
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{t.alerts.title}</h1>
        <p className="mt-2 text-ink-500">{t.alerts.subtitle}</p>
        <p className="mt-1 text-sm text-ink-500">
          {plural(locale, t.alerts.everyHours, checkIntervalHours())}
        </p>

        <section aria-labelledby="alerts-list" className="mt-8">
          <h2 id="alerts-list" className="sr-only">
            {t.alerts.title}
          </h2>
          {alerts.length === 0 ? (
            !prefilled && (
              <div className="flex flex-col items-center gap-2 rounded-[var(--radius-card)] bg-gradient-to-br from-brand-50 to-sky-50 px-6 py-10 text-center">
                <BellRing aria-hidden className="size-10 text-brand-600" />
                <p className="text-lg font-bold">{t.alerts.empty.title}</p>
                <p className="max-w-md text-ink-500">{t.alerts.empty.text}</p>
              </div>
            )
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {alerts.map((a) => (
                <li key={a.id}>
                  <AlertCard t={t} locale={locale} alert={a} today={today} m={m} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="new-alert" className="mt-12" id="new">
          <h2 id="new-alert" className="mb-4 text-xl font-bold tracking-tight">
            {t.alerts.newTitle}
          </h2>
          <AlertForm
            premiumLabel={t.premium.upgrade}
            t={t.alerts}
            locale={locale}
            values={values}
            destinations={destinations.map(({ code, name, flag }) => ({ code, name, flag }))}
            today={today}
            reachable={{
              email: notify.email,
              telegram: notify.telegram,
              push: notify.pushCount > 0,
            }}
            profileHref={`/${locale}/profile#notifications`}
            currency={{ code: m.currency, symbol: currencySymbol(locale, m.currency) }}
          />
        </section>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}

type AlertRow = Awaited<ReturnType<typeof alertRepo.listAlerts>>[number];

function AlertCard({
  t,
  locale,
  alert: a,
  today,
  m,
}: {
  t: Messages;
  locale: Locale;
  alert: AlertRow;
  today: string;
  m: UserMoney;
}) {
  const shown = m.converts(a.currency) ? m.currency : a.currency;
  const money = (c: number) => formatMoney(locale, m.show(c, a.currency), shown);
  const day = (d: Date) => formatDate(locale, d, { day: 'numeric', month: 'short' });
  const reached = a.lastPriceCents !== null && a.lastPriceCents <= a.maxPriceCents;
  const dest = a.countryCode ? regionName(locale, a.countryCode) : a.destination;
  const checkedDays = a.lastCheckedAt
    ? Math.max(0, nightsBetween(a.lastCheckedAt.toISOString().slice(0, 10), today))
    : null;
  return (
    <Link
      href={`/${locale}/alerts/${a.id}`}
      className={`group flex items-center gap-4 rounded-[var(--radius-card)] bg-white p-4 shadow-soft ring-1 ring-ink-100 transition hover:shadow-lift ${a.active ? '' : 'opacity-70'}`}
    >
      <span aria-hidden className="text-3xl leading-none">
        {a.countryCode ? flagEmoji(a.countryCode) : '✈️'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">
          {format(t.alerts.list.route, { origin: a.origin, destination: dest })}
        </p>
        <p className="text-sm text-ink-500">
          {`${day(a.departFrom)} – ${day(a.departTo)} · ${plural(locale, t.alerts.form.nightsCount, a.nights)}`}
        </p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-semibold">
            {a.lastPriceCents !== null
              ? `${t.alerts.list.current}: ${money(a.lastPriceCents)}`
              : t.alerts.list.noPrice}
          </span>
          <span className="text-ink-500">
            {format(t.alerts.list.target, { amount: money(a.maxPriceCents) })}
          </span>
        </p>
        <p className="mt-1 text-xs text-ink-500">
          {checkedDays === null
            ? t.alerts.list.neverChecked
            : format(t.alerts.list.checked, { when: formatDaysAgo(locale, checkedDays) })}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        {!a.active ? (
          <Pill tone="muted" icon={<PauseCircle className="size-3.5" />}>
            {t.alerts.list.paused}
          </Pill>
        ) : reached ? (
          <Pill tone="good" icon={<TrendingDown className="size-3.5" />}>
            {t.alerts.list.reached}
          </Pill>
        ) : (
          <Pill tone="info" icon={<BellRing className="size-3.5" />}>
            {t.alerts.list.active}
          </Pill>
        )}
        <ChevronRight
          aria-hidden
          className="size-5 text-ink-500 transition group-hover:translate-x-0.5"
        />
      </div>
    </Link>
  );
}
