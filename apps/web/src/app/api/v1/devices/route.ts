import { NextResponse } from 'next/server';
import { REQUEST_LIMITS } from '@travelapp/core';
import { isExpoPushToken } from '@travelapp/core/notify';
import { getPrisma, notificationRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';

/**
 * The phone app registers its Expo push token: `{ "token": "ExponentPushToken[...]" }`.
 * Stored encrypted with the browser subscriptions, so the "push" channel reaches it.
 */
export async function POST(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  if (!(await withinLimit(REQUEST_LIMITS.pushSubscribe, user.id)))
    return apiError('rate_limited', 429);
  const body = await apiBody(req);
  const token = typeof body?.token === 'string' ? body.token : '';
  if (!isExpoPushToken(token)) return apiError('invalid_token', 400);
  await notificationRepo.savePushSubscription(getPrisma(), user.id, {
    endpoint: token,
    p256dh: '',
    auth: '',
  });
  return apiJson({ registered: true }, { status: 201 });
}

/** Sign-out on the phone: `{ "token": ... }` stops notifications to this device. */
export async function DELETE(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const body = await apiBody(req);
  const token = typeof body?.token === 'string' ? body.token : '';
  if (!isExpoPushToken(token)) return apiError('invalid_token', 400);
  await notificationRepo.deletePushSubscription(getPrisma(), user.id, token);
  return new NextResponse(null, { status: 204 });
}
