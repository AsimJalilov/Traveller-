import { exportUserData, getPrisma } from '@travelapp/db';
import { getCurrentUser } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

/** "Download my data": everything we hold about the signed-in user, as a JSON attachment. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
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
