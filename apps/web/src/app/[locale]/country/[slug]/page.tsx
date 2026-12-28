import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  ExternalLink,
  FileCheck2,
  ChevronRight,
  Languages,
  Lightbulb,
  Plug,
  ShieldCheck,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import {
  ESTIMATE_DEFAULT_DAYS,
  ESTIMATE_DEFAULT_START_OFFSET_DAYS,
  ESTIMATE_DEFAULT_STYLE,
  ESTIMATE_DEFAULT_TRAVELERS,
  DESTINATION_AIRPORTS,
  ESTIMATE_MAX_DAYS,
  MAX_TRAVELERS,
  STYLE_FACTORS,
  TRAVEL_STYLES,
  addDays,
  altConditions,
  defaultInsuranceWindow,
  bestTimePath,
  fareCalendarPath,
  flagEmoji,
} from '@travelapp/core';
import {
  format,
  formatMoney,
  getMessages,
  isLocale,
  plural,
  regionName,
  type Locale,
  languageName,
} from '@travelapp/i18n';
import { BudgetCalculator } from '@/components/budget-calculator';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { saveTripLabels } from '@/components/trips/trip-ui';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { VisaBadge } from '@/components/visa-badge';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { hasChecklist } from '@/lib/checklist';
import { guideDestinations } from '@/lib/visa-guide';
import { getCountryBySlug, getGuide } from '@/lib/country';
import { userMoney } from '@/lib/currency';
import { todayUtc } from '@/lib/search/search';
import { pageMetadata, siteUrl } from '@/lib/seo';
import { JsonLd } from '@/components/json-ld';
import { EsimSection } from '@/components/esim-section';
import { InsuranceSkeleton } from '@/components/insurance-comparison';
import { InsuranceSection } from '@/components/insurance-section';
import { ToursSection, ToursSkeleton } from '@/components/tours-section';
import { getEsimOffers } from '@/lib/esim';
import { getVisaRule } from '@/lib/visa';
import { viewerPassportCheck } from '@/lib/passport';
import { CountryPassportBlock } from '@/components/passport/passport-ui';
import { CountryTipsBlock } from '@/components/tips/country-block';
import { travelTipsEnabled } from '@/lib/travel-tips-flag';

export const dynamic = 'force-dynamic';

async function load(localeParam: string, slug: string) {
  if (!isLocale(localeParam)) notFound();
  const country = await getCountryBySlug(slug);
  if (!country) notFound();
  const passport = await getViewerPassport();
  const [rule, guide, hasList, guides] = await Promise.all([
    getVisaRule(passport, country.code),
    getGuide(country.code, localeParam),
    hasChecklist(passport, country.code),
    guideDestinations(passport),
  ]);
  const visaGuide = guides.has(country.code);
  // A published application guide also makes the visa page worth linking.
  const checklist = hasList || visaGuide;
  return { locale: localeParam as Locale, country, passport, rule, guide, checklist, visaGuide };
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/country/[slug]'>): Promise<Metadata> {
  const { locale: l, slug } = await params;
  const { locale, country, passport, rule } = await load(l, slug);
  const t = getMessages(locale);
  const name = regionName(locale, country.code);
  return pageMetadata(locale, {
    title: format(t.country.metaTitle, { country: name }),
    description: format(t.country.metaDescription, {
      country: name,
      passport: regionName(locale, passport),
      visa: rule ? t.visaType[rule.type] : t.country.unknown,
    }),
    path: `/country/${country.slug}`,
  });
}

