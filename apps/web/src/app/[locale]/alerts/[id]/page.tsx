import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CalendarDays,
  PauseCircle,
  TrendingDown,
} from 'lucide-react';
import { fareCalendarPath, flagEmoji } from '@travelapp/core';
import { alertRepo, getPrisma } from '@travelapp/db';
import {
  format,
  formatDate,
  formatMoney,
  getMessages,
  isLocale,
  plural,
  regionName,
  signedMoney,
  type Locale,
} from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { AlertActionsMenu } from '@/components/alerts/alert-actions';
import { ButtonLink } from '@/components/ui/button';
import { DisclosureSummary } from '@/components/ui/disclosure';
import { Pill } from '@/components/alerts/pill';
import {
  BuyAdviceError,
  BuyAdviceNoChannel,
  BuyAdvicePanel,
  BuyAdviceSkeleton,
} from '@/components/alerts/buy-advice';
import { AlertBuyAdviceSwitch } from '@/components/alerts/buy-advice-switch';
import { adviceView, alertAdvice } from '@/lib/buy-advice';
import { reachableChannels } from '@/lib/notify';
import { PriceChart, type ChartPoint } from '@/components/alerts/price-chart';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { checkIntervalHours } from '@/lib/alerts/alerts';
import { requireUser } from '@/lib/auth/session';
import { userMoney } from '@/lib/currency';
import { priceTicks } from '@/lib/chart';
import { pageMetadata } from '@/lib/seo';
import { deleteAlertAction, toggleAlertAction } from '../actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/alerts/[id]'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return pageMetadata(locale, {
    title: getMessages(locale).alerts.metaTitle,
    path: '/alerts',
    index: false,
  });
}

