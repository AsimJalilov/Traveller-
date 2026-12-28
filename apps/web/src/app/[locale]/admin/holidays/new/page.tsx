import { getPrisma, holidayRepo, visaGuideRepo } from '@travelapp/db';
import { getMessages, type Locale } from '@travelapp/i18n';
import { HolidayPeriodForm } from '@/components/admin/holiday-period-form';
import { PageTitle } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function NewHolidayPage({
  params,
}: PageProps<'/[locale]/admin/holidays/new'>) {
  const locale = (await params).locale as Locale;
  await requireStaff();
  const h = getMessages(locale).holidays;
  const db = getPrisma();
  const [hosts, published] = await Promise.all([
    visaGuideRepo.sourceHosts(db),
    holidayRepo.publishedPeriods(db),
  ]);
  return (
    <>
      <PageTitle title={h.admin.new} />
      <HolidayPeriodForm
        t={h}
        locale={locale}
        hosts={hosts}
        published={published}
        initial={{
          id: null,
          kind: 'other',
          year: new Date().getUTCFullYear() + 1,
          lunar: false,
          names: { az: '', en: '', ru: '', tr: '' },
          holidayDates: [''],
          transferredRestDates: [],
          workingSaturdays: [],
          sourceUrls: '',
          adminNote: '',
          published: false,
          restStart: null,
          restEnd: null,
        }}
      />
    </>
  );
}
