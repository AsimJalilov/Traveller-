import { NextResponse } from 'next/server';
import { apiJson } from '@/lib/api';
import { advisorAllowance } from '@/lib/best-time/service';
import { bestTimeRequest } from './shared';

/**
 * "Ən ucuz vaxt" outlook for the signed-in user (`?to&from&nights&travellers&style`): 12 months
 * ranked by the typical per-person total, seasons, confidence, markers — every text formatted
 * here (Hermes lacks Azerbaijani formats). No AI call; the explanation is `/explain`.
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const r = await bestTimeRequest(req, (k) => sp.get(k));
  if (r instanceof NextResponse) return r;
  const { load, user } = r;
  const o = load.outlook;
  const allowance = await advisorAllowance(user.id);
  return apiJson({
    query: {
      to: o.destination,
      from: o.origin,
      countryCode: o.countryCode,
      nights: o.nights,
      travellers: o.travellers,
      style: o.style,
    },
    currency: o.currency,
    isMock: o.isMock,
    hotelsIncluded: o.hotelsIncluded,
    reason: o.reason,
    winner: o.winner,
    dataVersion: o.dataVersion,
    months: o.months.map((m, i) => ({
      month: m.month,
      rank: m.rank,
      confidence: m.confidence,
      perPersonCents: m.perPersonCents,
      fromPerPersonCents: m.fromPerPersonCents,
      cheapestDate: m.flight?.cheapestDate ?? null,
      failed: m.failed,
      view: load.view.months[i],
    })),
    view: load.view,
    advisor: {
      left: allowance.left,
      limit: allowance.limit,
      premium: allowance.premium,
      resetAt: allowance.resetAt?.toISOString() ?? null,
    },
  });
}
