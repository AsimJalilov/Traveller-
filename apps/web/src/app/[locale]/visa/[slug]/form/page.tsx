import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ExternalLink, UserRound } from 'lucide-react';
import { format, getMessages, isLocale, regionName, type Locale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { FormGuide } from '@/components/visa/form-guide';
import { GuideDisclaimer } from '@/components/visa/guide-content';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { getCountryBySlug } from '@/lib/country';
import { pageMetadata } from '@/lib/seo';
import { getGuideView } from '@/lib/visa-guide';

export const dynamic = 'force-dynamic';

/** Only a published guide with a published form guide has this page; otherwise 404. */
async function load(localeParam: string, slug: string) {
  if (!isLocale(localeParam)) notFound();
  const country = await getCountryBySlug(slug);
  if (!country) notFound();
  const passport = await getViewerPassport();
  const view = await getGuideView(passport, country.code, localeParam);
  if (!view || view === 'error' || !view.form) notFound();
  return { locale: localeParam as Locale, country, view, form: view.form };
}

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/visa/[slug]/form'>): Promise<Metadata> {
  const { locale: l, slug } = await params;
  const { locale, country, form } = await load(l, slug);
  const t = getMessages(locale).visaGuide;
  return pageMetadata(locale, {
    title: `${format(t.form.title, { form: form.name })} — ${regionName(locale, country.code)}`,
    description: format(t.metaDescription, { country: regionName(locale, country.code) }),
    path: `/visa/${country.slug}/form`,
    index: !form.illustrative,
  });
}

export default async function VisaFormGuidePage({
  params,
}: PageProps<'/[locale]/visa/[slug]/form'>) {
  const { locale: l, slug } = await params;
  const { locale, country, view, form } = await load(l, slug);
  const user = await getCurrentUser().catch(() => null);
  const t = getMessages(locale);
  const g = t.visaGuide;

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/visa/${country.slug}#form`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-white hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {g.form.back}
        </Link>
        <header className="mt-4 rounded-[1.75rem] bg-white p-6 shadow-soft ring-1 ring-ink-100 sm:p-8">
          <p className="text-sm font-semibold text-ink-500">
            {country.flag} {regionName(locale, country.code)} · {g.kindTourist}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {format(g.form.title, { form: form.name })}
          </h1>
          {form.intro && <p className="mt-3 text-sm leading-relaxed text-ink-700">{form.intro}</p>}
          <p className="mt-4 flex items-start gap-2 rounded-xl border-2 border-dashed border-ink-300 bg-ink-50 p-3 text-sm text-ink-700">
            <UserRound className="mt-0.5 size-4 shrink-0" aria-hidden />
            {g.samplePerson}
          </p>
          <p className="mt-3 text-sm text-ink-500">{g.form.noCopy}</p>
          {form.officialFormUrl && (
            <a
              href={form.officialFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${g.officialForm} (${g.opensNewTab})`}
              className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
            >
              {g.officialForm} <ExternalLink className="size-4" aria-hidden />
            </a>
          )}
          <GuideDisclaimer
            t={g}
            sourceUrl={form.sourceUrl}
            illustrative={form.illustrative || view.guide.illustrative}
          />
        </header>
        <FormGuide t={g} fields={form.fields} sections={form.sections} />
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
