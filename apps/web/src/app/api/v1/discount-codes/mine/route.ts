import { discountCodeRepo, getPrisma } from '@travelapp/db';
import { apiJson } from '@/lib/api';
import { dcRoute } from '@/lib/discount-codes-api';

/** The user's own codes (all statuses, with the code), active count and limit, and poster status. */
export async function GET(req: Request) {
  return dcRoute(req, async ({ user }) => {
    const db = getPrisma();
    const cursor = new URL(req.url).searchParams.get('cursor');
    const [r, status] = await Promise.all([
      discountCodeRepo.myCodes(db, user.id, new Date(), cursor),
      discountCodeRepo.posterStatus(db, user.id),
    ]);
    return apiJson({
      items: r.items.map(({ createdAt, ...c }) => ({
        ...c,
        worked: c.summary.worked,
        failed: c.summary.failed,
        createdAt: createdAt.toISOString(),
      })),
      nextCursor: r.nextCursor,
      activeCount: r.activeCount,
      limit: r.limit,
      poster: {
        phoneVerified: status.phoneVerified,
        suspended: status.suspended,
        termsAccepted: status.termsAccepted,
        premoderated: status.postedCount < 3,
      },
    });
  });
}
