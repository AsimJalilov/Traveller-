import { NextResponse } from 'next/server';
import { apiError, apiJson } from '@/lib/api';
import { explainForUser } from '@/lib/best-time/service';
import { bestTimeRequest } from '../shared';

/** The AI paragraph for one outlook (cached and shared; never counts as a question). */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const r = await bestTimeRequest(req, (k) => sp.get(k));
  if (r instanceof NextResponse) return r;
  try {
    const e = await explainForUser(r.user.id, r.load, r.locale);
    return apiJson({ text: e.text, months: e.months, fallback: e.fallback, provider: e.provider });
  } catch (error) {
    console.error('[advisor] explain failed:', error instanceof Error ? error.message : error);
    return apiError('unavailable', 503);
  }
}
