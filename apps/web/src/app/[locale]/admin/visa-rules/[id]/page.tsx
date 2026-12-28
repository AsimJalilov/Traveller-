import { notFound } from 'next/navigation';
import { parseAltEntry } from '@travelapp/core';
import { adminRepo, getPrisma } from '@travelapp/db';
import { format, getMessages, type Locale } from '@travelapp/i18n';
import { PageTitle } from '@/components/admin/ui';
import { VisaRuleForm } from '@/components/admin/visa-rule-form';
import { countryOptions, isoDate } from '@/lib/admin';
import { visaLeadDays } from '@/lib/holidays';

export const dynamic = 'force-dynamic';

export default async function EditVisaRulePage({
  params,
}: PageProps<'/[locale]/admin/visa-rules/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  const rule = await adminRepo.getVisaRule(getPrisma(), id);
  if (!rule) notFound();
  const t = getMessages(locale);
  const alt = parseAltEntry(rule.altEntry);
  return (
    <>
      <PageTitle title={t.admin.form.editRule} />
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
          id: rule.id,
          passportCountryCode: rule.passportCountryCode,
          destinationCode: rule.destinationCode,
          type: rule.type,
          maxStayDays: rule.maxStayDays?.toString() ?? '',
          typicalProcessingDays: rule.typicalProcessingDays?.toString() ?? '',
          notes: rule.notes ?? '',
          evisaUrl: rule.evisaUrl ?? '',
          sourceUrl: rule.sourceUrl,
          lastVerifiedAt: isoDate(rule.lastVerifiedAt),
          verifiedBy: rule.verifiedBy,
          altVisas: alt?.visas ?? [],
          altMaxStayDays: alt?.maxStayDays?.toString() ?? '',
          altConditionsAz: alt?.conditions.az ?? '',
          altConditionsEn: alt?.conditions.en ?? '',
          altConditionsRu: alt?.conditions.ru ?? '',
          altConditionsTr: alt?.conditions.tr ?? '',
        }}
      />
    </>
  );
}
