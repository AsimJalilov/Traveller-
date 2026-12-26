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
  Pause,
  Play,
  Trash2,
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
import { ConfirmButton } from '@/components/admin/confirm-button';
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
      <main id="main" className="mx-auto w-full max-w-5xl px-4 pb-20 pt-8 sm:px-6">
        <Link
          href={`/${locale}/alerts`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {ta.detail.back}
        </Link>
        <div className="mt-4">
          <Toast kind={toast} t={ta.toast} />
          {toast === 'limit' && (
            <p
              role="alert"
              className="mb-5 flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 ring-1 ring-rose-200"
            >
              <AlertTriangle aria-hidden className="size-4" />
              {ta.errors.limit_reached}
            </p>
          )}
        </div>

        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <span aria-hidden className="text-5xl leading-none">
              {alert.countryCode ? flagEmoji(alert.countryCode) : '✈️'}
            </span>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{route}</h1>
              <p className="mt-1 text-ink-500">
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
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={fareCalendarPath(locale, {
                origin: alert.origin,
                destination: alert.destination,
                month: alert.departFrom.toISOString().slice(0, 7),
                nights: alert.nights,
              })}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-brand-700 ring-1 ring-ink-200 transition hover:bg-ink-50"
            >
              <CalendarDays aria-hidden className="size-4" />
              {t.calendar.viewInCalendar}
            </Link>
            <form action={toggleAlertAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={alert.id} />
              <input type="hidden" name="active" value={alert.active ? '0' : '1'} />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold ring-1 ring-ink-200 transition hover:bg-ink-50"
              >
                {alert.active ? (
                  <Pause aria-hidden className="size-4" />
                ) : (
                  <Play aria-hidden className="size-4" />
                )}
                {alert.active ? ta.detail.pause : ta.detail.resume}
              </button>
            </form>
            <form action={deleteAlertAction}>
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="id" value={alert.id} />
              <ConfirmButton
                message={ta.detail.deleteConfirm}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-50"
              >
                <Trash2 aria-hidden className="size-4" />
                {ta.detail.delete}
              </ConfirmButton>
            </form>
          </div>
        </header>

        {/* Phone: the advice comes first, above the stat tiles; wider screens: tiles, then advice. */}
        <div className="flex flex-col">
          <div className="sm:order-2">
            <Suspense fallback={<BuyAdviceSkeleton className="mt-8" />}>
              <AlertAdvice locale={locale} userId={user.id} alert={stored} />
            </Suspense>
          </div>
          <div className="sm:order-1">
            <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <Stat
                label={ta.list.current}
                value={
                  alert.lastPriceCents !== null ? money(alert.lastPriceCents) : ta.list.noPrice
                }
              />
              <Stat label={ta.detail.target} value={money(alert.maxPriceCents)} />
              <Stat
                label={ta.detail.lowestLabel}
                value={alert.lowestPriceCents !== null ? money(alert.lowestPriceCents) : '—'}
              />
              <Stat label={ta.detail.lastChange} value={lastChange} />
              <Stat
                label={ta.detail.lastNotifiedLabel}
                value={alert.lastNotifiedAt ? dateTime(alert.lastNotifiedAt) : '—'}
              />
            </dl>
          </div>
        </div>

        <section
          aria-labelledby="history"
          className="mt-8 rounded-[var(--radius-card)] bg-white p-5 shadow-soft ring-1 ring-ink-100"
        >
          <h2 id="history" className="text-lg font-bold">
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
            <details className="group rounded-[var(--radius-card)] bg-white p-5 ring-1 ring-ink-100">
              <summary id="checks" className="cursor-pointer text-lg font-bold">
                {`${ta.detail.tableTitle} (${snaps.length})`}
              </summary>
              <div className="mt-3 overflow-x-auto">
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
    <div className="rounded-2xl bg-white p-4 ring-1 ring-ink-100">
      <dt className="text-xs font-medium text-ink-500">{label}</dt>
      <dd className="mt-1 text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
