import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Check, Route, Trash2 } from 'lucide-react';
import { AIRPORT_SEED_VERIFIER, isPublishedTransitRule, needsReview } from '@travelapp/core';
import { airportRepo, getPrisma, transitRepo, type AirportRow } from '@travelapp/db';
import { format, getMessages, type Locale } from '@travelapp/i18n';
import { ConfirmButton } from '@/components/admin/confirm-button';
import { AirportEditor, type EditorValues } from '@/components/admin/airport-editor';
import { GuideStatusPills } from '@/components/admin/guide-pills';
import { PageTitle, Toast } from '@/components/admin/ui';
import { saveAirportAction, singleAirportAction, unpublishAirportAction } from '../actions';

export const dynamic = 'force-dynamic';

const str = (raw: unknown, l: string) => {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>)[l] : null;
  return typeof v === 'string' ? v : '';
};
const loc = (raw: unknown) => ({
  az: str(raw, 'az'),
  en: str(raw, 'en'),
  ru: str(raw, 'ru'),
  tr: str(raw, 'tr'),
});
const major = (c: number | null) => (c === null ? '' : String(c / 100));

function values(a: AirportRow): EditorValues {
  return {
    code: a.code,
    cityCode: a.cityCode,
    countryCode: a.countryCode,
    timeZone: a.timeZone,
    officialUrl: a.officialUrl ?? '',
    sourceUrl: a.sourceUrl,
    adminNote: a.adminNote ?? '',
    name: loc(a.name),
    city: loc(a.city),
    terminals: loc(a.terminals),
    cityNote: loc(a.cityNote),
    transport: a.transport.map((r) => ({
      kind: r.kind,
      title: loc(r.title),
      text: loc(r.text),
      priceMin: major(r.priceMin),
      priceMax: major(r.priceMax),
      currency: r.currency ?? '',
      durationMin: r.durationMin === null ? '' : String(r.durationMin),
      officialUrl: r.officialUrl ?? '',
      sourceUrl: r.sourceUrl,
    })),
  };
}

/** Admin: one airport — route check box, working copy, transit rules, publish. */
export default async function AdminAirportPage({
  params,
  searchParams,
}: PageProps<'/[locale]/admin/airports/[code]'>) {
  const { locale: l, code } = await params;
  const locale = l as Locale;
  const sp = await searchParams;
  const db = getPrisma();
  const a = await airportRepo.getAirport(db, code);
  if (!a) notFound();
  const m = getMessages(locale);
  const t = m.admin.airports;
  const problems = await airportRepo.publishProblems(db, a);
  const review =
    a.reviewReason ?? (a.published != null && needsReview(a.lastVerifiedAt) ? 'stale' : null);
  const name = str(a.name, locale) || str(a.name, 'en') || a.code;
  const needsRoute = a.routeCheck === 'needed';
  const tr = m.admin.transitRules;
  const rules = await transitRepo.rulesForAirport(db, a.code, a.countryCode);
  const btn = 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold';

  return (
    <>
      <Link
        href={`/${locale}/admin/airports`}
        className="-ml-3 mb-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-ink-500 hover:bg-surface"
      >
        <ArrowLeft aria-hidden className="size-4" /> {t.back}
      </Link>
      <PageTitle title={format(t.editTitle, { code: a.code, name })} />
      <div className="-mt-3 mb-5">
        <GuideStatusPills
          t={m.admin.visaGuide}
          status={a.status}
          review={review}
          hasPublished={a.published != null}
          neverVerified={a.verifiedBy === AIRPORT_SEED_VERIFIER}
        />
      </div>
      <Toast kind={typeof sp.toast === 'string' ? sp.toast : undefined} t={t.toast} />

      {needsRoute && (
        <div
          className="mb-6 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200"
          data-testid="route-box"
        >
          <Route aria-hidden className="size-5" />
          <p className="mr-auto font-semibold">{t.routeBox}</p>
          <form action={singleAirportAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="code" value={a.code} />
            <button
              name="op"
              value="confirm"
              className={`${btn} bg-surface text-emerald-800 ring-1 ring-emerald-200`}
            >
              <Check aria-hidden className="size-4" /> {t.confirmRoute}
            </button>
          </form>
          <form action={singleAirportAction}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="code" value={a.code} />
            <input type="hidden" name="op" value="delete" />
            <ConfirmButton
              message={format(t.deleteQ, { n: 1 })}
              className={`${btn} bg-surface text-rose-700 ring-1 ring-rose-200`}
            >
              <Trash2 aria-hidden className="size-4" /> {t.delete}
            </ConfirmButton>
          </form>
        </div>
      )}

      <AirportEditor
        t={t}
        locale={locale}
        action={saveAirportAction}
        initial={values(a)}
        isNew={false}
        problems={problems}
        publishDisabled={needsRoute}
      />

      <section
        aria-labelledby="ap-transit"
        className="mt-6 rounded-2xl bg-surface p-6 shadow-soft ring-1 ring-ink-100"
      >
        <h2 id="ap-transit" className="mb-1 text-lg font-bold">
          {tr.airportSection}
        </h2>
        <p className="mb-4 text-sm text-ink-500">{tr.airportSectionHint}</p>
        {rules.length ? (
          <ul className="mb-4 divide-y divide-ink-100 rounded-xl ring-1 ring-ink-200">
            {rules.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/${locale}/admin/transit-rules/${r.id}`}
                  className="flex min-h-11 flex-wrap items-center gap-2 px-4 py-2 text-sm hover:bg-canvas"
                  data-testid="transit-rule"
                >
                  <span className="font-bold">{r.passportCountryCode}</span>
                  <span>
                    {r.placeKind === 'airport' ? r.airportCode : r.countryCode} ·{' '}
                    {tr.scenario[r.scenario]}
                  </span>
                  <span className="text-ink-500">{r.type ? tr.type[r.type] : tr.needsInput}</span>
                  <span
                    className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
                      isPublishedTransitRule(r)
                        ? 'bg-emerald-50 text-emerald-800 ring-emerald-200'
                        : 'bg-amber-50 text-amber-900 ring-amber-200'
                    }`}
                  >
                    {isPublishedTransitRule(r) ? tr.published : tr.draft}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <Link
          href={`/${locale}/admin/transit-rules?place=${a.code}`}
          className={`${btn} text-brand-700 ring-1 ring-ink-200`}
        >
          <Route aria-hidden className="size-4" /> {tr.openRules}
        </Link>
      </section>

      {a.published != null && (
        <form action={unpublishAirportAction} className="mt-6">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="code" value={a.code} />
          <ConfirmButton
            message={t.unpublishQ}
            className={`${btn} bg-surface text-rose-700 ring-1 ring-rose-200`}
          >
            {t.unpublish}
          </ConfirmButton>
        </form>
      )}
    </>
  );
}
