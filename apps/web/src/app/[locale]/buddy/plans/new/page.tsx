import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { isBuddyVerified } from '@travelapp/core/buddy';
import { buddyRepo, getPrisma } from '@travelapp/db';
import { getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { PlanForm } from '@/components/buddy/plan-form';
import { SafetyNote } from '@/components/buddy/plan-ui';
import { ReadinessBanner } from '@/components/buddy/readiness';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { countryOptions, todayIso } from '@/lib/admin';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/buddy/plans/new'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).buddy;
  return pageMetadata(locale, { title: t.form.title, path: '/buddy/plans/new', index: false });
}

export default async function NewPlanPage({ params }: PageProps<'/[locale]/buddy/plans/new'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const user = await requireUser(locale, '/buddy/plans/new');
  const t = getMessages(locale);
  const b = t.buddy;
  const facts = await buddyRepo.trustFacts(getPrisma(), user.id);
  const verified = isBuddyVerified(facts);
  const hasName = !!user.displayName?.trim();

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/buddy`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {b.detail.back}
        </Link>
        <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">{b.form.title}</h1>
        <div className="mt-5 space-y-4">
          <ReadinessBanner
            locale={locale}
            t={b}
            verified={verified}
            hasName={hasName}
            suspended={facts.suspended}
          />
          <SafetyNote t={b} />
        </div>
        {verified && hasName && (
          <PlanForm
            locale={locale}
            t={b}
            countries={await countryOptions(locale)}
            today={todayIso()}
          />
        )}
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
