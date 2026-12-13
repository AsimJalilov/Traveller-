import { getMessages, type Locale } from '@travelapp/i18n';
import { AirlineForm } from '@/components/admin/airline-form';
import { PageTitle } from '@/components/admin/ui';
import { todayIso } from '@/lib/admin';
import { getCurrentUser } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function NewAirlinePage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/airlines/new'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const t = getMessages(locale).admin;
  const user = await getCurrentUser();
  const carrier = typeof sp.carrier === 'string' ? sp.carrier.toUpperCase().slice(0, 2) : '';
  return (
    <>
      <PageTitle title={t.claims.airlines.newTitle} />
      <AirlineForm
        locale={locale}
        t={t}
        initial={{
          isNew: true,
          carrier,
          name: '',
          claimsEmail: '',
          claimsUrl: '',
          sourceUrl: '',
          lastVerifiedAt: todayIso(),
          verifiedBy: user?.displayName ?? user?.email ?? '',
        }}
      />
    </>
  );
}
