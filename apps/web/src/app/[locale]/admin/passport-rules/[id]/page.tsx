import { notFound } from 'next/navigation';
import { PASSPORT_RULE_DRAFT, SUPPORTED_PASSPORTS } from '@travelapp/core';
import { getPrisma, passportRepo } from '@travelapp/db';
import { getMessages, type Locale } from '@travelapp/i18n';
import { PassportRuleForm } from '@/components/admin/passport-rule-form';
import { PageTitle } from '@/components/admin/ui';
import { countryOptions, isoDate, todayIso } from '@/lib/admin';
import { requireStaff } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function EditPassportRulePage({
  params,
}: PageProps<'/[locale]/admin/passport-rules/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  const user = await requireStaff();
  const r = await passportRepo.getRule(getPrisma(), id);
  if (!r) notFound();
  const m = getMessages(locale);
  const draft = r.verifiedBy === PASSPORT_RULE_DRAFT;
  const countries = await countryOptions(locale);
  return (
    <>
      <PageTitle title={m.admin.passportRules.editTitle} />
      <PassportRuleForm
        locale={locale}
        t={m.admin}
        countries={countries}
        passports={countries.filter((c) =>
          (SUPPORTED_PASSPORTS as readonly string[]).includes(c.code),
        )}
        initial={{
          id: r.id,
          isDraft: draft,
          passportCountryCode: r.passportCountryCode,
          destinationCode: r.destinationCode,
          basis: r.basis,
          extraMonths: String(r.extraMonths),
          blankPages: r.blankPages === null ? '' : String(r.blankPages),
          idCardAccepted: r.idCardAccepted,
          reviewNote: r.reviewNote ?? '',
          sourceUrl: r.sourceUrl,
          // A draft is verified by saving it under the admin's name today.
          lastVerifiedAt: draft ? todayIso() : isoDate(r.lastVerifiedAt),
          verifiedBy: draft ? (user.displayName ?? user.email ?? '') : r.verifiedBy,
        }}
      />
    </>
  );
}
