import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMessages, isLocale } from '@travelapp/i18n';
import { JoinByCode } from '@/components/expenses/join';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/expenses/join'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, {
    title: getMessages(locale).expenses.join.codeTitle,
    path: '/expenses/join',
    index: false,
  });
}

export default async function JoinByCodePage({ params }: PageProps<'/[locale]/expenses/join'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale, '/expenses/join');
  const t = getMessages(locale);
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-xl px-4 py-8 sm:px-6 sm:py-12">
        <JoinByCode locale={locale} t={t.expenses} declineHref={`/${locale}/trips`} />
      </main>
      <SiteFooter locale={locale} t={t} />
    </>
  );
}
