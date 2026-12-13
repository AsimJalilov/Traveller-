import { getFreshness } from '@travelapp/core';
import { regionName } from '@travelapp/i18n';
import { apiError, apiJson, apiLocale, apiOptionalUser, apiThrottle, passportOf } from '@/lib/api';
import { listChecklistSummaries } from '@/lib/checklist';

/** Visa document checklists for the passport, with the user's progress when signed in. */
export async function GET(req: Request) {
  const limited = await apiThrottle();
  if (limited) return limited;
  const user = await apiOptionalUser(req);
  const passport = passportOf(user, req);
  const locale = apiLocale(req, user?.locale);
  const lists = await listChecklistSummaries(passport, user?.id ?? null);
  if (!lists) return apiError('unavailable', 503);
  return apiJson({
    passport,
    items: lists
      .map((c) => ({
        destinationCode: c.destinationCode,
        slug: c.slug,
        name: regionName(locale, c.destinationCode),
        itemCount: c.itemCount,
        progress: c.progress,
        freshness: getFreshness(c.lastVerifiedAt),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, locale)),
  });
}
