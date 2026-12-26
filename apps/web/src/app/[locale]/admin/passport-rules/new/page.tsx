import { SUPPORTED_PASSPORTS } from '@travelapp/core';
import { getMessages, type Locale } from '@travelapp/i18n';
import { PassportRuleForm } from '@/components/admin/passport-rule-form';
import { PageTitle } from '@/components/admin/ui';
import { countryOptions, todayIso } from '@/lib/admin';
import { requireStaff } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function NewPassportRulePage({
  params,
}: PageProps<'/[locale]/admin/passport-rules/new'>) {
  const locale = (await params).locale as Locale;
  const user = await requireStaff();
  const m = getMessages(locale);
  const countries = await countryOptions(locale);
  return (
    <>
      <PageTitle title={m.admin.passportRules.newTitle} />
      <PassportRuleForm
        locale={locale}
        t={m.admin}
        countries={countries}
        passports={countries.filter((c) =>
          (SUPPORTED_PASSPORTS as readonly string[]).includes(c.code),
        )}
        initial={{
          id: null,
          isDraft: false,
          passportCountryCode: 'AZ',
          destinationCode: '',
          basis: 'departure',
          extraMonths: '3',
          blankPages: '',
          idCardAccepted: false,
          reviewNote: '',
          sourceUrl: '',
          lastVerifiedAt: todayIso(),
          verifiedBy: user.displayName ?? user.email ?? '',
        }}
      />
    </>
  );
}
