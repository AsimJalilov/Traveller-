import { z } from 'zod';
import { REQUEST_LIMITS } from '@travelapp/core';
import { apiError, apiJson } from '@/lib/api';
import { getAuthMode } from '@/lib/auth/config';
import { checkDevPassword, createDevSessionToken } from '@/lib/auth/dev-session';
import { clientIp, withinLimit } from '@/lib/rate-limit';

const body = z.object({ email: z.email().max(200), password: z.string().max(200).optional() });

/** Dev / hosted-test sign-in: a token for any email (plus DEV_AUTH_PASSWORD when set), like the web dev login. */
export async function POST(req: Request) {
  if (getAuthMode() !== 'dev') return apiError('not_found', 404);
  if (!(await withinLimit(REQUEST_LIMITS.apiDevLogin, await clientIp())))
    return apiError('rate_limited', 429);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError('invalid_email', 400);
  if (!checkDevPassword(parsed.data.password)) return apiError('wrong_password', 401);
  return apiJson({ token: createDevSessionToken(parsed.data.email) });
}
