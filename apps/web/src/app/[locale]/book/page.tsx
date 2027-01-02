import type { TransitVerdict } from '@travelapp/core';
import { TransitBadge } from '@/components/transit/transit-badge';
import { checkOffer, transitEnabled } from '@/lib/transit';
import { transitChipText } from '@/lib/transit-view';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PlaneTakeoff } from 'lucide-react';
import { REQUEST_LIMITS } from '@travelapp/core';
import {
  createBookingProvider,
  offerSearchSchema,
  searchDatesOk,
  sortOffers,
  type Offer,
} from '@travelapp/core/booking';
import { format, formatMoney, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { Field, inputCls } from '@/components/admin/ui';
import { Itinerary, OfferFacts, TestModeBanner } from '@/components/booking/itinerary';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getCurrentUser } from '@/lib/auth/session';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { pageMetadata } from '@/lib/seo';
import { AirportField } from '@/components/airport-field';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[locale]/book'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).book;
  return pageMetadata(locale, { title: t.title, description: t.lead, path: '/book' });
}

export default async function BookPage({ params, searchParams }: PageProps<'/[locale]/book'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const t = getMessages(locale);
  const b = t.book;
  const user = await getCurrentUser();
  const provider = createBookingProvider();
  const today = new Date().toISOString().slice(0, 10);
  const values = {
    origin: s('origin'),
    destination: s('destination'),
    departDate: s('depart'),
    returnDate: s('return'),
    adults: s('adults') || '1',
  };
  const asked = !!(values.origin || values.destination || values.departDate);

  let offers: Offer[] | null = null;
  let error: string | null = null;
  if (!provider) error = b.errors.unavailable;
  else if (asked) {
    const parsed = offerSearchSchema.safeParse(values);
    if (!parsed.success || !searchDatesOk(parsed.data, today)) error = b.errors.search;
    else if (!(await withinLimit(REQUEST_LIMITS.bookingSearch, user?.id ?? (await clientIp()))))
      error = t.rateLimit.message;
    else {
      try {
        offers = sortOffers(await provider.searchOffers(parsed.data));
      } catch (e) {
        console.error('[booking] search failed', (e as Error).message);
        error = b.errors.failed;
      }
    }
  }
  const adults = Number(values.adults) || 1;

  // Tranzit badge per offer (compact: never green; full result on the offer page).
  const verdicts = new Map<string, TransitVerdict>();
  if (offers?.length && transitEnabled()) {
    const passport = user?.passports[0]?.countryCode ?? 'AZ';
    await Promise.all(
      offers.map(async (o) => {
        const r = await checkOffer(o, passport, null, { count: false }).catch(() => null);
        if (r?.summary.verdict) verdicts.set(o.id, r.summary.verdict);
      }),
    );
  }

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <h1 className="flex items-center gap-2 text-title-1 text-label">
          <PlaneTakeoff className="size-7 text-brand-600" aria-hidden /> {b.title}
        </h1>
        <p className="mt-2 text-ink-700">{b.lead}</p>
        {provider?.testMode && (
          <div className="mt-4">
            <TestModeBanner t={b} />
          </div>
        )}

        <form
          method="get"
          className="mt-6 grid grid-cols-2 gap-4 rounded-group bg-surface p-5 ring-1 ring-separator sm:grid-cols-6"
        >
          <Field label={b.form.origin} className="col-span-1 sm:col-span-1">
            <AirportField
              name="origin"
              defaultCode={values.origin}
              required
              ariaLabel={b.form.origin}
              inputClassName={inputCls}
            />
          </Field>
          <Field label={b.form.destination} className="col-span-1 sm:col-span-1">
            <AirportField
              name="destination"
              defaultCode={values.destination}
              required
              ariaLabel={b.form.destination}
              inputClassName={inputCls}
            />
          </Field>
          <Field label={b.form.depart} className="col-span-1 sm:col-span-1">
            <input
              type="date"
              name="depart"
              defaultValue={values.departDate}
              min={today}
              required
              className={inputCls}
            />
          </Field>
          <Field label={b.form.return} className="col-span-1 sm:col-span-1">
            <input
              type="date"
              name="return"
              defaultValue={values.returnDate}
              min={today}
              className={inputCls}
            />
          </Field>
          <Field label={b.form.adults} className="col-span-1 sm:col-span-1">
            <select name="adults" defaultValue={values.adults} className={inputCls}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          <div className="col-span-1 flex items-end sm:col-span-1">
            <button className="w-full rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-on-fill hover:bg-brand-700">
              {b.form.search}
            </button>
          </div>
        </form>

        {error && (
          <p
            role="alert"
            className="mt-6 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
          >
            {error}
          </p>
        )}

        {offers && (
          <section aria-labelledby="results" className="mt-8">
            <h2 id="results" className="text-lg font-semibold">
              {b.results.title}
            </h2>
            {offers.length === 0 ? (
              <p className="mt-3 text-ink-500">{b.results.empty}</p>
            ) : (
              <>
                <p className="mt-1 text-xs text-ink-500">{b.results.expires}</p>
                <ul className="mt-4 space-y-3">
                  {offers.map((o) => (
                    <li
                      key={o.id}
                      className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-soft ring-1 ring-ink-100 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1 space-y-3">
                        <OfferFacts t={b} offer={o} />
                        <Itinerary locale={locale} t={b} slices={o.slices} />
                        {(() => {
                          const v = verdicts.get(o.id) ?? null;
                          const chip = transitChipText(locale, v);
                          return v && chip ? (
                            <TransitBadge verdict={v} label={chip} size="sm" compact />
                          ) : null;
                        })()}
                      </div>
                      <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                        <p className="text-right">
                          <span className="block text-xl font-bold">
                            {formatMoney(locale, o.totalCents, o.currency)}
                          </span>
                          <span className="text-xs text-ink-500">
                            {format(b.results.total, { count: adults })}
                          </span>
                        </p>
                        <Link
                          href={`/${locale}/book/${encodeURIComponent(o.id)}`}
                          className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-on-fill hover:bg-brand-700"
                        >
                          {b.results.select}
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
