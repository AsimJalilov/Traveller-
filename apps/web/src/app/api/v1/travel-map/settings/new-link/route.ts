import { NextResponse } from 'next/server';
import { getPrisma, travelMapRepo } from '@travelapp/db';
import { apiError, apiJson, apiLocale, apiUser } from '@/lib/api';
import { publicUrl, travelMapOff } from '@/lib/travel-map/api';

/** "Yeni link yarat": replaces the link id; the old link 404s for good. 409 without a link. */
export async function POST(req: Request) {
  const off = travelMapOff();
  if (off) return off;
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const s = await travelMapRepo.replacePublicId(getPrisma(), user.id);
  if (!s) return apiError('no_link', 409);
  const locale = apiLocale(req, user.locale);
  return apiJson({
    visibility: s.visibility,
    options: s.options,
    publicUrl: s.visibility === 'public' ? publicUrl(locale, s.publicId) : null,
    hasLink: true,
  });
}
