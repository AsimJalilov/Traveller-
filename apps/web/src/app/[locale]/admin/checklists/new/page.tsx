import { getMessages, type Locale } from '@travelapp/i18n';
import { ChecklistForm } from '@/components/admin/checklist-form';
import { PageTitle } from '@/components/admin/ui';
import { countryOptions, todayIso } from '@/lib/admin';
import { getCurrentUser } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

const blank = () => ({ az: '', en: '', ru: '', tr: '' });

export default async function NewChecklistPage({
  params,
}: PageProps<'/[locale]/admin/checklists/new'>) {
  const locale = (await params).locale as Locale;
  const t = getMessages(locale).admin;
  const user = await getCurrentUser();
  return (
    <>
      <PageTitle title={t.form.newChecklist} />
      <ChecklistForm
        locale={locale}
        t={t}
        countries={await countryOptions(locale)}
        initial={{
          id: null,
          passportCountryCode: 'AZ',
          destinationCode: '',
          intro: blank(),
          sourceUrl: '',
          appointmentUrl: '',
          appointmentProvider: '',
          waitlist: blank(),
          lastVerifiedAt: todayIso(),
          verifiedBy: user?.displayName ?? user?.email ?? '',
          items: [{ label: blank(), description: blank(), required: true }],
        }}
      />
    </>
  );
}
