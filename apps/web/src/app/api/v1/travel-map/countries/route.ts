import { NextResponse } from 'next/server';
import { MAX_BATCH } from '@travelapp/core';
import { getPrisma, travelMapRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { travelMapErrorResponse, travelMapOff } from '@/lib/travel-map/api';
import { parseBatch } from '@/lib/travel-map/input';

/**
 * Picker batch `{ add: [{ code, days? }], remove: [code] }` (≤ 250 items). 400 `country_unknown`
 * / `home_country` / `days_invalid` (nothing written).
 */
export async function PUT(req: Request) {
  const off = travelMapOff();
  if (off) return off;
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const body = await apiBody(req);
  const input = parseBatch(body, MAX_BATCH);
  if (typeof input === 'string') return apiError(input, 400);
  // The app's country screen switch sends `source: "country_page"`; anything else is manual.
  const source = body?.source === 'country_page' ? 'country_page' : 'manual';
  try {
    const r = await travelMapRepo.saveBatch(getPrisma(), user.id, input, {
      homeCode: user.passports[0]?.countryCode ?? null,
      source,
    });
    return apiJson(r);
  } catch (e) {
    return travelMapErrorResponse(e);
  }
}
