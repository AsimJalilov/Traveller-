import { z } from 'zod';
import { REQUEST_LIMITS } from '@travelapp/core';
import { apiError, apiJson } from '@/lib/api';
import { getAuthMode } from '@/lib/auth/config';
import { createDevSessionToken } from '@/lib/auth/dev-session';
import { clientIp, withinLimit } from '@/lib/rate-limit';

const body = z.object({ email: z.email().max(200) });

/** Local development only: a sign-in token for any email, like the web dev login. */
export async function POST(req: Request) {
  if (getAuthMode() !== 'dev') return apiError('not_found', 404);
  if (!(await withinLimit(REQUEST_LIMITS.apiDevLogin, await clientIp())))
    return apiError('rate_limited', 429);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError('invalid_email', 400);
  return apiJson({ token: createDevSessionToken(parsed.data.email) });
}