export default async function CountryPage({ params }: PageProps<'/[locale]/country/[slug]'>) {
  const { locale: l, slug } = await params;
  const { locale, country, passport, rule, guide, checklist, visaGuide } = await load(l, slug);
  const t = getMessages(locale);
  const user = await getCurrentUser().catch(() => null);
  const esim = await getEsimOffers(country.code, undefined, user?.currency);
  const name = regionName(locale, country.code);
  const passportName = regionName(locale, passport);
  const money = await userMoney(user?.currency);
  const today = todayUtc();
  const airport = country.code !== passport ? DESTINATION_AIRPORTS[country.code] : undefined;
  const insuranceWindow = defaultInsuranceWindow(today);
  // Passport validity: verified rule only; the check needs the viewer's own passport + date.
  const pv = await viewerPassportCheck(user);
  const showPassport = country.code !== passport && pv.countryCode === passport;
  const passportRule = showPassport ? pv.rule(country.code) : null;
  const passportCheck = showPassport && user ? pv.countryCheck(country.code) : null;

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: t.nav.map, item: `${siteUrl()}/${locale}` },
            {
              '@type': 'ListItem',
              position: 2,
              name,
              item: `${siteUrl()}/${locale}/country/${country.slug}`,
            },
          ],
        }}
      />
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}#destinations`}
          className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-white hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {t.country.backToMap}
        </Link>

        {/* Header */}
        <header className="mt-4 flex flex-col gap-5 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:flex-row sm:items-center sm:p-8">
          <span
            className="grid size-20 shrink-0 place-items-center rounded-3xl bg-ink-50 text-5xl"
            aria-hidden
          >
            {country.flag || flagEmoji(country.code)}
          </span>
          <div className="flex-1">
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {rule ? (
                <VisaBadge type={rule.type} label={t.visaType[rule.type]} />
              ) : (
                <span className="rounded-full bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-500">
                  {t.country.unknown}
                </span>
              )}
              <span className="text-sm text-ink-500">
                {t.country.yourPassport}: {flagEmoji(passport)} {passportName}
              </span>
            </div>
          </div>
          {airport && (
            <div className="flex shrink-0 flex-col gap-2">
              <Link
                href={fareCalendarPath(locale, {
                  origin: user?.homeAirport ?? 'GYD',
                  destination: airport,
                })}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
              >
                <CalendarDays aria-hidden className="size-4" />
                {t.calendar.cta}
              </Link>
              {bestTimeEnabled() && (
                <Link
                  href={bestTimePath(locale, {
                    origin: user?.homeAirport ?? undefined,
                    destination: airport,
                  })}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
                >
                  <TrendingDown aria-hidden className="size-4" />
                  {t.bestTime.entry.country}
                </Link>
              )}
            </div>
          )}
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          {/* Visa */}
          <section
            aria-labelledby="visa-title"
            className="rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8 lg:col-span-3"
          >
            <h2 id="visa-title" className="text-lg font-bold">
              {format(t.country.visaTitle, { passport: passportName })}
            </h2>

            {rule ? (
              <>
                <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Fact icon={ShieldCheck} label={t.country.visaType}>
                    {t.visaType[rule.type]}
                  </Fact>
                  <Fact icon={CalendarDays} label={t.country.maxStay}>
                    {rule.maxStayDays
                      ? plural(locale, t.destinations.maxStay, rule.maxStayDays)
                      : t.country.unknown}
                  </Fact>
                </dl>

                {rule.altEntry && (
                  <div className="mt-5 rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-100">
                    <h3 className="font-semibold text-ink-900">{t.country.altTitle}</h3>
                    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-ink-500">{t.country.altVisas}</dt>
                        <dd className="mt-0.5 font-medium text-ink-900">
                          {rule.altEntry.visas.map((code) => t.visaList.visaNames[code]).join(', ')}
                        </dd>
                      </div>
                      {rule.altEntry.maxStayDays && (
                        <div>
                          <dt className="text-ink-500">{t.country.altStay}</dt>
                          <dd className="mt-0.5 font-medium text-ink-900">
                            {plural(locale, t.destinations.maxStay, rule.altEntry.maxStayDays)}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {altConditions(rule.altEntry, locale) && (
                      <p className="mt-3 text-sm leading-relaxed text-ink-700">
                        {altConditions(rule.altEntry, locale)}
                      </p>
                    )}
                  </div>
                )}

                {rule.notes && (
                  <div className="mt-5 rounded-2xl bg-ink-50 p-4 text-sm leading-relaxed text-ink-700">
                    <p className="mb-1 text-xs font-semibold tracking-wide text-ink-500 uppercase">
                      {t.country.notes}
                    </p>
                    {rule.notes}
                  </div>
                )}

                <div className="mt-6 flex flex-wrap gap-2">
                  {rule.evisaUrl && (
                    <a
                      href={rule.evisaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                      {t.country.evisaButton} <ExternalLink className="size-4" aria-hidden />
                    </a>
                  )}
                  <a
                    href={rule.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
                  >
                    {t.country.sourceButton} <ExternalLink className="size-4" aria-hidden />
                  </a>
                </div>
              </>
            ) : (
              <p className="mt-4 rounded-2xl border border-dashed border-ink-200 p-6 text-sm text-ink-500">
                {format(t.country.noRule, { passport: passportName })}
              </p>
            )}

            {showPassport && (
              <div className="mt-6">
                <CountryPassportBlock
                  tp={t.passportValidity}
                  locale={locale}
                  rule={passportRule}
                  check={passportCheck}
                  signedIn={!!user}
                  visaSourceUrl={rule?.sourceUrl ?? null}
                />
              </div>
            )}

            {checklist && (
              <Link
                href={`/${locale}/visa/${country.slug}`}
                className="group mt-6 flex items-center gap-4 rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-100 transition hover:ring-brand-300"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-brand-600">
                  <FileCheck2 className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink-900">
                    {visaGuide ? t.visaGuide.countryLink : t.visa.countryCta}
                  </span>
                  <span className="block text-sm text-ink-500">
                    {visaGuide ? t.visaGuide.countryLinkText : t.visa.countryCtaText}
                  </span>
                </span>
                <ChevronRight
                  className="size-5 shrink-0 text-brand-600 transition group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            )}
          </section>

          {/* Guide */}
          <section
            aria-labelledby="guide-title"
            className="rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8 lg:col-span-2"
          >
            <h2 id="guide-title" className="text-lg font-bold">
              {t.country.guideTitle}
            </h2>
            {guide ? (
              <>
                <dl className="mt-5 grid grid-cols-2 gap-4">
                  <Fact icon={Wallet} label={t.country.dailyBudget} hint={t.country.budgetHint}>
                    {format(t.country.perDay, {
                      amount: money.converts('USD')
                        ? formatMoney(
                            locale,
                            money.show(guide.avgDailyBudget * 100),
                            money.currency,
                          )
                        : formatMoney(locale, guide.avgDailyBudget * 100, 'USD'),
                    })}
                  </Fact>
                  <Fact icon={Banknote} label={t.country.currency}>
                    {guide.currency}
                  </Fact>
                  <Fact icon={Languages} label={t.country.language}>
                    {languageName(locale, guide.language)}
                  </Fact>
                  <Fact icon={Plug} label={t.country.plug}>
                    {guide.plugType}
                  </Fact>
                  <div className="col-span-2">
                    <dt className="text-xs font-medium text-ink-500">{t.country.safety}</dt>
                    <dd className="mt-1.5 flex items-center gap-2">
                      <span className="flex gap-1" aria-hidden>
                        {[1, 2, 3, 4, 5].map((i) => (
                          <span
                            key={i}
                            className={`h-2 w-6 rounded-full ${i <= guide.safety ? 'bg-emerald-500' : 'bg-ink-100'}`}
                          />
                        ))}
                      </span>
                      <span className="text-sm font-semibold">
                        {format(t.country.safetyValue, { value: guide.safety })}
                      </span>
                    </dd>
                  </div>
                </dl>
                {guide.tips.length > 0 && (
                  <div className="mt-6">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <Lightbulb className="size-4 text-amber-500" aria-hidden />{' '}
                      {travelTipsEnabled() ? t.tips.guideTipsLabel : t.country.tips}
                    </h3>
                    <ul className="mt-3 space-y-2">
                      {guide.tips.map((tip) => (
                        <li
                          key={tip}
                          className="rounded-xl bg-amber-50/60 px-3.5 py-2.5 text-sm text-ink-700"
                        >
                          {tip}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : (
              <p className="mt-4 rounded-2xl border border-dashed border-ink-200 p-6 text-sm text-ink-500">
                {t.country.noGuide}
              </p>
            )}
          </section>

          <BudgetCalculator
            locale={locale}
            slug={country.slug}
            labels={{
              c: t.calculator,
              visaType: t.visaType,
              mockNotice: t.search.results.mockNotice,
              rateLimited: t.weekend.rateLimited,
              retry: t.weekend.retry,
              flightLink: t.weekend.flight,
              hotelLink: t.weekend.hotel,
              opensPartner: t.weekend.opensPartner,
              sponsored: t.search.results.sponsored,
            }}
            config={{
              styles: TRAVEL_STYLES,
              factors: STYLE_FACTORS,
              maxDays: ESTIMATE_MAX_DAYS,
              maxTravelers: MAX_TRAVELERS,
              defaultDays: ESTIMATE_DEFAULT_DAYS,
              defaultTravelers: ESTIMATE_DEFAULT_TRAVELERS,
              defaultStyle: ESTIMATE_DEFAULT_STYLE,
              today,
              defaultStartDate: addDays(today, ESTIMATE_DEFAULT_START_OFFSET_DAYS),
              currency: money.converts('USD') ? money.currency : 'USD',
              hasGuide: guide !== null,
            }}
            visa={{
              type: rule?.type ?? null,
              helperHref: checklist ? `/${locale}/visa/${country.slug}` : `/${locale}/visa`,
            }}
            save={{
              countryCode: country.code,
              signedIn: !!user,
              labels: {
                ...saveTripLabels(t, t.calculator.saveTrip),
                signInToSave: t.calculator.signInToSave,
              },
            }}
          />

          {travelTipsEnabled() && (
            <CountryTipsBlock
              locale={locale}
              countryCode={country.code}
              slug={country.slug}
              passport={passport}
              userId={user?.id ?? null}
              className="lg:col-span-5"
            />
          )}

          <EsimSection
            t={t}
            locale={locale}
            countryCode={country.code}
            offers={esim}
            className="lg:col-span-5"
          />

          <Suspense
            fallback={
              <InsuranceSkeleton
                labels={{ title: t.insurance.title, disclaimer: t.insurance.disclaimer }}
                className="lg:col-span-5"
              />
            }
          >
            <InsuranceSection
              locale={locale}
              countryCode={country.code}
              startDate={insuranceWindow.startDate}
              endDate={insuranceWindow.endDate}
              travelers={1}
              visaType={rule?.type ?? null}
              currency={user?.currency}
              className="lg:col-span-5"
            />
          </Suspense>

          <Suspense fallback={<ToursSkeleton locale={locale} className="lg:col-span-5" />}>
            <ToursSection
              locale={locale}
              countryCode={country.code}
              currency={user?.currency}
              className="lg:col-span-5"
            />
          </Suspense>
        </div>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}

function Fact({
  icon: Icon,
  label,
  hint,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-3">
      <dt className="contents">
        <span
          aria-hidden
          className="row-span-2 grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600"
        >
          <Icon className="size-5" />
        </span>
        <span className="col-start-2 text-xs font-medium text-ink-500" title={hint}>
          {label}
        </span>
      </dt>
      <dd className="col-start-2 row-start-2 mt-0.5 font-semibold">{children}</dd>
    </div>
  );
}
