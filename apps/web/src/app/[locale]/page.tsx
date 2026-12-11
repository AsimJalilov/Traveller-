import { notFound } from 'next/navigation';
import { getMessages, isLocale } from '@travelapp/i18n';
import { DestinationGrid } from '@/components/destination-grid';
import { Features } from '@/components/features';
import { Hero } from '@/components/hero';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getEasyDestinations } from '@/lib/destinations';

export const dynamic = 'force-dynamic';

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale);

  // Passport selector arrives with auth (Phase 1, step 2). Default: Azerbaijan.
  const destinations = await getEasyDestinations('AZ', locale);
  const stats = {
    visaFree:
      destinations?.filter((d) => d.type === 'visa_free' || d.type === 'visa_on_arrival').length ??
      0,
    easy: destinations?.filter((d) => d.type === 'evisa' || d.type === 'eta').length ?? 0,
  };

  return (
    <>
      <SiteHeader locale={locale} t={t} />
      <main>
        <Hero
          t={t}
          stats={stats}
          passportName={new Intl.DisplayNames([locale], { type: 'region' }).of('AZ') ?? 'AZ'}
        />
        <DestinationGrid t={t} items={destinations} />
        <Features t={t} />
      </main>
      <SiteFooter t={t} />
    </>
  );
}
