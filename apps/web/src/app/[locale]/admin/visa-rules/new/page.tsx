import { getMessages, type Locale } from '@travelapp/i18n';
import { PageTitle } from '@/components/admin/ui';
import { VisaRuleForm } from '@/components/admin/visa-rule-form';
import { countryOptions, todayIso } from '@/lib/admin';
import { requireStaff } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function NewVisaRulePage({
  params,
}: PageProps<'/[locale]/admin/visa-rules/new'>) {
  const locale = (await params).locale as Locale;
  const user = await requireStaff();
  const t = getMessages(locale);
  return (
    <>
      <PageTitle title={t.admin.form.newRule} />
      <VisaRuleForm
        locale={locale}
        t={t.admin}
        visaTypes={t.visaType}
        countries={await countryOptions(locale)}
        initial={{
          passportCountryCode: user.passports[0]?.countryCode ?? 'AZ',
          destinationCode: '',
          type: 'visa_free',
          maxStayDays: '',
          notes: '',
          evisaUrl: '',
          sourceUrl: '',
          lastVerifiedAt: todayIso(),
          verifiedBy: user.displayName ?? user.email ?? '',
        }}
      />
    </>
  );
}
