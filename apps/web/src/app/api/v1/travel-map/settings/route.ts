import { NextResponse } from 'next/server';
import { getPrisma, travelMapRepo } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { publicUrl, travelMapOff } from '@/lib/travel-map/api';
import { parseSettings } from '@/lib/travel-map/input';

/**
 * `{ visibility?: "private" | "public", options? }`. The first switch to public creates the
 * link id (kept when switched back, so the same link works again). 400 `options_invalid`.
 */
export async function PATCH(req: Request) {
  const off = travelMapOff();
  if (off) return off;
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const db = getPrisma();
  const current = await travelMapRepo.getSettings(db, user.id);
  const input = parseSettings(await apiBody(req), current.options);
  if (typeof input === 'string') return apiError(input, 400);
  const s = await travelMapRepo.updateSettings(db, user.id, input);
  const locale = apiLocale(req, user.locale);
  return apiJson({
    visibility: s.visibility,
    options: s.options,
    publicUrl: s.visibility === 'public' ? publicUrl(locale, s.publicId) : null,
    hasLink: s.publicId !== null,
  });
}
