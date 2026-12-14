import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Phone, ShieldAlert } from 'lucide-react';
import { getPrisma } from '@travelapp/db';
import { format, getMessages, isLocale, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { ReportForm } from '@/components/buddy/report-form';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { requireUser } from '@/lib/auth/session';
import { pageMetadata } from '@/lib/seo';
import { blockAction } from '../moderation-actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: PageProps<'/[locale]/buddy/report'>): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getMessages(locale).buddy;
  return pageMetadata(locale, { title: t.report.title, path: '/buddy/report', index: false });
}

export default async function ReportPage({
  params,
  searchParams,
}: PageProps<'/[locale]/buddy/report'>) {
  const { locale: l } = await params;
  if (!isLocale(l)) notFound();
  const locale = l as Locale;
  const sp = await searchParams;
  const planId = typeof sp.plan === 'string' ? sp.plan : '';
  const userId = typeof sp.user === 'string' ? sp.user : '';
  const user = await requireUser(locale, `/buddy/report?plan=${planId}&user=${userId}`);
  const t = getMessages(locale);
  const b = t.buddy;

  // Only people met through a plan can be reported: its owner, or someone who asked to join yours.
  const plan = planId
    ? await getPrisma().tripPlan.findUnique({
        where: { id: planId },
        include: {
          owner: { select: { id: true, displayName: true } },
          requests: {
            where: { requesterId: userId },
            include: { requester: { select: { id: true, displayName: true } } },
          },
        },
      })
    : null;
  if (!plan || userId === user.id) notFound();
  const target =
    plan.ownerId === userId
      ? plan.owner
      : plan.ownerId === user.id
        ? plan.requests[0]?.requester
        : undefined;
  if (!target) notFound();

  return (
    <>
      <SiteHeader locale={locale} t={t} user={user} />
      <main id="main" className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href={`/${locale}/buddy/plans/${plan.id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900"
        >
          <ArrowLeft className="size-4" aria-hidden /> {b.detail.back}
        </Link>
        <div className="mt-4 flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-rose-50 text-rose-700">
            <ShieldAlert className="size-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{b.report.title}</h1>
            <p className="mt-1 text-ink-600">
              {format(b.report.about, { name: target.displayName ?? '' })}
            </p>
          </div>
        </div>
        <p className="mt-5 flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900 ring-1 ring-rose-200">
          <Phone className="mt-0.5 size-4 shrink-0" aria-hidden />
          {b.report.danger}
        </p>
        <p className="mt-3 text-sm text-ink-500">{b.report.privacy}</p>

        <ReportForm locale={locale} t={b} userId={target.id} planId={plan.id} />

        <form action={blockAction} className="mt-4 text-center">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="userId" value={target.id} />
          <ConfirmButton
            message={b.report.blockConfirm}
            className="rounded-xl px-4 py-2.5 text-sm font-medium text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"
          >
            {b.report.blockOnly}
          </ConfirmButton>
        </form>
      </main>
      <SiteFooter t={t} locale={locale} />
    </>
  );
}
