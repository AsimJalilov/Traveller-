import { notFound } from 'next/navigation';
import { GUIDE_SEED_VERIFIER } from '@travelapp/core';
import { getPrisma, visaGuideRepo } from '@travelapp/db';
import { format, formatDate, getMessages, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { GuideStatusPills } from '@/components/admin/guide-pills';
import { PageTitle, Toast } from '@/components/admin/ui';
import { FormGuideEditor } from '@/components/admin/visa-guide-editor';
import { toL10n } from '@/lib/admin';
import { sourceChangeInfo } from '@/lib/admin-guide';
import { getCurrentUser } from '@/lib/auth/session';
import { unpublishFormAction } from '../../visa-guide-actions';

export const dynamic = 'force-dynamic';

export default async function VisaFormEditPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/visa-forms/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  const sp = await searchParams;
  const t = getMessages(locale).admin;
  const g = t.visaGuide;
  const db = getPrisma();
  const [form, hosts, user] = await Promise.all([
    visaGuideRepo.getForm(db, id),
    visaGuideRepo.sourceHosts(db),
    getCurrentUser(),
  ]);
  if (!form) notFound();
  const list = (await visaGuideRepo.adminListForms(db)).find((r) => r.id === id);
  const hasPublished = list?.hasPublished ?? false;
  const name = toL10n(form.name);

  return (
    <>
      <PageTitle title={name[locale] || name.en || form.code} />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={g.toast} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <GuideStatusPills
          t={g}
          status={form.status}
          review={list?.review ?? null}
          hasPublished={hasPublished}
          neverVerified={form.verifiedBy === GUIDE_SEED_VERIFIER}
        />
        <span className="text-xs text-ink-500">
          {form.code} ·{' '}
          {form.verifiedBy === GUIDE_SEED_VERIFIER
            ? g.neverVerified
            : format(g.editor.lastVerified, {
                date: formatDate(locale, form.lastVerifiedAt, { dateStyle: 'medium' }),
                by: form.verifiedBy,
              })}
        </span>
        {hasPublished && (
          <form action={unpublishFormAction}>
            <input type="hidden" name="id" value={form.id} />
            <input type="hidden" name="locale" value={locale} />
            <ConfirmButton
              message={g.editor.confirmUnpublish}
              className="min-h-11 rounded-lg px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50"
            >
              {g.editor.unpublish}
            </ConfirmButton>
          </form>
        )}
      </div>
      <FormGuideEditor
        locale={locale}
        t={t}
        id={form.id}
        hosts={hosts}
        verifiedBy={user?.email ?? user?.displayName ?? ''}
        hasPublished={hasPublished}
        sourceChange={await sourceChangeInfo(locale, form)}
        initial={{
          name,
          intro: toL10n(form.intro),
          officialFormUrl: form.officialFormUrl ?? '',
          sourceUrl: form.sourceUrl,
          fields: form.fields.map((f) => ({
            section: toL10n(f.section),
            fieldRef: f.fieldRef,
            officialLabel: f.officialLabel,
            meaning: toL10n(f.meaning),
            whatToWrite: toL10n(f.whatToWrite),
            sampleValue: f.sampleValue ?? '',
            tip: toL10n(f.tip),
            sourceUrl: f.sourceUrl ?? '',
            verifiedBy: f.verifiedBy ?? '',
          })),
        }}
      />
    </>
  );
}
