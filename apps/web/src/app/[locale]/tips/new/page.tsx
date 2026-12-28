import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMessages, isLocale } from '@travelapp/i18n';
import { TipFormPage } from '@/components/tips/form-page';
import { getCurrentUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { travelTipsEnabled } from '@/lib/travel-tips';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/tips/new'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) return {};
  const t = getMessages(locale).tips;
  return pageMetadata(locale, { title: t.form.title, path: '/tips/new', index: false });
}

export default async function NewTipPage({
  params,
  searchParams,
}: PageProps<'/[locale]/tips/new'>) {
  const { locale } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) notFound();
  const sp = await searchParams;
  const country = typeof sp.country === 'string' && /^[A-Z]{2}$/.test(sp.country) ? sp.country : '';
  const here = `/${locale}/tips/new${country ? `?country=${country}` : ''}`;
  const user = await getCurrentUser().catch(() => null);
  return (
    <TipFormPage
      m={getMessages(locale)}
      locale={locale}
      user={user}
      here={here}
      initial={{
        countryCode: country,
        city: '',
        category: '',
        title: '',
        body: '',
        visitedMonth: '',
        language: locale,
      }}
    />
  );
}
