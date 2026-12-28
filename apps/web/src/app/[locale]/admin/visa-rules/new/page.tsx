import { format, getMessages, type Locale } from '@travelapp/i18n';
import { PageTitle } from '@/components/admin/ui';
import { VisaRuleForm } from '@/components/admin/visa-rule-form';
import { countryOptions, todayIso } from '@/lib/admin';
import { requireStaff } from '@/lib/auth/session';
import { visaLeadDays } from '@/lib/holidays';

export const dynamic = 'force-dynamic';

export default async function NewVisaRulePage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/visa-rules/new'>) {
  const locale = (await params).locale as Locale;
  // Opened from the review queue: the destination to enter by hand.
  const destination = String((await searchParams).destination ?? '').toUpperCase();
  const user = await requireStaff();
  const t = getMessages(locale);
  return (
    <>
      <PageTitle title={t.admin.form.newRule} />
      <VisaRuleForm
        locale={locale}
        t={t.admin}
        visaTypes={t.visaType}
        visaNames={t.visaList.visaNames}
        countries={await countryOptions(locale)}
        processing={{
          label: t.holidays.admin.processingDays,
          hint: format(t.holidays.admin.processingHint, { days: visaLeadDays() }),
        }}
        initial={{
          passportCountryCode: user.passports[0]?.countryCode ?? 'AZ',
          destinationCode: /^[A-Z]{2}$/.test(destination) ? destination : '',
          type: 'visa_free',
          maxStayDays: '',
          typicalProcessingDays: '',
          notes: '',
          evisaUrl: '',
          sourceUrl: '',
          lastVerifiedAt: todayIso(),
          verifiedBy: user.displayName ?? user.email ?? '',
          altVisas: [],
          altMaxStayDays: '',
          altConditionsAz: '',
          altConditionsEn: '',
          altConditionsRu: '',
          altConditionsTr: '',
        }}
      />
    </>
  );
}
