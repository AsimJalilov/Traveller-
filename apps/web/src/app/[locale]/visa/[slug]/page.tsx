import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, BellRing, CalendarClock, ExternalLink, Info } from 'lucide-react';
import { MAX_ACTIVE_VISA_APPLICATIONS, flagEmoji } from '@travelapp/core';
import { format, getMessages, isLocale, regionName, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { VisaBadge } from '@/components/visa-badge';
import { Checklist } from '@/components/visa/checklist';
import { SlotsSection } from '@/components/visa/slots-section';
import { VisaAssistantCard } from '@/components/visa/assistant';
import { FREE } from '@travelapp/core/billing';
import { billingRepo, getPrisma } from '@travelapp/db';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { getChecklistView } from '@/lib/checklist';
import { getCountryBySlug } from '@/lib/country';
import { pageMetadata } from '@/lib/seo';
import { getVisaRule } from '@/lib/visa';
import { GuideSection } from '@/components/visa/guide-section';
import {
  GuideDisclaimer,
  GuideError,
  GuideDocuments,
  GuideFees,
  GuideFormSummary,
  GuideIndex,
  GuideMistakes,
  GuidePreparing,
  GuideSteps,
} from '@/components/visa/guide-content';
import { TrackerCard } from '@/components/visa/tracker-card';
import { getGuideView, getSharedChecklistView, guidePlanned, trackerFor } from '@/lib/visa-guide';

export const dynamic = 'force-dynamic';

async function load(localeParam: string, slug: string) {
  if (!isLocale(localeParam)) notFound();
  const country = await getCountryBySlug(slug);
  if (!country) notFound();
  const [passport, user] = await Promise.all([
    getViewerPassport(),
    getCurrentUser().catch(() => null),
  ]);
  const [checklist, rule, guide, shared] = await Promise.all([
    getChecklistView(passport, country.code, localeParam, user?.id ?? null),
    getVisaRule(passport, country.code),
    getGuideView(passport, country.code, localeParam),
    getSharedChecklistView(passport, country.code, localeParam, user?.id ?? null),
  ]);
  return {
    locale: localeParam as Locale,
    country,
    passport,
    user,
    checklist,
    rule,
    guide: guide === 'error' ? null : guide,
    guideError: guide === 'error',
    shared,
  };
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/visa/[slug]'>): Promise<Metadata> {
  const { locale: l, slug } = await params;
  const { locale, country, passport, checklist, rule, guide } = await load(l, slug);
  const m = getMessages(locale);
  const t = m.visa;
  const name = regionName(locale, country.code);
  return pageMetadata(locale, {
    title: guide
      ? format(m.visaGuide.title, { country: name })
      : format(rule?.type === 'visa_free' ? t.entryTitle : t.metaTitle, { country: name }),
    description: guide
      ? format(m.visaGuide.metaDescription, { country: name })
      : format(t.metaDescription, {
          country: name,
          passport: regionName(locale, passport),
        }),
    path: `/visa/${country.slug}`,
    index: !!checklist || !!guide,
  });
}

export default async function VisaChecklistPage({
  params,
  searchParams,
}: PageProps<'/[locale]/visa/[slug]'>) {
  const { locale: l, slug } = await params;
  const sp = await searchParams;
  const { locale, country, passport, user, checklist, rule, guide, guideError, shared } =
    await load(l, slug);
  // Visa-free: only the border documents matter; appointments and slot reports do not apply.
  const noVisa = rule?.type === 'visa_free';
  const plan = user ? await billingRepo.entitlements(getPrisma(), user.id) : FREE;
  const t = getMessages(locale);
  const v = t.visa;
  const name = regionName(locale, country.code);
  const passportName = regionName(locale, passport);
  const g = t.visaGuide;
  const merged = guide?.guide ?? null;
  // Published guide documents replace the checklist in "Sənədlər" (read-only, with sources).
  const guideDocs = !!merged && merged.documents.length > 0;
  const planned = !guide && !noVisa ? await guidePlanned(passport, country.code) : null;
  const tracker = user && !noVisa ? await trackerFor(user.id, country.code) : null;
  const here = `/${locale}/visa/${country.slug}`;
  const signInHref = (hash = '') =>
    `/${locale}/sign-in?next=${encodeURIComponent(`${here}${hash}`)}`;
  const index = [
    ...(!noVisa ? [{ id: 'tracker', label: g.sections.tracker }] : []),
    ...(checklist || shared || merged ? [{ id: 'documents', label: g.sections.documents }] : []),
    ...(merged?.steps.length ? [{ id: 'steps', label: g.sections.steps }] : []),
    ...(guide?.form ? [{ id: 'form', label: g.sections.form }] : []),
    ...(merged?.mistakes.length ? [{ id: 'mistakes', label: g.sections.mistakes }] : []),
    ...(merged?.fees.length ? [{ id: 'fees', label: g.sections.fees }] : []),
  ];
  const appointmentUrl = checklist?.appointmentUrl ?? merged?.officialApplyUrl ?? null;

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/visa`}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-ink-500 hover:bg-white hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {v.backToList}
        </Link>

        <header className="mt-4 flex flex-col gap-5 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:flex-row sm:items-center sm:p-8">
          <span
            className="grid size-20 shrink-0 place-items-center rounded-3xl bg-ink-50 text-5xl"
            aria-hidden
          >
            {country.flag || flagEmoji(country.code)}
          </span>
          <div className="flex-1">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {merged
                ? format(g.title, { country: name })
                : format(noVisa ? v.entryTitle : v.metaTitle, { country: name })}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {rule && <VisaBadge type={rule.type} label={t.visaType[rule.type]} />}
              {merged && (
                <span className="rounded-full bg-ink-50 px-2.5 py-0.5 text-xs font-semibold text-ink-700 ring-1 ring-ink-200">
                  {g.kindTourist}
                </span>
              )}
              <span className="text-sm text-ink-500">
                {t.country.yourPassport}: {flagEmoji(passport)} {passportName}
              </span>
              <Link
                href={`/${locale}/country/${country.slug}`}
                className="text-sm font-medium text-brand-600 hover:underline"
              >
                {t.country.details}
              </Link>
            </div>
          </div>
        </header>

        {merged && (
          <GuideDisclaimer
            t={g}
            sourceUrl={merged.sources[0] ?? null}
            illustrative={merged.illustrative}
          />
        )}
        {guideError && <GuideError t={g} />}
        {planned && (
          <GuidePreparing
            t={g}
            officialUrl={planned.officialUrl}
            withList={!!(checklist || shared)}
          />
        )}
        {merged && <GuideIndex t={g} items={index} variant="chips" />}

        {!checklist && !shared && !merged && !planned && !tracker?.application ? (
          <p className="mt-6 rounded-[1.75rem] border border-dashed border-ink-200 bg-white p-10 text-center text-ink-500">
            {v.indexEmpty}
          </p>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <div className="space-y-6 lg:col-span-3">
              {!noVisa && (
                <TrackerCard
                  t={g}
                  destinationCode={country.code}
                  initial={tracker?.application ?? null}
                  activeCount={tracker?.active ?? 0}
                  maxActive={MAX_ACTIVE_VISA_APPLICATIONS}
                  signedIn={!!user}
                  signInHref={signInHref('#tracker')}
                  listHref={`/${locale}/visa#applications`}
                  appointmentUrl={appointmentUrl}
                />
              )}

              {(checklist || shared || merged) && (
                <section
                  aria-labelledby="documents-title"
                  id="documents"
                  className="scroll-mt-24 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
                >
                  <h2 id="documents-title" className="text-lg font-bold">
                    {g.sections.documents}
                  </h2>
                  {guideDocs && merged && (
                    <GuideDocuments
                      t={g}
                      optionalLabel={v.optional}
                      extrasTitle={format(g.countryExtras, { country: name })}
                      guide={merged}
                    />
                  )}
                  {!guideDocs && !checklist && !shared && merged && (
                    <GuidePreparing
                      t={g}
                      text={g.documentsPreparing}
                      officialUrl={merged.officialApplyUrl ?? merged.sources[0] ?? null}
                    />
                  )}
                  {!guideDocs && shared && (
                    <div className="mt-5">
                      {shared.intro && <p className="mb-3 text-sm text-ink-500">{shared.intro}</p>}
                      <Checklist
                        locale={locale}
                        t={v}
                        checklistId={shared.id}
                        items={shared.items}
                        initialChecked={shared.checked}
                        signedIn={!!user}
                        signInHref={signInHref()}
                      />
                    </div>
                  )}
                  {!guideDocs && checklist && (
                    <div className="mt-5">
                      {shared && (
                        <h3 className="mb-2 text-base font-semibold">
                          {format(g.countryExtras, { country: name })}
                        </h3>
                      )}
                      {checklist.intro && (
                        <p className="mb-3 text-sm text-ink-500">{checklist.intro}</p>
                      )}
                      <Checklist
                        locale={locale}
                        t={v}
                        checklistId={checklist.id}
                        items={checklist.items}
                        initialChecked={checklist.checked}
                        signedIn={!!user}
                        signInHref={signInHref()}
                      />
                    </div>
                  )}
                </section>
              )}

              {merged && merged.steps.length > 0 && (
                <GuideSection id="steps" title={g.sections.steps} defaultOpen>
                  {merged.intro && (
                    <p className="mb-4 text-sm leading-relaxed text-ink-700">{merged.intro}</p>
                  )}
                  <GuideSteps t={g} guide={merged} />
                  {merged.officialApplyUrl && (
                    <a
                      href={merged.officialApplyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${g.officialApply} (${g.opensNewTab})`}
                      className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
                    >
                      {g.officialApply} <ExternalLink className="size-4" aria-hidden />
                    </a>
                  )}
                </GuideSection>
              )}
              {guide?.form && (
                <GuideSection id="form" title={g.sections.form} defaultOpen={false}>
                  <GuideFormSummary
                    t={g}
                    locale={locale}
                    name={guide.form.name}
                    fieldCount={guide.form.fields.length}
                    href={`${here}/form`}
                    officialFormUrl={guide.form.officialFormUrl}
                  />
                </GuideSection>
              )}
              {merged && merged.mistakes.length > 0 && (
                <GuideSection id="mistakes" title={g.sections.mistakes} defaultOpen={false}>
                  <GuideMistakes t={g} guide={merged} />
                </GuideSection>
              )}
              {merged && merged.fees.length > 0 && (
                <GuideSection id="fees" title={g.sections.fees} defaultOpen={false}>
                  <GuideFees t={g} locale={locale} guide={merged} />
                </GuideSection>
              )}

              <VisaAssistantCard
                locale={locale}
                t={t.assistant}
                destination={country.code}
                signedIn={!!user}
                signInHref={signInHref('#assistant')}
                dailyLimit={plan.assistantPerDay}
              />
            </div>

            <div className="space-y-6 lg:col-span-2">
              {merged && <GuideIndex t={g} items={index} variant="side" />}
              {!noVisa && checklist && (
                <section
                  aria-labelledby="appt-title"
                  className="rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-7"
                >
                  <h2 id="appt-title" className="flex items-center gap-2 text-lg font-bold">
                    <CalendarClock className="size-5 text-brand-600" aria-hidden />
                    {v.appointmentTitle}
                  </h2>
                  <p className="mt-2 text-sm text-ink-500">{v.appointmentText}</p>
                  {checklist.appointmentUrl ? (
                    <a
                      href={checklist.appointmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                      {checklist.appointmentProvider
                        ? format(v.appointmentButton, { provider: checklist.appointmentProvider })
                        : v.appointmentButtonGeneric}
                      <ExternalLink className="size-4" aria-hidden />
                    </a>
                  ) : (
                    <p className="mt-4 rounded-xl bg-ink-50 p-3 text-sm text-ink-500">
                      {v.appointmentNone}
                    </p>
                  )}

                  {checklist.waitlistInfo && (
                    <div className="mt-5 rounded-2xl bg-amber-50/60 p-4">
                      <h3 className="text-sm font-semibold">{v.waitlistTitle}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line text-ink-700">
                        {checklist.waitlistInfo}
                      </p>
                    </div>
                  )}

                  <div className="mt-5 flex gap-3 rounded-2xl bg-brand-50 p-4">
                    <BellRing className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
                    <div>
                      <h3 className="text-sm font-semibold">{v.remindTitle}</h3>
                      <p className="mt-1 text-sm text-ink-500">{v.remindText}</p>
                      <Link
                        href={`/${locale}/reminders?destination=${country.code}#new`}
                        className="mt-3 inline-flex items-center rounded-lg bg-white px-3 py-2 text-sm font-semibold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
                      >
                        {v.remindCta}
                      </Link>
                    </div>
                  </div>
                </section>
              )}

              <section className="rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-7">
                <ul className="flex flex-wrap gap-2">
                  {[...new Set([checklist?.sourceUrl, ...(merged?.sources ?? [])])]
                    .filter((u): u is string => !!u)
                    .map((u) => (
                      <li key={u}>
                        <a
                          href={u}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
                        >
                          {v.source} <ExternalLink className="size-4" aria-hidden />
                        </a>
                      </li>
                    ))}
                </ul>
                <p className="mt-4 flex gap-2 text-xs leading-relaxed text-ink-500">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {v.disclaimer}
                </p>
              </section>
              {!noVisa && checklist && (
                <SlotsSection
                  locale={locale}
                  t={t}
                  slug={country.slug}
                  passport={passport}
                  destination={country.code}
                  userId={user?.id ?? null}
                  status={typeof sp.slots === 'string' ? sp.slots : undefined}
                />
              )}
            </div>
          </div>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
