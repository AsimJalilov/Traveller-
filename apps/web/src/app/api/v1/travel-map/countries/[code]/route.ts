import { NextResponse } from 'next/server';
import { getPrisma, travelMapRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { travelMapErrorResponse, travelMapOff } from '@/lib/travel-map/api';
import { parseCode, parseDaysField } from '@/lib/travel-map/input';

type Ctx = RouteContext<'/api/v1/travel-map/countries/[code]'>;

/** `{ days: number | null }` for a marked country (400 `days_invalid`, 404 not marked). */
export async function PATCH(req: Request, ctx: Ctx) {
  const off = travelMapOff();
  if (off) return off;
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const code = parseCode((await ctx.params).code);
  if (!code) return apiError('not_found', 404);
  const days = parseDaysField(await apiBody(req));
  if (days === 'invalid') return apiError('days_invalid', 400);
  try {
    return (await travelMapRepo.setDays(getPrisma(), user.id, code, days))
      ? apiJson({ code, days })
      : apiError('not_found', 404);
  } catch (e) {
    return travelMapErrorResponse(e);
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  const off = travelMapOff();
  if (off) return off;
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const code = parseCode((await ctx.params).code);
  if (!code) return apiError('not_found', 404);
  return (await travelMapRepo.removeCountry(getPrisma(), user.id, code))
    ? apiJson({ removed: code })
    : apiError('not_found', 404);
}
