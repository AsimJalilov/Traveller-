import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BellRing } from 'lucide-react';
import { addDays, priceTrend, type VisaType } from '@travelapp/core';
import { alertRepo, getPrisma, notificationRepo } from '@travelapp/db';
import {
  currencySymbol,
  formatMoney,
  getMessages,
  isLocale,
  plural,
  signedMoney,
  type Locale,
} from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { AlertForm, type AlertFormValues } from '@/components/alerts/alert-form';
import { DealCard, type DealCardData } from '@/components/alerts/deal-card';
import { NewAlertSheet } from '@/components/alerts/new-alert-sheet';
import { PageHeader } from '@/components/ui/page-header';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { checkIntervalHours, destinationOptions } from '@/lib/alerts/alerts';
import { requireUser } from '@/lib/auth/session';
import { userMoney, type UserMoney } from '@/lib/currency';
import { adviceView, alertAdvice, type AdviceResult } from '@/lib/buy-advice';
import { pageMetadata } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';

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

  const [alerts, destinations, allRules, notify, m] = await Promise.all([
    alertRepo.listAlerts(getPrisma(), user.id),
    destinationOptions(passport, locale),
    getDestinations(passport, locale),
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
  // Same 30-check / 30-day window as the detail page, the API and the worker.
  const advice = await Promise.all(alerts.map((a) => alertAdvice(a)));
  const visaByCountry = new Map((allRules ?? []).map((d) => [d.code, d.type]));
  const visaOf = (code: string | null) => (code ? (visaByCountry.get(code) ?? null) : null);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-3xl px-4 pt-6 pb-20 sm:px-6 sm:pt-10">
        <Toast kind={one(sp.toast)} t={t.alerts.toast} />
        <PageHeader
          title={t.alerts.title}
          subtitle={plural(locale, t.alerts.everyHours, checkIntervalHours())}
          action={
            <NewAlertSheet
              label={t.alerts.newTitle}
              closeLabel={t.common.close}
              openInitially={prefilled}
            >
              <AlertForm
                premiumLabel={t.premium.upgrade}
                optionsLabel={t.common.options}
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
            </NewAlertSheet>
          }
        />

        <section aria-labelledby="alerts-list" className="mt-6">
          <h2 id="alerts-list" className="sr-only">
            {t.alerts.title}
          </h2>
          {alerts.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-group bg-surface px-6 py-10 text-center ring-1 ring-separator">
              <BellRing aria-hidden className="size-10 text-tint" />
              <p className="text-headline">{t.alerts.empty.title}</p>
              <p className="max-w-md text-subhead text-secondary-label">{t.alerts.empty.text}</p>
            </div>
          ) : (
            <ul className="divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
              {alerts.map((a, i) => (
                <li key={a.id}>
                  <DealCard
                    t={t}
                    locale={locale}
                    d={dealData(a, m, locale, visaOf, advice[i] ?? null)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}

type AlertRow = Awaited<ReturnType<typeof alertRepo.listAlerts>>[number];

/** Card data: prices in the user's currency, trend over the recent checks. */
function dealData(
  a: AlertRow,
  m: UserMoney,
  locale: Locale,
  visaOf: (code: string | null) => VisaType | null,
  advice: AdviceResult,
): DealCardData {
  const view = advice && advice !== 'error' ? adviceView(locale, advice) : null;
  const shown = m.converts(a.currency) ? m.currency : a.currency;
  const money = (c: number) => formatMoney(locale, m.show(c, a.currency), shown);
  const checks = [...a.snapshots].reverse();
  const trend = priceTrend(checks.map((s) => s.priceCents));
  const latest = a.snapshots.find((s) => s.priceCents !== null);
  const change =
    trend && a.lastPriceCents !== null
      ? signedMoney(
          locale,
          m.show(a.lastPriceCents, a.currency) - m.show(trend.typicalCents, a.currency),
          shown,
        )
      : null;
  return {
    id: a.id,
    origin: a.origin,
    destination: a.destination,
    countryCode: a.countryCode,
    nights: a.nights,
    active: a.active,
    price: a.lastPriceCents !== null ? money(a.lastPriceCents) : null,
    typical: trend ? money(trend.typicalCents) : null,
    change,
    target: money(a.maxPriceCents),
    reached: a.lastPriceCents !== null && a.lastPriceCents <= a.maxPriceCents,
    trend,
    departDate: latest?.departDate ?? null,
    visa: visaOf(a.countryCode),
    advice: view
      ? { state: view.state, label: view.label, reason: view.reasons[0]?.text ?? '' }
      : null,
  };
}
