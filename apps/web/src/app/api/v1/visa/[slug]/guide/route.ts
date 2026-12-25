import { DEFAULT_VISA_KIND, VISA_KINDS } from '@travelapp/core';
import { format, getMessages, regionName } from '@travelapp/i18n';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle, passportOf } from '@/lib/api';
import { getCountryBySlug } from '@/lib/country';
import { getGuideView, getSharedChecklistView, guidePlanned } from '@/lib/visa-guide';

/**
 * Visa application guide for one destination (`?kind=tourist`). Published snapshots only:
 * drafts and unverified edits are never returned. Without a published guide: `guide: null`
 * (`preparing` when one is planned for the destination). Public; ticks need a bearer token.
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/visa/[slug]/guide'>) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const country = await getCountryBySlug((await ctx.params).slug);
  if (!country) return apiError('not_found', 404);
  const kind = new URL(req.url).searchParams.get('kind') ?? DEFAULT_VISA_KIND;
  if (!(VISA_KINDS as readonly string[]).includes(kind)) return apiError('invalid_kind', 400);
  const user = await apiOptionalUser(req);
  const passport = passportOf(user, req);
  const locale = apiLocale(req, user?.locale);
  const [view, shared] = await Promise.all([
    getGuideView(passport, country.code, locale, kind),
    getSharedChecklistView(passport, country.code, locale, user?.id ?? null),
  ]);
  if (view === 'error') return apiError('unavailable', 503);
  const planned = view ? null : await guidePlanned(passport, country.code);
  const t = getMessages(locale).visaGuide;
  const name = regionName(locale, country.code);
  return apiJson({
    destinationCode: country.code,
    slug: country.slug,
    name,
    flag: country.flag,
    passport,
    kind,
    title: format(t.title, { country: name }),
    disclaimer: t.disclaimer,
    preparing: !!planned,
    /** Official page of a guide that is still being prepared (link only, never draft text). */
    officialUrl: planned?.officialUrl ?? null,
    sharedChecklist: shared,
    guide: view
      ? {
          intro: view.guide.intro,
          officialApplyUrl: view.guide.officialApplyUrl,
          steps: view.guide.steps,
          mistakes: view.guide.mistakes,
          /** Published guide documents (read-only); when empty, use the checklist. */
          documents: view.guide.documents,
          fees: view.guide.fees,
          feesSourceUrl: view.guide.feesSourceUrl,
          sources: view.guide.sources,
          illustrative: view.guide.illustrative,
        }
      : null,
    form: view?.form
      ? {
          code: view.form.code,
          name: view.form.name,
          intro: view.form.intro,
          officialFormUrl: view.form.officialFormUrl,
          sourceUrl: view.form.sourceUrl,
          sections: view.form.sections,
          fields: view.form.fields,
          illustrative: view.form.illustrative,
        }
      : null,
  });
}
