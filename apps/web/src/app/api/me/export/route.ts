import { exportUserData, getPrisma } from '@travelapp/db';
import { REQUEST_LIMITS } from '@travelapp/core';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { withinLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/** "Download my data": everything we hold about the signed-in user, as a JSON attachment. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  if (!(await withinLimit(REQUEST_LIMITS.dataExport, user.id))) {
    const l = new URL(request.url).searchParams.get('l');
    const locale = isLocale(l) ? l : 'az';
    return Response.redirect(new URL(`/${locale}/profile?n=rate-limited`, request.url), 303);
  }
  const data = await exportUserData(getPrisma(), user.id);
  if (!data) return new Response('Not found', { status: 404 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="travelapp-data-${day}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
