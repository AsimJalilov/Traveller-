import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SUPPORTED_PASSPORTS, addDays } from '@travelapp/core';
import { getMessages, isLocale, regionName } from '@travelapp/i18n';
import { heldLabelsOf } from '@/components/transit/held-labels';
import { TransitChecker } from '@/components/transit/transit-checker';
import { PageHeader } from '@/components/ui/page-header';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { transitEnabled } from '@/lib/transit';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/transit'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale) || !transitEnabled()) return {};
  const t = getMessages(locale).transit;
  return pageMetadata(locale, { title: t.title, description: t.metaDescription, path: '/transit' });
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const code = (v: string, n: number) =>
  new RegExp(`^[A-Za-z]{${n}}$`).test(v) ? v.toUpperCase() : '';

/**
 * Tranzit viza yoxlaması (public; guests too). `?passport=&from=&to=&via=IST,DOH` only fills
 * the form; results come from the API and are never in the URL. 404 when switched off.
 */
export default async function TransitPage({
  params,
  searchParams,
}: PageProps<'/[locale]/transit'>) {
  const { locale } = await params;
  if (!isLocale(locale) || !transitEnabled()) notFound();
  const sp = await searchParams;
  const m = getMessages(locale);
  const user = await getCurrentUser().catch(() => null);
  const passports: string[] = [...SUPPORTED_PASSPORTS];
  const qp = code(one(sp.passport), 2);
  const own = user?.passports[0]?.countryCode;
  const passport = qp || own || 'AZ';
  if (!passports.includes(passport)) passports.push(passport);
  const via = one(sp.via)
    .split(',')
    .map((v) => code(v.trim(), 3))
    .filter(Boolean)
    .slice(0, 3);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <SiteHeader locale={locale} t={m} user={user} />
      <main id="main" className="mx-auto w-full max-w-2xl px-4 pt-8 pb-20 sm:px-6 sm:pt-10">
        <PageHeader title={m.transit.title} subtitle={m.transit.intro} />
        <div className="mt-6">
          <TransitChecker
            t={m.transit}
            locale={locale}
            passports={passports}
            passportNames={Object.fromEntries(passports.map((p) => [p, regionName(locale, p)]))}
            heldLabels={heldLabelsOf(m.transit.held, m.visaList.visaNames)}
            prefill={{
              passport,
              from: code(one(sp.from), 3) || (user?.homeAirport ?? ''),
              to: code(one(sp.to), 3),
              via,
              date: addDays(today, 30),
            }}
            rateLimitText={m.rateLimit.message}
          />
        </div>
      </main>
      <SiteFooter locale={locale} t={m} />
    </>
  );
}
