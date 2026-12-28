import { NextResponse } from 'next/server';
import { z } from 'zod';
import { advisorHistorySchema } from '@travelapp/core';
import { apiError, apiJson } from '@/lib/api';
import { bestTimeEnabled } from '@/lib/best-time/loader';
import { askForUser } from '@/lib/best-time/service';
import { bestTimeRequest } from '../shared';

const body = z.object({
  to: z.string().max(8).optional(),
  from: z.string().max(8).optional(),
  nights: z.union([z.string(), z.number()]).optional(),
  travellers: z.union([z.string(), z.number()]).optional(),
  style: z.string().max(16).optional(),
  question: z.string().max(2000),
  history: z.unknown().optional(),
});

const STATUS = {
  too_short: 400,
  too_long: 400,
  too_fast: 429,
  limit: 429,
  limit_global: 429,
  unavailable: 503,
} as const;

/**
 * One follow-up question about an outlook (JSON body: query fields + `question` + up to 3
 * `history` turns). The question text goes to the model only — never stored or logged.
 */
export async function POST(req: Request) {
  if (!bestTimeEnabled()) return apiError('not_found', 404);
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    raw = null;
  }
  const parsed = body.safeParse(raw);
  if (!parsed.success) return apiError('invalid_body', 400);
  const b = parsed.data;
  const value = (k: string) => {
    const v = (b as Record<string, unknown>)[k];
    return v === undefined || v === null ? null : String(v);
  };
  const r = await bestTimeRequest(req, value);
  if (r instanceof NextResponse) return r;
  const history = advisorHistorySchema.safeParse(b.history ?? []);
  const a = await askForUser(
    r.user.id,
    r.load,
    r.locale,
    b.question,
    history.success ? history.data : [],
  );
  if (a.ok)
    return apiJson({
      status: a.status,
      text: a.text,
      months: a.months,
      remaining: a.remaining,
      limit: a.limit,
      resetAt: a.resetAt.toISOString(),
    });
  return NextResponse.json(
    {
      error: a.error,
      resetAt: a.resetAt?.toISOString() ?? null,
      remaining: a.remaining ?? null,
      limit: a.limit,
    },
    { status: STATUS[a.error], headers: { 'Cache-Control': 'no-store' } },
  );
}
