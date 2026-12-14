import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CalendarClock,
  ExternalLink,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { flagEmoji, getFreshness } from '@travelapp/core';
import {
  format,
  formatDate,
  getMessages,
  isLocale,
  regionName,
  type Locale,
} from '@travelapp/i18n';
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

export const dynamic = 'force-dynamic';

async function load(localeParam: string, slug: string) {
  if (!isLocale(localeParam)) notFound();
  const country = await getCountryBySlug(slug);
  if (!country) notFound();
  const [passport, user] = await Promise.all([
    getViewerPassport(),
    getCurrentUser().catch(() => null),
  ]);
  const [checklist, rule] = await Promise.all([
    getChecklistView(passport, country.code, localeParam, user?.id ?? null),
    getVisaRule(passport, country.code),
  ]);
  return { locale: localeParam as Locale, country, passport, user, checklist, rule };
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/visa/[slug]'>): Promise<Metadata> {
  const { locale: l, slug } = await params;
  const { locale, country, passport, checklist, rule } = await load(l, slug);
  const t = getMessages(locale).visa;
  const name = regionName(locale, country.code);
  return pageMetadata(locale, {
    title: format(rule?.type === 'visa_free' ? t.entryTitle : t.metaTitle, { country: name }),
    description: format(t.metaDescription, {
      country: name,
      passport: regionName(locale, passport),
    }),
    path: `/visa/${country.slug}`,
    index: !!checklist,
  });
}

export default async function VisaChecklistPage({
  params,
  searchParams,
}: PageProps<'/[locale]/visa/[slug]'>) {
  const { locale: l, slug } = await params;
  const sp = await searchParams;
  const { locale, country, passport, user, checklist, rule } = await load(l, slug);
  // Visa-free: only the border documents matter; appointments and slot reports do not apply.
  const noVisa = rule?.type === 'visa_free';
  const plan = user ? await billingRepo.entitlements(getPrisma(), user.id) : FREE;
  const t = getMessages(locale);
  const v = t.visa;
  const name = regionName(locale, country.code);
  const passportName = regionName(locale, passport);
  const stale = checklist
    ? getFreshness(checklist.lastVerifiedAt).status === 'needs_review'
    : false;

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
              {format(noVisa ? v.entryTitle : v.metaTitle, { country: name })}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {rule && <VisaBadge type={rule.type} label={t.visaType[rule.type]} />}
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

        {!checklist ? (
          <p className="mt-6 rounded-[1.75rem] border border-dashed border-ink-200 bg-white p-10 text-center text-ink-500">
            {v.indexEmpty}
          </p>
        ) : (
          <>
            {stale && (
              <p
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-900 ring-1 ring-amber-200"
              >
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
                {v.staleWarning}
              </p>
            )}

            <div className="mt-6 grid gap-6 lg:grid-cols-5">
              <div className="space-y-6 lg:col-span-3">
                <section
                  aria-labelledby="docs-title"
                  className="rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8"
                >
                  <h2 id="docs-title" className="text-lg font-bold">
                    {v.checklistTitle}
                  </h2>
                  {checklist.intro && (
                    <p className="mt-2 text-sm text-ink-500">{checklist.intro}</p>
                  )}
                  <div className="mt-5">
                    <Checklist
                      locale={locale}
                      t={v}
                      checklistId={checklist.id}
                      items={checklist.items}
                      initialChecked={checklist.checked}
                      signedIn={!!user}
                      signInHref={`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/visa/${country.slug}`)}`}
                    />
                  </div>
                </section>
                <VisaAssistantCard
                  locale={locale}
                  t={t.assistant}
                  destination={country.code}
                  signedIn={!!user}
                  signInHref={`/${locale}/sign-in?next=${encodeURIComponent(`/${locale}/visa/${country.slug}#assistant`)}`}
                  dailyLimit={plan.assistantPerDay}
                />
              </div>

              <div className="space-y-6 lg:col-span-2">
                {!noVisa && (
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
                  <a
                    href={checklist.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
                  >
                    {v.source} <ExternalLink className="size-4" aria-hidden />
                  </a>
                  <p
                    className={`mt-4 flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
                      stale
                        ? 'bg-amber-50 text-amber-700 ring-amber-200'
                        : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    }`}
                  >
                    {stale ? (
                      <AlertTriangle className="size-3.5" aria-hidden />
                    ) : (
                      <ShieldCheck className="size-3.5" aria-hidden />
                    )}
                    {format(v.lastVerified, { date: formatDate(locale, checklist.lastVerifiedAt) })}
                  </p>
                  <p className="mt-4 flex gap-2 text-xs leading-relaxed text-ink-500">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {v.disclaimer}
                  </p>
                </section>
                {!noVisa && (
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
          </>
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
