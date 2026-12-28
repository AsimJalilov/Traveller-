import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertCircle, Check, Crown, Lock, Sparkles } from 'lucide-react';
import {
  FREE,
  PREMIUM,
  enabledPaymentProviders,
  isPremiumActive,
  priceFor,
  yearlySavingPercent,
  type Entitlements,
} from '@travelapp/core/billing';
import { billingRepo, getPrisma } from '@travelapp/db';
import {
  format,
  formatDate,
  formatMoney,
  getMessages,
  isLocale,
  plural,
  type Locale,
  type Messages,
} from '@travelapp/i18n';
import { Toast } from '@/components/admin/ui';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { userMoney } from '@/lib/currency';
import { pageMetadata } from '@/lib/seo';
import { cancelRenewalAction, checkoutAction, resumeRenewalAction } from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/premium'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).premium;
  return pageMetadata(locale, { title: t.title, description: t.lead, path: '/premium' });
}

type P = Messages['premium'];

function FeatureRows({ locale, t }: { locale: Locale; t: P }) {
  const value = (e: Entitlements, k: keyof P['features']) =>
    k === 'checks'
      ? plural(locale, t.every, e.alertCheckHours)
      : String(
          {
            alerts: e.maxActiveAlerts,
            reminders: e.maxReminders,
            assistant: e.assistantPerDay,
            advisor: e.advisorPerDay,
          }[k],
        );
  const keys: (keyof P['features'])[] = ['alerts', 'checks', 'reminders', 'assistant', 'advisor'];
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-ink-500">
          <th scope="col" className="py-2 font-medium">
            <span className="sr-only">{t.title}</span>
          </th>
          <th scope="col" className="py-2 font-medium">
            {t.free}
          </th>
          <th scope="col" className="py-2 font-semibold text-brand-700">
            {t.premium}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-ink-100">
        {keys.map((k) => (
          <tr key={k}>
            <th scope="row" className="py-3 pr-3 text-left font-medium text-ink-800">
              {t.features[k]}
            </th>
            <td className="py-3 pr-3 text-ink-600">{value(FREE, k)}</td>
            <td className="py-3 font-semibold text-ink-900">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-4 text-emerald-600" aria-hidden />
                {value(PREMIUM, k)}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function PremiumPage({
  params,
  searchParams,
}: PageProps<'/[locale]/premium'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const t = getMessages(locale);
  const p: P = t.premium;
  const user = await getCurrentUser();
  const sub = user ? await billingRepo.getSubscription(getPrisma(), user.id) : null;
  const active = isPremiumActive(sub);
  const providers = enabledPaymentProviders();
  const prices = providers.map((name) => ({ name, price: priceFor(name) }));
  const money = (minor: number, currency: string) => formatMoney(locale, minor, currency);
  const m = await userMoney(user?.currency);
  const unique = [...new Map(prices.map((x) => [x.price.currency, x.price])).values()];
  // Card payments are charged in USD: show "≈ 8,48 ₼" in the user's currency next to it.
  const approx = (pr: (typeof unique)[number], period: 'monthly' | 'yearly') =>
    unique.some((x) => x.currency === m.currency) || !m.converts(pr.currency)
      ? ''
      : ` (≈ ${money(m.show(pr[period], pr.currency), m.currency)})`;
  const priceLine = (period: 'monthly' | 'yearly') =>
    unique
      .map(
        (pr) =>
          format(period === 'monthly' ? p.perMonth : p.perYear, {
            price: money(pr[period], pr.currency),
          }) + approx(pr, period),
      )
      .join(' · ');
  const saving = prices[0] ? yearlySavingPercent(prices[0].price) : 0;
  const error = typeof sp.error === 'string' && sp.error in p.errors ? sp.error : null;
  const date = (d: Date) =>
    formatDate(locale, d, { day: 'numeric', month: 'long', year: 'numeric' });

  const status = !sub
    ? null
    : !active
      ? p.current.expired
      : sub.status === 'past_due'
        ? format(p.current.past_due, { date: date(sub.currentPeriodEnd) })
        : sub.cancelAtPeriodEnd || sub.status === 'canceled'
          ? format(p.current.canceled, { date: date(sub.currentPeriodEnd) })
          : format(p.current.active, { date: date(sub.currentPeriodEnd) });
  const canBuy = !active || !!sub?.cancelAtPeriodEnd;
  const showForm = canBuy && !(active && sub?.cancelAtPeriodEnd);

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="rounded-3xl bg-gradient-to-br from-brand-600 to-brand-700 p-6 text-white shadow-lift sm:p-8">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            <Crown className="size-3.5" aria-hidden /> {p.badge}
          </p>
          <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">{p.title}</h1>
          <p className="mt-2 max-w-xl text-white/90">{p.lead}</p>
        </div>

        <div className="mt-6">
          <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={p.toast} />
          {error && (
            <p
              role="alert"
              className="mb-5 flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
            >
              <AlertCircle className="size-4" aria-hidden />
              {p.errors[error as keyof P['errors']]}
            </p>
          )}
        </div>

        {user && (
          <section
            aria-labelledby="current"
            className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink-100"
          >
            <h2 id="current" className="flex items-center gap-2 font-semibold">
              {active && <Sparkles className="size-4 text-amber-500" aria-hidden />}
              {p.current.title}: {active ? p.premium : p.free}
            </h2>
            <p className="mt-1 text-sm text-ink-600">{status ?? p.current.free}</p>
            {sub && active && (
              <p className="mt-1 text-xs text-ink-500">
                {format(p.current.provider, {
                  provider: p.providers[sub.provider as keyof P['providers']] ?? sub.provider,
                })}
              </p>
            )}
            {active && sub && (
              <div className="mt-4">
                {sub.cancelAtPeriodEnd || sub.status === 'canceled' ? (
                  <form action={resumeRenewalAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <button className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                      {p.resume}
                    </button>
                  </form>
                ) : (
                  <form action={cancelRenewalAction}>
                    <input type="hidden" name="locale" value={locale} />
                    <ConfirmButton
                      message={p.cancelConfirm}
                      className="rounded-xl px-4 py-2 text-sm font-medium text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
                    >
                      {p.cancel}
                    </ConfirmButton>
                  </form>
                )}
              </div>
            )}
          </section>
        )}

        <section className="mt-6 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink-100">
          <FeatureRows locale={locale} t={p} />
        </section>

        {showForm && providers.length > 0 && (
          <section aria-labelledby="buy" className="mt-6">
            <h2 id="buy" className="sr-only">
              {p.upgrade}
            </h2>
            <form action={checkoutAction} className="space-y-5">
              <input type="hidden" name="locale" value={locale} />
              <fieldset className="grid gap-3 sm:grid-cols-2">
                <legend className="sr-only">{p.title}</legend>
                {(['yearly', 'monthly'] as const).map((period) => (
                  <label
                    key={period}
                    className="relative flex cursor-pointer flex-col gap-1 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-ink-200 has-[:checked]:ring-2 has-[:checked]:ring-brand-600 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600"
                  >
                    <input
                      type="radio"
                      name="period"
                      value={period}
                      defaultChecked={period === 'yearly'}
                      className="sr-only"
                    />
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{p[period]}</span>
                      {period === 'yearly' && saving > 0 && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
                          {format(p.save, { percent: saving })}
                        </span>
                      )}
                    </span>
                    <span className="text-lg font-bold text-ink-900">{priceLine(period)}</span>
                  </label>
                ))}
              </fieldset>

              {providers.length > 1 ? (
                <fieldset>
                  <legend className="text-sm font-medium text-ink-700">{p.payWith}</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {prices.map(({ name }, i) => (
                      <label
                        key={name}
                        className="cursor-pointer rounded-xl bg-white px-4 py-2.5 text-sm font-medium ring-1 ring-ink-200 has-[:checked]:ring-2 has-[:checked]:ring-brand-600"
                      >
                        <input
                          type="radio"
                          name="provider"
                          value={name}
                          defaultChecked={i === 0}
                          className="sr-only"
                        />
                        {p.providers[name]}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : (
                <input type="hidden" name="provider" value={providers[0]} />
              )}

              {user ? (
                <button className="flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 px-5 py-3.5 font-semibold text-white hover:bg-brand-700 sm:w-auto">
                  <Crown className="size-4" aria-hidden /> {p.subscribe}
                </button>
              ) : (
                <Link
                  href={`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/premium`)}`}
                  className="flex w-full items-center justify-center rounded-2xl bg-brand-600 px-5 py-3.5 font-semibold text-white hover:bg-brand-700 sm:w-auto sm:inline-flex"
                >
                  {p.signIn}
                </Link>
              )}
              <p className="flex items-start gap-2 text-xs text-ink-500">
                <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {p.secure}
              </p>
            </form>
          </section>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
