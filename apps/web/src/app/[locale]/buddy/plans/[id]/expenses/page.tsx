import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getMessages, isLocale } from '@travelapp/i18n';
import { LedgerPage } from '@/components/expenses/ledger-page';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/buddy/plans/[id]/expenses'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, {
    title: getMessages(locale).expenses.title,
    path: '/buddy',
    index: false,
  });
}

/** Buddy plan expense split: the plan owner and joined members; everyone else gets 404. */
export default async function PlanExpensesPage({
  params,
  searchParams,
}: PageProps<'/[locale]/buddy/plans/[id]/expenses'>) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  const user = await requireUser(locale, `/buddy/plans/${id}/expenses`);
  return (
    <LedgerPage
      locale={locale}
      user={user}
      subject={{ kind: 'plan', id }}
      searchParams={await searchParams}
    />
  );
}
