import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FlaskConical } from 'lucide-react';
import {
  MockPaymentProvider,
  createPaymentProvider,
  enabledPaymentProviders,
  priceFor,
} from '@travelapp/core/billing';
import { format, formatMoney, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { completeTestCheckoutAction } from '../actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/premium/test-checkout'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).premium;
  return pageMetadata(locale, {
    title: t.test.title,
    path: '/premium/test-checkout',
    index: false,
  });
}

/** Stand-in for a provider's checkout page while only test payments are enabled. */
export default async function TestCheckoutPage({
  params,
  searchParams,
}: PageProps<'/[locale]/premium/test-checkout'>) {
  const { locale: l } = await params;
  if (!isLocale(l) || !enabledPaymentProviders().includes('mock')) notFound();
  const locale = l as Locale;
  const token = String((await searchParams).t ?? '');
  const user = await requireUser(locale, `/premium/test-checkout?t=${encodeURIComponent(token)}`);
  const t = getMessages(locale);
  const p = t.premium;
  const info = (createPaymentProvider('mock') as MockPaymentProvider).readToken(token);
  const valid = info && info.userId === user.id;
  const price = priceFor('mock');

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-md px-4 py-10 sm:py-16">
        <div className="rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-ink-100">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
            <FlaskConical className="size-3.5" aria-hidden /> {p.test.title}
          </p>
          <p className="mt-3 text-sm text-ink-700">{p.test.lead}</p>
          {valid ? (
            <>
              <dl className="mt-5 rounded-xl bg-ink-50 p-4 text-sm">
                <dt className="text-ink-500">{p.test.plan}</dt>
                <dd className="mt-0.5 font-semibold">
                  {`${p.premium} · ${p[info.period]} · `}
                  {format(info.period === 'monthly' ? p.perMonth : p.perYear, {
                    price: formatMoney(locale, price[info.period], price.currency),
                  })}
                </dd>
              </dl>
              <form action={completeTestCheckoutAction} className="mt-5 flex gap-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="t" value={token} />
                <button className="flex-1 rounded-xl bg-brand-600 px-4 py-3 font-semibold text-on-fill hover:bg-brand-700">
                  {p.test.pay}
                </button>
                <Link
                  href={`/${locale}/premium?toast=checkoutCanceled`}
                  className="rounded-xl px-4 py-3 font-medium text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
                >
                  {p.test.cancel}
                </Link>
              </form>
            </>
          ) : (
            <p role="alert" className="mt-5 text-sm font-medium text-rose-700">
              {p.test.invalid}
            </p>
          )}
        </div>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
