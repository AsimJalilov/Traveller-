import { notFound } from 'next/navigation';
import { GUIDE_SEED_VERIFIER, flagEmoji } from '@travelapp/core';
import { getPrisma, visaGuideRepo } from '@travelapp/db';
import { format, formatDate, getMessages, regionName, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { GuideStatusPills } from '@/components/admin/guide-pills';
import { PageTitle, Toast } from '@/components/admin/ui';
import { VisaGuideEditor } from '@/components/admin/visa-guide-editor';
import { toL10n } from '@/lib/admin';
import { sourceChangeInfo } from '@/lib/admin-guide';
import { getCurrentUser } from '@/lib/auth/session';
import { unpublishGuideAction } from '../../visa-guide-actions';

export const dynamic = 'force-dynamic';

export default async function VisaGuideEditPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/visa-guides/[id]'>) {
  const { locale: l, id } = await params;
  const locale = l as Locale;
  const sp = await searchParams;
  const t = getMessages(locale).admin;
  const g = t.visaGuide;
  const db = getPrisma();
  const [guide, hosts, forms, user] = await Promise.all([
    visaGuideRepo.getGuide(db, id),
    visaGuideRepo.sourceHosts(db),
    visaGuideRepo.listFormCodes(db),
    getCurrentUser(),
  ]);
  if (!guide) notFound();
  const list = (await visaGuideRepo.adminListGuides(db)).find((r) => r.id === id);
  const title = guide.destinationCode
    ? `${flagEmoji(guide.destinationCode)} ${regionName(locale, guide.destinationCode)}`
    : `🇪🇺 ${g.sharedName}`;
  const hasPublished = list?.hasPublished ?? false;

  return (
    <>
      <PageTitle title={`${title} · ${guide.passportCountryCode}`} />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={g.toast} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <GuideStatusPills
          t={g}
          status={guide.status}
          review={list?.review ?? null}
          hasPublished={hasPublished}
          neverVerified={guide.verifiedBy === GUIDE_SEED_VERIFIER}
        />
        <span className="text-xs text-ink-500">
          {guide.verifiedBy === GUIDE_SEED_VERIFIER
            ? g.neverVerified
            : format(g.editor.lastVerified, {
                date: formatDate(locale, guide.lastVerifiedAt, { dateStyle: 'medium' }),
                by: guide.verifiedBy,
              })}
        </span>
        {hasPublished && (
          <form action={unpublishGuideAction}>
            <input type="hidden" name="id" value={guide.id} />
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
      <VisaGuideEditor
        locale={locale}
        t={t}
        id={guide.id}
        hosts={hosts}
        verifiedBy={user?.email ?? user?.displayName ?? ''}
        hasPublished={hasPublished}
        sourceChange={await sourceChangeInfo(locale, guide)}
        formOptions={forms.map((f) => {
          const n = toL10n(f.name);
          return { code: f.code, name: n[locale] || n.en || f.code };
        })}
        initial={{
          intro: toL10n(guide.intro),
          officialApplyUrl: guide.officialApplyUrl ?? '',
          feesSourceUrl: guide.feesSourceUrl ?? '',
          sourceUrl: guide.sourceUrl,
          formCode: guide.formGuide?.code ?? '',
          steps: guide.steps.map((s) => ({
            title: toL10n(s.title),
            text: toL10n(s.text),
            officialUrl: s.officialUrl ?? '',
            sourceUrl: s.sourceUrl ?? '',
            verifiedBy: s.verifiedBy ?? '',
          })),
          mistakes: guide.mistakes.map((m) => ({
            wrong: toL10n(m.wrong),
            right: toL10n(m.right),
            sourceUrl: m.sourceUrl ?? '',
          })),
          fees: guide.fees.map((f) => ({
            category: toL10n(f.category),
            amount: f.amountCents === null ? '' : String(f.amountCents / 100),
            currency: f.currency ?? '',
            processingText: toL10n(f.processingText),
            sourceUrl: f.sourceUrl ?? '',
            adminNote: f.adminNote ?? '',
          })),
          documents: guide.documents.map((d) => ({
            label: toL10n(d.label),
            description: toL10n(d.description),
            required: d.required,
            sourceUrl: d.sourceUrl ?? '',
            kind: d.kind === 'practical' ? 'practical' : 'official',
            verifiedBy: d.verifiedBy ?? '',
          })),
        }}
      />
    </>
  );
}
