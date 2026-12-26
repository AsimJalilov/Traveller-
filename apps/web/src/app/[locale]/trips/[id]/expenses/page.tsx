import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMessages, isLocale } from '@travelapp/i18n';
import { LedgerPage } from '@/components/expenses/ledger-page';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/trips/[id]/expenses'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, {
    title: getMessages(locale).expenses.title,
    path: '/trips',
    index: false,
  });
}

/** Trip expense split: members (owner + joined) only; everyone else gets 404. */
export default async function TripExpensesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/trips/[id]/expenses'>) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale, `/trips/${id}/expenses`);
  return (
    <LedgerPage
      locale={locale}
      user={user}
      subject={{ kind: 'trip', id }}
      searchParams={await searchParams}
    />
  );
}
