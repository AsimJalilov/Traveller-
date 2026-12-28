import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMessages, isLocale } from '@travelapp/i18n';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { TipsListPage } from '@/components/tips/tips-list-page';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { parseTipParams, travelTipsEnabled } from '@/lib/travel-tips';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: PageProps<'/[locale]/tips'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) return {};
  const t = getMessages(locale).tips;
  // The cross-country list is not indexed (country tips pages are, from 3 tips).
  return pageMetadata(locale, {
    title: t.title,
    description: t.intro,
    path: '/tips',
    index: false,
  });
}

export default async function TipsPage({ params, searchParams }: PageProps<'/[locale]/tips'>) {
  const { locale } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) notFound();
  const t = getMessages(locale);
  const [user, passport] = await Promise.all([
    getCurrentUser().catch(() => null),
    getViewerPassport(),
  ]);
  const p = parseTipParams(await searchParams);
  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <TipsListPage m={t} locale={locale} user={user} passport={passport} p={p} />
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
