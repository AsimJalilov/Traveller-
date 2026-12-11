import { notFound } from 'next/navigation';
import { adminRepo, getPrisma } from '@travelapp/db';
import { getMessages, type Locale } from '@travelapp/i18n';
import { GuideForm } from '@/components/admin/guide-form';
import { PageTitle } from '@/components/admin/ui';
import { countryOptions, isoDate } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export default async function EditGuidePage({
  params,
}: PageProps<'/[locale]/admin/guides/[code]'>) {
  const { locale: l, code } = await params;
  const locale = l as Locale;
  const guide = await adminRepo.getCountryGuide(getPrisma(), code.toUpperCase());
  if (!guide) notFound();
  const t = getMessages(locale).admin;
  const tips = (guide.tips ?? {}) as Partial<Record<'az' | 'en' | 'ru' | 'tr', string[]>>;
  const lines = (k: 'az' | 'en' | 'ru' | 'tr') =>
    Array.isArray(tips[k]) ? tips[k].join('\n') : '';
  return (
    <>
      <PageTitle title={t.form.editGuide} />
      <GuideForm
        locale={locale}
        t={t}
        countries={await countryOptions(locale)}
        initial={{
          isNew: false,
          countryCode: guide.countryCode,
          currency: guide.currency,
          avgDailyBudget: String(guide.avgDailyBudget),
          safety: String(guide.safety),
          language: guide.language,
          plugType: guide.plugType,
          tips: { az: lines('az'), en: lines('en'), ru: lines('ru'), tr: lines('tr') },
          sourceUrl: guide.sourceUrl,
          lastVerifiedAt: isoDate(guide.lastVerifiedAt),
          verifiedBy: guide.verifiedBy,
        }}
      />
    </>
  );
}
