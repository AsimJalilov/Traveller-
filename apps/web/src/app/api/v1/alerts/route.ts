import { NextResponse } from 'next/server';
import { AlertLimitError, alertRepo, billingRepo, getPrisma } from '@travelapp/db';
import { initialCheck, parseAlertForm } from '@/lib/alerts/alerts';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { alertView } from '@/lib/api-views';
import { reachableChannels } from '@/lib/notify';

export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const list = await alertRepo.listAlerts(getPrisma(), user.id);
  return apiJson({ items: list.map(alertView) });
}

/**
 * Same rules as the web form. `destination` is a country code; channels the user has not
 * connected are dropped (field `channels` fails when none is left).
 */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const body = await apiBody(req);
  if (!body) return apiError('invalid_body', 400);
  const raw = Object.fromEntries(
    Object.entries(body).map(([k, v]) => [
      k,
      Array.isArray(v) ? v.map(String) : v == null ? undefined : String(v),
    ]),
  );
  const parsed = parseAlertForm(raw, new Date().toISOString().slice(0, 10));
  if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
  const reach = await reachableChannels(user.id);
  const channels = parsed.data.channels.filter((c) => reach[c]);
  if (channels.length === 0)
    return apiJson(
      { error: 'invalid', errors: { channels: 'channels_required' } },
      { status: 400 },
    );
  const db = getPrisma();
  try {
    const plan = await billingRepo.entitlements(db, user.id);
    const alert = await alertRepo.createAlert(
      db,
      user.id,
      { ...parsed.data, channels },
      plan.maxActiveAlerts,
    );
    await initialCheck(alert.id, user.id);
    const fresh = await alertRepo.getAlert(db, user.id, alert.id, 0);
    return apiJson(alertView(fresh ?? alert), { status: 201 });
  } catch (error) {
    if (error instanceof AlertLimitError) return apiError('limit', 409);
    throw error;
  }
}
