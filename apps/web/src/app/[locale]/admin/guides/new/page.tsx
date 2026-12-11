import { getMessages, type Locale } from '@travelapp/i18n';
import { GuideForm } from '@/components/admin/guide-form';
import { PageTitle } from '@/components/admin/ui';
import { countryOptions, todayIso } from '@/lib/admin';
import { requireStaff } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function NewGuidePage({ params }: PageProps<'/[locale]/admin/guides/new'>) {
  const locale = (await params).locale as Locale;
  const user = await requireStaff();
  const t = getMessages(locale).admin;
  return (
    <>
      <PageTitle title={t.form.newGuide} />
      <GuideForm
        locale={locale}
        t={t}
        countries={await countryOptions(locale)}
        initial={{
          isNew: true,
          countryCode: '',
          currency: '',
          avgDailyBudget: '',
          safety: '4',
          language: '',
          plugType: '',
          tips: { az: '', en: '', ru: '', tr: '' },
          sourceUrl: '',
          lastVerifiedAt: todayIso(),
          verifiedBy: user.displayName ?? user.email ?? '',
        }}
      />
    </>
  );
}
