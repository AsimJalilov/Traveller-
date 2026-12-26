import { NextResponse } from 'next/server';
import { apiJson, apiLocale, apiUser } from '@/lib/api';
import { passportPageData, viewerPassportCheck } from '@/lib/passport';

/**
 * Pasportum: countries the signed-in user's passport is no longer enough for (verified rules
 * only), those it soon won't be, and how many countries have no rule. 401 signed out;
 * `expiresOn: null` → `status: "no_expiry"` with empty lists. Never verification data.
 */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const locale = apiLocale(req, user.locale);
  return apiJson(await passportPageData(await viewerPassportCheck(user), locale));
}
