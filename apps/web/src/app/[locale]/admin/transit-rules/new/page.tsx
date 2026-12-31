import { SUPPORTED_PASSPORTS } from '@travelapp/core';
import { getMessages, languageName, regionName, type Locale } from '@travelapp/i18n';
import { TransitRuleEditor } from '@/components/admin/transit-rule-editor';
import { PageTitle } from '@/components/admin/ui';
import { requireStaff } from '@/lib/auth/session';
import { emptyRule } from '../helpers';

export const dynamic = 'force-dynamic';

export default async function NewTransitRulePage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/transit-rules/new'>) {
  const locale = (await params).locale as Locale;
  await requireStaff();
  const sp = await searchParams;
  const m = getMessages(locale);
  const passport =
    typeof sp.passport === 'string' && /^[A-Z]{2}$/.test(sp.passport) ? sp.passport : 'AZ';
  const airport =
    typeof sp.airport === 'string' && /^[A-Z]{3}$/.test(sp.airport) ? sp.airport : undefined;
  return (
    <>
      <PageTitle title={m.admin.transitRules.newTitle} />
      <TransitRuleEditor
        t={m.admin.transitRules}
        locale={locale}
        initial={emptyRule(passport, airport)}
        passports={SUPPORTED_PASSPORTS.map((c) => ({ code: c, name: regionName(locale, c) }))}
        visaNames={{ ...m.visaList.visaNames, EEA: m.transit.held.EEA }}
        langNames={Object.fromEntries(
          ['az', 'en', 'ru', 'tr'].map((l) => [l, languageName(locale, l)]),
        )}
      />
    </>
  );
}
