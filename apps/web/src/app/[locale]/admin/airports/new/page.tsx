import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getMessages, type Locale } from '@travelapp/i18n';
import { AirportEditor } from '@/components/admin/airport-editor';
import { PageTitle } from '@/components/admin/ui';
import { saveAirportAction } from '../actions';

export const dynamic = 'force-dynamic';

const empty = { az: '', en: '', ru: '', tr: '' };

/** Admin: add an airport by hand (no AZAL route check; a hidden draft until published). */
export default async function NewAirportPage({
  params,
}: PageProps<'/[locale]/admin/airports/new'>) {
  const locale = (await params).locale as Locale;
  const t = getMessages(locale).admin.airports;
  return (
    <>
      <Link
        href={`/${locale}/admin/airports`}
        className="-ml-3 mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-surface"
      >
        <ArrowLeft aria-hidden className="size-4" /> {t.back}
      </Link>
      <PageTitle title={t.newTitle} />
      <AirportEditor
        t={t}
        locale={locale}
        action={saveAirportAction}
        isNew
        problems={[]}
        publishDisabled
        initial={{
          code: '',
          cityCode: '',
          countryCode: '',
          timeZone: '',
          officialUrl: '',
          sourceUrl: '',
          adminNote: '',
          name: { ...empty },
          city: { ...empty },
          terminals: { ...empty },
          cityNote: { ...empty },
          transport: [],
        }}
      />
    </>
  );
}
