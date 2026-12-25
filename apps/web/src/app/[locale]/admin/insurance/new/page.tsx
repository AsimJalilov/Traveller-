import { getMessages, type Locale } from '@travelapp/i18n';
import { InsuranceRequirementForm } from '@/components/admin/insurance-requirement-form';
import { PageTitle } from '@/components/admin/ui';
import { countryOptions, todayIso } from '@/lib/admin';
import { requireStaff } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function NewInsuranceRequirementPage({
  params,
}: PageProps<'/[locale]/admin/insurance/new'>) {
  const locale = (await params).locale as Locale;
  const user = await requireStaff();
  const m = getMessages(locale);
  return (
    <>
      <PageTitle title={m.admin.insurance.newTitle} />
      <InsuranceRequirementForm
        locale={locale}
        t={m.admin}
        visaTypes={m.visaType}
        countries={await countryOptions(locale)}
        initial={{
          isNew: true,
          isDraft: false,
          destinationCode: '',
          required: true,
          minMedicalCover: '',
          coverCurrency: 'EUR',
          appliesTo: ['visa_required'],
          text: { az: '', en: '', ru: '', tr: '' },
          sourceUrl: '',
          lastVerifiedAt: todayIso(),
          verifiedBy: user.displayName ?? user.email ?? '',
        }}
      />
    </>
  );
}
