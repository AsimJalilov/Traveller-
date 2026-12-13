import { NextResponse } from 'next/server';
import { claimRepo, getPrisma } from '@travelapp/db';
import { apiJson, apiUser } from '@/lib/api';

/** The user's compensation claims (read-only in the app; new claims start on the website). */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const list = await claimRepo.listClaims(getPrisma(), user.id);
  return apiJson({
    items: list.map((c) => ({ ...c, flightDate: c.flightDate.toISOString().slice(0, 10) })),
  });
}
