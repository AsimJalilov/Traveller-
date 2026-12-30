import Link from 'next/link';
import { Pencil } from 'lucide-react';
import { GUIDE_SEED_VERIFIER } from '@travelapp/core';
import { getPrisma, visaGuideRepo } from '@travelapp/db';
import { format, getMessages, type Locale } from '@travelapp/i18n';
import { GuideStatusPills } from '@/components/admin/guide-pills';
import { PageTitle, Toast } from '@/components/admin/ui';
import { toL10n } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export default async function VisaFormsPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/visa-forms'>) {
  const locale = (await params).locale as Locale;
  const sp = await searchParams;
  const t = getMessages(locale).admin.visaGuide;
  const rows = await visaGuideRepo.adminListForms(getPrisma());
  return (
    <>
      <PageTitle title={t.formsTitle} />
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />
      <p className="max-w-3xl text-sm text-ink-500">{t.intro}</p>
      <ul className="mt-5 grid gap-3 md:grid-cols-2">
        {rows.map((r) => {
          const name = toL10n(r.name);
          return (
            <li
              key={r.id}
              className={`rounded-2xl bg-surface p-5 shadow-soft ring-1 ${r.review ? 'ring-amber-200' : 'ring-ink-100'}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{name[locale] || name.en || r.code}</p>
                  <p className="mt-1 text-xs text-ink-500">
                    {r.code} · {format(t.fieldsCount, { count: r._count.fields })}
                  </p>
                </div>
                <Link
                  href={`/${locale}/admin/visa-forms/${r.id}`}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                >
                  <Pencil className="size-4" aria-hidden /> {t.edit}
                </Link>
              </div>
              <div className="mt-3">
                <GuideStatusPills
                  t={t}
                  status={r.status}
                  review={r.review}
                  hasPublished={r.hasPublished}
                  neverVerified={r.verifiedBy === GUIDE_SEED_VERIFIER}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
