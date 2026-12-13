import { notFound } from 'next/navigation';
import { airlineRepo, getPrisma } from '@travelapp/db';
import { getMessages, type Locale } from '@travelapp/i18n';
import { AirlineForm } from '@/components/admin/airline-form';
import { PageTitle } from '@/components/admin/ui';
import { isoDate } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export default async function EditAirlinePage({
  params,
}: PageProps<'/[locale]/admin/airlines/[carrier]'>) {
  const { locale: l, carrier } = await params;
  const locale = l as Locale;
  const c = await airlineRepo.getAirlineContact(getPrisma(), carrier);
  if (!c) notFound();
  const t = getMessages(locale).admin;
  return (
    <>
      <PageTitle title={t.claims.airlines.editTitle} />
      <AirlineForm
        locale={locale}
        t={t}
        initial={{
          isNew: false,
          carrier: c.carrier,
          name: c.name,
          claimsEmail: c.claimsEmail ?? '',
          claimsUrl: c.claimsUrl ?? '',
          sourceUrl: c.sourceUrl,
          lastVerifiedAt: isoDate(c.lastVerifiedAt),
          verifiedBy: c.verifiedBy,
        }}
      />
    </>
  );
}
