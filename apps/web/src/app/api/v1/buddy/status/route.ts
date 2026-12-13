import { NextResponse } from 'next/server';
import { apiJson, apiUser } from '@/lib/api';
import { buddyStatus } from '@/lib/api-buddy';

/** What the member still needs before using travel buddy (verification happens on the website). */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  return apiJson(await buddyStatus(user));
}
