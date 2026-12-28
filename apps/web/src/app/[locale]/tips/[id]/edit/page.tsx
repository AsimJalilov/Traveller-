import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TravelTipError, getPrisma, travelTipRepo } from '@travelapp/db';
import { getMessages, isLocale } from '@travelapp/i18n';
import { TipFormPage } from '@/components/tips/form-page';
import { getCurrentUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { travelTipsEnabled } from '@/lib/travel-tips';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/tips/[id]/edit'>): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) return {};
  const t = getMessages(locale).tips;
  return pageMetadata(locale, { title: t.form.editTitle, path: `/tips/${id}/edit`, index: false });
}

export default async function EditTipPage({ params }: PageProps<'/[locale]/tips/[id]/edit'>) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !travelTipsEnabled()) notFound();
  const user = await getCurrentUser().catch(() => null);
  const m = getMessages(locale);
  const here = `/${locale}/tips/${id}/edit`;
  if (!user)
    return (
      <TipFormPage
        m={m}
        locale={locale}
        user={null}
        here={here}
        initial={{
          id,
          countryCode: '',
          city: '',
          category: '',
          title: m.tips.form.editTitle,
          body: '',
          visitedMonth: '',
          language: locale,
        }}
      />
    );
  let tip: Awaited<ReturnType<typeof travelTipRepo.tipForEdit>>;
  try {
    tip = await travelTipRepo.tipForEdit(getPrisma(), id, user.id);
  } catch (e) {
    if (e instanceof TravelTipError) notFound();
    throw e;
  }
  return (
    <TipFormPage
      m={m}
      locale={locale}
      user={user}
      here={here}
      initial={{
        id: tip.id,
        countryCode: tip.countryCode,
        city: tip.city,
        category: tip.category,
        title: tip.title,
        body: tip.body,
        visitedMonth: tip.visitedMonth,
        language: tip.language,
      }}
    />
  );
}
