import { notFound } from 'next/navigation';
import { adminRepo, getPrisma } from '@travelapp/db';
import { getMessages, type Locale } from '@travelapp/i18n';
import { PageTitle } from '@/components/admin/ui';
import { VisaRuleForm } from '@/components/admin/visa-rule-form';
import { countryOptions, isoDate } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export default async function EditVisaRulePage({
  params,
}: PageProps<'/[locale]/admin/visa-rules/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  const rule = await adminRepo.getVisaRule(getPrisma(), id);
  if (!rule) notFound();
  const t = getMessages(locale);
  return (
    <>
      <PageTitle title={t.admin.form.editRule} />
      <VisaRuleForm
        locale={locale}
        t={t.admin}
        visaTypes={t.visaType}
        countries={await countryOptions(locale)}
        initial={{
          id: rule.id,
          passportCountryCode: rule.passportCountryCode,
          destinationCode: rule.destinationCode,
          type: rule.type,
          maxStayDays: rule.maxStayDays?.toString() ?? '',
          notes: rule.notes ?? '',
          evisaUrl: rule.evisaUrl ?? '',
          sourceUrl: rule.sourceUrl,
          lastVerifiedAt: isoDate(rule.lastVerifiedAt),
          verifiedBy: rule.verifiedBy,
        }}
      />
    </>
  );
}
