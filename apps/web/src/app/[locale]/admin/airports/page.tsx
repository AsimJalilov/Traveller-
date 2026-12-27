import { Plus } from 'lucide-react';
import { EUROPE_LIST_NOTE, pickLocalized } from '@travelapp/core';
import { airportRepo, getPrisma } from '@travelapp/db';
import { format, getMessages, regionName, type Locale } from '@travelapp/i18n';
import { AirportAdminList, type AdminAirportItem } from '@/components/admin/airport-list';
import { PageTitle, PrimaryLink } from '@/components/admin/ui';
import { bulkAirportsAction } from './actions';

export const dynamic = 'force-dynamic';

/** Admin: airport guide list (~140 rows), search, filters, bulk route check / delete. */
export default async function AdminAirportsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/airports'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const m = getMessages(locale);
  const t = m.admin.airports;
  const rows = await airportRepo.listAirports(getPrisma());
  const items: AdminAirportItem[] = rows.map((r) => ({
    code: r.code,
    cityCode: r.cityCode,
    countryCode: r.countryCode,
    countryName: regionName(locale, r.countryCode),
    name: pickLocalized(r.name, locale) ?? r.code,
    city: pickLocalized(r.city, locale) ?? r.cityCode,
    searchText: [
      r.code,
      r.cityCode,
      ...['az', 'en', 'ru', 'tr'].flatMap((l) => [
        pickLocalized(r.name, l) ?? '',
        pickLocalized(r.city, l) ?? '',
        regionName(l as Locale, r.countryCode),
      ]),
    ].join(' '),
    status: r.status,
    review: r.review,
    hasPublished: r.hasPublished,
    neverVerified: r.neverVerified,
    adminNote: r.adminNote,
    routeCheck: r.routeCheck,
    europeList: !!r.adminNote?.startsWith(EUROPE_LIST_NOTE),
    transportCount: r.transportCount,
    transit: r.transit,
    updatedAt: r.updatedAt.toISOString(),
  }));
  const str = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const toast =
    str('toast') === 'confirmed'
      ? format(t.toastConfirmed, { a: str('a') || '0', b: str('b') || '0' })
      : str('toast') === 'deleted'
        ? format(t.toastDeleted, { a: str('a') || '0', b: str('b') || '0' })
        : null;
  const notDeleted = str('nd')
    .split(',')
    .filter(Boolean)
    .map((x) => {
      const [code = '', reason = '', k = '0'] = x.split(':');
      const why =
        reason === 'published'
          ? t.reasonPublished
          : reason === 'wasPublished'
            ? t.reasonWasPublished
            : format(t.reasonTrips, { k });
      return { code, why };
    });

  return (
    <>
      <PageTitle
        title={t.title}
        action={
          <PrimaryLink href={`/${locale}/admin/airports/new`}>
            <Plus className="size-4" aria-hidden /> {t.add.replace(/^\+\s*/, '')}
          </PrimaryLink>
        }
      />
      <p className="mb-4 max-w-3xl text-sm text-ink-500">{t.intro}</p>
      <AirportAdminList
        locale={locale}
        t={t}
        tg={m.admin.visaGuide}
        items={items}
        action={bulkAirportsAction}
        initial={{ q: str('q'), f: str('f'), sort: str('sort') }}
        toast={toast}
        skipped={str('skipped')}
        notDeleted={notDeleted}
      />
    </>
  );
}