export default async function AlertPage({
  params,
  searchParams,
}: PageProps<'/[locale]/alerts/[id]'>) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const sp = await searchParams;
  const toast = Array.isArray(sp.toast) ? sp.toast[0] : sp.toast;
  const user = await requireUser(locale, `/alerts/${id}`);
  const [stored, m] = await Promise.all([
    alertRepo.getAlert(getPrisma(), user.id, id),
    userMoney(user.currency),
  ]);
  if (!stored) notFound();
  // Everything below works in the user's display currency.
  const conv = (c: number) => m.show(c, stored.currency);
  const convN = (c: number | null) => (c === null ? null : conv(c));
  const shownCurrency = m.converts(stored.currency) ? m.currency : stored.currency;
  const alert = {
    ...stored,
    maxPriceCents: conv(stored.maxPriceCents),
    lastPriceCents: convN(stored.lastPriceCents),
    lowestPriceCents: convN(stored.lowestPriceCents),
    snapshots: stored.snapshots.map((s) => ({ ...s, priceCents: convN(s.priceCents) })),
  };
  const t = getMessages(locale);
  const ta = t.alerts;

  const money = (c: number) => formatMoney(locale, c, shownCurrency);
  const shortDay = (d: Date) => formatDate(locale, d, { day: 'numeric', month: 'short' });
  const dateTime = (d: Date) =>
    formatDate(locale, d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const dest = alert.countryCode ? regionName(locale, alert.countryCode) : alert.destination;
  const route = format(ta.list.route, { origin: alert.origin, destination: dest });
  const reached = alert.lastPriceCents !== null && alert.lastPriceCents <= alert.maxPriceCents;

  const snaps = alert.snapshots;
  const points: ChartPoint[] = snaps.map((s) => ({
    t: s.capturedAt.getTime(),
    dateLabel: dateTime(s.capturedAt),
    priceCents: s.priceCents,
    priceLabel: s.priceCents === null ? ta.list.noPrice : money(s.priceCents),
  }));
  const priced = snaps.flatMap((s) => (s.priceCents === null ? [] : [s.priceCents]));
  const ticks = priceTicks(
    snaps.map((s) => s.priceCents),
    alert.maxPriceCents,
  );
  const formatAxis = Object.fromEntries(ticks.map((v) => [String(v), money(v)]));
  const summary =
    priced.length > 0
      ? format(ta.detail.chartSummary, {
          count: snaps.length,
          min: money(Math.min(...priced)),
          max: money(Math.max(...priced)),
          last: money(priced.at(-1) ?? 0),
        })
      : ta.detail.historyEmpty;
  const targetLabel = `${ta.detail.target} ${money(alert.maxPriceCents)}`;
  // Move between the last two prices we saw: "−68 ₼ (−15%)".
  const [prev, last] = priced.slice(-2);
  const lastChange =
    priced.length >= 2 && prev !== undefined && last !== undefined && prev > 0
      ? `${signedMoney(locale, last - prev, shownCurrency)} (${last >= prev ? '+' : '−'}${Math.abs(Math.round(((last - prev) / prev) * 100))}%)`
      : '—';

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto w-full max-w-3xl px-4 pt-6 pb-20 sm:px-6 sm:pt-10">
        <Link
          href={`/${locale}/alerts`}
          className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-medium text-tint hover:bg-tint-soft"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {ta.detail.back}
        </Link>
        <div className="mt-2">
          <Toast kind={toast} t={ta.toast} />
          {toast === 'limit' && (
            <p
              role="alert"
              className="mb-5 flex items-center gap-2 rounded-control bg-rose-50 px-4 py-3 text-subhead font-medium text-rose-700 ring-1 ring-rose-200"
            >
              <AlertTriangle aria-hidden className="size-4" />
              {ta.errors.limit_reached}
            </p>
          )}
        </div>

        <header className="mt-2 flex items-start gap-4">
          <span aria-hidden className="text-5xl leading-none">
            {alert.countryCode ? flagEmoji(alert.countryCode) : '✈️'}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-title-1 text-label sm:text-large-title">{route}</h1>
            <p className="mt-1 text-body text-secondary-label">
              {`${format(ta.detail.window, { from: shortDay(alert.departFrom), to: shortDay(alert.departTo) })} · ${plural(locale, ta.form.nightsCount, alert.nights)}`}
            </p>
            <div className="mt-2">
              {!alert.active ? (
                <Pill tone="muted" icon={<PauseCircle className="size-3.5" />}>
                  {ta.list.paused}
                </Pill>
              ) : reached ? (
                <Pill tone="good" icon={<TrendingDown className="size-3.5" />}>
                  {ta.list.reached}
                </Pill>
              ) : (
                <Pill tone="info" icon={<BellRing className="size-3.5" />}>
                  {ta.list.active}
                </Pill>
              )}
            </div>
          </div>
          <AlertActionsMenu
            label={ta.detail.actions}
            active={alert.active}
            pauseLabel={ta.detail.pause}
            resumeLabel={ta.detail.resume}
            toggleAction={toggleAlertAction}
            deleteAction={deleteAlertAction}
            locale={locale}
            alertId={alert.id}
            deleteLabels={{
              delete: ta.detail.delete,
              confirmTitle: ta.detail.deleteTitle,
              confirmText: ta.detail.deleteConfirm,
              cancel: t.trips.form.cancel,
            }}
          />
        </header>
        <div className="mt-5">
          <ButtonLink
            size="lg"
            className="w-full sm:w-auto"
            href={fareCalendarPath(locale, {
              origin: alert.origin,
              destination: alert.destination,
              month: alert.departFrom.toISOString().slice(0, 7),
              nights: alert.nights,
            })}
          >
            <CalendarDays aria-hidden className="size-5" />
            {t.calendar.viewInCalendar}
          </ButtonLink>
        </div>

        {/* Phone: the advice comes first, above the stat tiles; wider screens: tiles, then advice. */}
        <div className="flex flex-col">
          <div className="sm:order-2">
            <Suspense fallback={<BuyAdviceSkeleton className="mt-8" />}>
              <AlertAdvice locale={locale} userId={user.id} alert={stored} />
            </Suspense>
          </div>
          <div className="sm:order-1">
            <dl className="mt-6 grid grid-cols-3 gap-3">
              <Stat
                label={ta.list.current}
                value={
                  alert.lastPriceCents !== null ? money(alert.lastPriceCents) : ta.list.noPrice
                }
              />
              <Stat
                label={ta.detail.lowestLabel}
                value={alert.lowestPriceCents !== null ? money(alert.lowestPriceCents) : '—'}
              />
              <Stat label={ta.detail.lastChange} value={lastChange} />
            </dl>
            <p className="mt-2 px-1 text-footnote text-secondary-label">
              {`${ta.detail.target} ${money(alert.maxPriceCents)}`}
              {alert.lastNotifiedAt &&
                ` · ${format(ta.detail.lastNotified, { when: dateTime(alert.lastNotifiedAt) })}`}
            </p>
          </div>
        </div>

        <section
          aria-labelledby="history"
          className="mt-8 rounded-group bg-surface p-4 ring-1 ring-separator sm:p-5"
        >
          <h2 id="history" className="text-title-3">
            {ta.detail.historyTitle}
          </h2>
          <p className="mt-1 text-sm text-ink-500">
            {plural(locale, ta.everyHours, checkIntervalHours())}
          </p>
          {snaps.length === 0 ? (
            <p className="mt-6 text-ink-500">{ta.detail.historyEmpty}</p>
          ) : (
            <div className="mt-4">
              <PriceChart
                points={points}
                targetCents={alert.maxPriceCents}
                targetLabel={targetLabel}
                noPriceLabel={ta.list.noPrice}
                formatAxis={formatAxis}
                summary={summary}
              />
              <p className="mt-2 text-sm text-ink-500">{summary}</p>
            </div>
          )}
        </section>

        {snaps.length > 0 && (
          <section aria-labelledby="checks" className="mt-6">
            <details className="group/disclosure overflow-hidden rounded-group bg-surface ring-1 ring-separator">
              <DisclosureSummary
                title={ta.detail.tableTitle}
                headingId="checks"
                value={String(snaps.length)}
              />
              <div className="overflow-x-auto px-4 pb-4">
                <table className="w-full text-left text-sm">
                  <thead className="text-ink-500">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        {ta.detail.colDate}
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">
                        {ta.detail.colPrice}
                      </th>
                      <th scope="col" className="py-2 font-medium">
                        {ta.detail.colFlight}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {[...snaps].reverse().map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 pr-4 whitespace-nowrap">{dateTime(s.capturedAt)}</td>
                        <td className="py-2 pr-4 text-right font-semibold whitespace-nowrap tabular-nums">
                          {s.priceCents === null ? ta.list.noPrice : money(s.priceCents)}
                        </td>
                        <td className="py-2 whitespace-nowrap text-ink-500">
                          {s.departDate && s.returnDate
                            ? `${shortDay(s.departDate)} – ${shortDay(s.returnDate)}`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}

type StoredAlert = NonNullable<Awaited<ReturnType<typeof alertRepo.getAlert>>>;

/** "When to buy" panel above the chart (streamed: the route rule may need a database query). */
async function AlertAdvice({
  locale,
  userId,
  alert,
}: {
  locale: Locale;
  userId: string;
  alert: StoredAlert;
}) {
  const t = getMessages(locale);
  const [advice, reach] = await Promise.all([
    alertAdvice(alert),
    reachableChannels(userId).catch(() => ({ telegram: true, push: true, email: true })),
  ]);
  if (advice === null) return null; // departure passed
  if (advice === 'error') return <BuyAdviceError t={t} className="mt-8" />;
  const hasChannel = alert.channels.some((c) => reach[c]);
  return (
    <BuyAdvicePanel
      t={t}
      view={adviceView(locale, advice)}
      paused={!alert.active}
      className="mt-8"
      switchSlot={
        <>
          {!hasChannel && <BuyAdviceNoChannel t={t} href={`/${locale}/profile#notifications`} />}
          <AlertBuyAdviceSwitch
            alertId={alert.id}
            initial={alert.notifyBuyAdvice}
            disabled={!alert.active}
            labels={{
              label: t.buyAdvice.notifySwitch,
              hint: t.buyAdvice.notifySwitchHint,
              pausedHint: t.buyAdvice.pausedHint,
              error: t.trips.reminders.saveError,
            }}
          />
        </>
      }
    />
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-group bg-surface p-3 ring-1 ring-separator sm:p-4">
      <dt className="text-footnote text-secondary-label">{label}</dt>
      <dd className="mt-0.5 text-headline break-words tabular-nums sm:text-title-3">{value}</dd>
    </div>
  );
}
