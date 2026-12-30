import { NextResponse } from 'next/server';
import { getPrisma, travelMapRepo } from '@travelapp/db';
import { apiJson, apiLocale, apiUser } from '@/lib/api';
import { travelMapOff, travelMapJson } from '@/lib/travel-map/api';
import { travelMapData } from '@/lib/travel-map/data';

/** Səyahət xəritəm: the user's countries, stats, trip suggestions and visibility settings. */
export async function GET(req: Request) {
  const off = travelMapOff();
  if (off) return off;
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const locale = apiLocale(req, user.locale);
  return apiJson(travelMapJson(await travelMapData(user, locale), locale));
}

/** "Hamısını sil" (confirmed in the UI): removes every marked country; settings stay. */
export async function DELETE(req: Request) {
  const off = travelMapOff();
  if (off) return off;
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const removed = await travelMapRepo.removeAll(getPrisma(), user.id);
  return apiJson({ removed });
}
