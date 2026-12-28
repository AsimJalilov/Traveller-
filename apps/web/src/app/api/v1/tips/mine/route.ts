import { getPrisma, travelTipRepo } from '@travelapp/db';
import { apiJson, apiLocale, passportOf } from '@/lib/api';
import { visaFor } from '@/lib/travel-tips';
import { apiTip, tipRoute } from '@/lib/travel-tips-api';
import { toTipCard } from '@/lib/travel-tips';

/** Own tips (newest first) with status, counters and the gate the form would show. */
export async function GET(req: Request) {
  return tipRoute(req, async ({ user }) => {
    const db = getPrisma();
    const [r, status] = await Promise.all([
      travelTipRepo.myTips(db, user.id),
      travelTipRepo.authorStatus(db, user.id),
    ]);
    const locale = apiLocale(req, user.locale);
    const visa = await visaFor(passportOf(user, req), r.items);
    return apiJson({
      items: r.items.map((t) => ({
        ...apiTip(toTipCard(t, locale, { visa })),
        statusReason: t.statusReason,
      })),
      publishedCount: r.publishedCount,
      todayCount: r.todayCount,
      publishedLimit: r.publishedLimit,
      dailyLimit: r.dailyLimit,
      gate: travelTipRepo.postingGate(status, { acceptTerms: true }),
      termsAccepted: status.termsAccepted,
    });
  });
}
