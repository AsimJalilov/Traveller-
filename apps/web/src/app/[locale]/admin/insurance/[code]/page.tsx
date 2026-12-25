import { notFound } from 'next/navigation';
import { INSURANCE_REQUIREMENT_DRAFT } from '@travelapp/core';
import { getPrisma, insuranceRepo } from '@travelapp/db';
import { getMessages, type Locale } from '@travelapp/i18n';
import { InsuranceRequirementForm } from '@/components/admin/insurance-requirement-form';
import { PageTitle } from '@/components/admin/ui';
import { countryOptions, isoDate, todayIso, toL10n } from '@/lib/admin';
import { requireStaff } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function EditInsuranceRequirementPage({
  params,
}: PageProps<'/[locale]/admin/insurance/[code]'>) {
  const { locale: l, code } = await params;
  const locale = l as Locale;
  const user = await requireStaff();
  const r = await insuranceRepo.getRequirement(getPrisma(), code);
  if (!r) notFound();
  const m = getMessages(locale);
  const draft = r.verifiedBy === INSURANCE_REQUIREMENT_DRAFT;
  return (
    <>
      <PageTitle title={m.admin.insurance.editTitle} />
      <InsuranceRequirementForm
        locale={locale}
        t={m.admin}
        visaTypes={m.visaType}
        countries={await countryOptions(locale)}
        initial={{
          isNew: false,
          isDraft: draft,
          destinationCode: r.destinationCode,
          required: r.required,
          minMedicalCover: String(r.minMedicalCover),
          coverCurrency: r.coverCurrency,
          appliesTo: r.appliesTo,
          text: toL10n(r.text),
          sourceUrl: r.sourceUrl,
          // A draft is verified by saving it under the admin's name today.
          lastVerifiedAt: draft ? todayIso() : isoDate(r.lastVerifiedAt),
          verifiedBy: draft ? (user.displayName ?? user.email ?? '') : r.verifiedBy,
        }}
      />
    </>
  );
}
