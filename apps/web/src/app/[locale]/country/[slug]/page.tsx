import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  Banknote,
  CalendarDays,
  FileCheck2,
  Globe,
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
import { ButtonLink } from '@/components/ui/button';
import { InsetRow, InsetValueRow } from '@/components/ui/inset-list';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { CountryToggle } from '@/components/travel-map/map-ui';
import { getPrisma, travelMapRepo } from '@travelapp/db';
import { travelMapEnabled } from '@/lib/travel-map/flag';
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
  // Səyahət xəritəm: signed in, feature on, not the user's own passport country.
  const ownPassport = user?.passports[0]?.countryCode ?? null;
  const mapToggle =
    user && travelMapEnabled() && country.code !== ownPassport
      ? { visited: await travelMapRepo.isVisited(getPrisma(), user.id, country.code) }
      : null;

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
      <main id="main" className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={`/${locale}#destinations`}
          className="-ml-3 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-subhead font-medium text-tint hover:bg-tint-soft"
        >
          <ArrowLeft className="size-4" aria-hidden /> {t.country.backToMap}
        </Link>

        {/* Header: one primary action (Ucuz tarixləri gör); "Ən ucuz vaxt" is a plain link. */}
        <header className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span
              className="grid size-16 shrink-0 place-items-center rounded-group bg-surface text-5xl ring-1 ring-separator"
              aria-hidden
            >
              {country.flag || flagEmoji(country.code)}
            </span>
            <div className="min-w-0">
              <h1 className="text-large-title text-label lg:text-[2.5rem] lg:leading-[3rem]">
                {name}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                {rule ? (
                  <VisaBadge type={rule.type} label={t.visaType[rule.type]} />
                ) : (
                  <span className="rounded-full bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700">
                    {t.country.unknown}
                  </span>
                )}
                {rule?.maxStayDays ? (
                  <span className="text-subhead text-secondary-label">
                    {plural(locale, t.destinations.maxStay, rule.maxStayDays)}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          {airport && (
            <div className="flex shrink-0 flex-col gap-1 sm:items-end">
              <ButtonLink
                size="lg"
                href={fareCalendarPath(locale, {
                  origin: user?.homeAirport ?? 'GYD',
                  destination: airport,
                })}
                className="w-full sm:w-auto"
              >
                <CalendarDays aria-hidden className="size-5" />
                {t.country.cheapDates}
              </ButtonLink>
              {bestTimeEnabled() && (
                <ButtonLink
                  variant="plain"
                  href={bestTimePath(locale, {
                    origin: user?.homeAirport ?? undefined,
                    destination: airport,
                  })}
                >
                  <TrendingDown aria-hidden className="size-4" />
                  {t.bestTime.entry.country}
                </ButtonLink>
              )}
            </div>
          )}
        </header>

        <div className="mt-8 flex flex-col gap-8">
          {/* Entry: the visa facts first, then the official links as rows. */}
          <section aria-labelledby="visa-title">
            <h2 id="visa-title" className="mb-2 px-1 text-title-2 text-label">
              {format(t.country.visaTitle, { passport: passportName })}
            </h2>
            {rule ? (
              <>
                <ul className="divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
                  <InsetValueRow label={t.country.visaType}>
                    <span className="font-semibold text-label">{t.visaType[rule.type]}</span>
                  </InsetValueRow>
                  <InsetValueRow label={t.country.maxStay}>
                    {rule.maxStayDays
                      ? plural(locale, t.destinations.maxStay, rule.maxStayDays)
                      : t.country.unknown}
                  </InsetValueRow>
                  <InsetValueRow label={t.country.yourPassport}>
                    <span aria-hidden>{flagEmoji(passport)}</span> {passportName}
                  </InsetValueRow>
                  {checklist && (
                    <InsetRow
                      href={`/${locale}/visa/${country.slug}`}
                      icon={<FileCheck2 className="size-[1.125rem]" />}
                      title={visaGuide ? t.visaGuide.countryLink : t.visa.countryCta}
                      subtitle={visaGuide ? t.visaGuide.countryLinkText : t.visa.countryCtaText}
                    />
                  )}
                  {rule.evisaUrl && (
                    <InsetRow
                      href={rule.evisaUrl}
                      external
                      icon={<Globe className="size-[1.125rem]" />}
                      title={t.country.evisaButton}
                    />
                  )}
                  <InsetRow
                    href={rule.sourceUrl}
                    external
                    icon={<ShieldCheck className="size-[1.125rem]" />}
                    title={t.country.sourceButton}
                  />
                </ul>

                {rule.altEntry && (
                  <div className="mt-3 rounded-group bg-tint-soft p-4 ring-1 ring-brand-100">
                    <h3 className="text-headline text-label">{t.country.altTitle}</h3>
                    <dl className="mt-2 grid gap-3 text-subhead sm:grid-cols-2">
                      <div>
                        <dt className="text-secondary-label">{t.country.altVisas}</dt>
                        <dd className="mt-0.5 font-medium text-label">
                          {rule.altEntry.visas.map((code) => t.visaList.visaNames[code]).join(', ')}
                        </dd>
                      </div>
                      {rule.altEntry.maxStayDays && (
                        <div>
                          <dt className="text-secondary-label">{t.country.altStay}</dt>
                          <dd className="mt-0.5 font-medium text-label">
                            {plural(locale, t.destinations.maxStay, rule.altEntry.maxStayDays)}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {altConditions(rule.altEntry, locale) && (
                      <p className="mt-2 text-subhead leading-relaxed text-ink-700">
                        {altConditions(rule.altEntry, locale)}
                      </p>
                    )}
                  </div>
                )}

                {rule.notes && (
                  <div className="mt-3 rounded-group bg-surface p-4 text-subhead leading-relaxed text-ink-700 ring-1 ring-separator">
                    <p className="mb-1 text-footnote font-semibold text-secondary-label">
                      {t.country.notes}
                    </p>
                    {rule.notes}
                  </div>
                )}
              </>
            ) : (
              <p className="rounded-group border border-dashed border-ink-200 bg-surface p-6 text-subhead text-secondary-label">
                {format(t.country.noRule, { passport: passportName })}
              </p>
            )}

            {mapToggle && (
              <ul className="mt-3 divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
                <CountryToggle
                  tm={t.travelMap}
                  closeLabel={t.common.close}
                  code={country.code}
                  name={name}
                  initial={mapToggle.visited !== null}
                  days={mapToggle.visited?.days ?? null}
                  daysText={
                    mapToggle.visited?.days
                      ? plural(locale, t.travelMap.stats.daysCount, mapToggle.visited.days)
                      : null
                  }
                />
              </ul>
            )}

            {showPassport && (
              <div className="mt-3">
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
          </section>

          <BudgetCalculator
            locale={locale}
            slug={country.slug}
            collapsible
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

          {/* Guide: compact facts, freevisly tips as plain rows. */}
          <section aria-labelledby="guide-title">
            <h2 id="guide-title" className="mb-2 px-1 text-title-2 text-label">
              {t.country.guideTitle}
            </h2>
            {guide ? (
              <div className="overflow-hidden rounded-group bg-surface ring-1 ring-separator">
                <dl className="grid grid-cols-2 gap-px bg-separator">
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
                  <Fact icon={ShieldCheck} label={t.country.safety}>
                    {format(t.country.safetyValue, { value: guide.safety })}
                  </Fact>
                </dl>
                {guide.tips.length > 0 && (
                  <div className="border-t border-separator px-4 py-3">
                    <h3 className="flex items-center gap-2 text-headline text-label">
                      <Lightbulb className="size-4 text-tint" aria-hidden />{' '}
                      {travelTipsEnabled() ? t.tips.guideTipsLabel : t.country.tips}
                    </h3>
                    <ul className="mt-1 divide-y divide-separator">
                      {guide.tips.map((tip) => (
                        <li key={tip} className="py-2.5 text-subhead text-ink-700">
                          {tip}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="rounded-group border border-dashed border-ink-200 bg-surface p-6 text-subhead text-secondary-label">
                {t.country.noGuide}
              </p>
            )}
          </section>

          {travelTipsEnabled() && (
            <CountryTipsBlock
              locale={locale}
              countryCode={country.code}
              slug={country.slug}
              passport={passport}
              userId={user?.id ?? null}
            />
          )}

          {/* Səfər üçün: partner offers as closed rows; the offers stay in the HTML. */}
          <section aria-labelledby="for-trip-title">
            <h2 id="for-trip-title" className="mb-2 px-1 text-title-2 text-label">
              {t.country.forTrip}
            </h2>
            <ul className="divide-y divide-separator overflow-hidden rounded-group bg-surface ring-1 ring-separator">
              <li>
                <EsimSection
                  t={t}
                  locale={locale}
                  countryCode={country.code}
                  offers={esim}
                  collapsible
                />
              </li>
              <li>
                <Suspense
                  fallback={
                    <InsuranceSkeleton
                      labels={{ title: t.insurance.title, disclaimer: t.insurance.disclaimer }}
                      collapsible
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
                    collapsible
                  />
                </Suspense>
              </li>
              <li>
                <Suspense fallback={<ToursSkeleton locale={locale} collapsible />}>
                  <ToursSection
                    locale={locale}
                    countryCode={country.code}
                    currency={user?.currency}
                    collapsible
                  />
                </Suspense>
              </li>
            </ul>
          </section>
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
    <div className="flex min-h-11 items-start gap-3 bg-surface px-4 py-3 last:odd:col-span-2">
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-tint" />
      <div className="min-w-0">
        <dt className="text-footnote text-secondary-label" title={hint}>
          {label}
        </dt>
        <dd className="text-body font-semibold text-label">{children}</dd>
      </div>
    </div>
  );
}
