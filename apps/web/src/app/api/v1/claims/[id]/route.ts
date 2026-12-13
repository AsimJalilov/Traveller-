import { NextResponse } from 'next/server';
import { claimRepo, getPrisma } from '@travelapp/db';
import { apiError, apiJson, apiUser } from '@/lib/api';

const last4 = (v: string | null | undefined) =>
  v ? `•••• ${v.replace(/\s/g, '').slice(-4)}` : null;

/** Status and timeline of one claim. Bank and booking details are masked. */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/claims/[id]'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const c = await claimRepo.getClaim(getPrisma(), user.id, (await ctx.params).id);
  if (!c) return apiError('not_found', 404);
  return apiJson({
    id: c.id,
    status: c.status,
    regime: c.regime,
    flightNumber: c.flightNumber,
    flightDate: c.flightDate.toISOString().slice(0, 10),
    fromIata: c.fromIata,
    toIata: c.toIata,
    amountClaimed: c.amountClaimed,
    currency: c.currency,
    feePercent: c.feePercent,
    receivedMinor: c.receivedMinor,
    feeMinor: c.feeMinor,
    payoutMinor: c.payoutMinor,
    passengerName: c.passengerName,
    bookingRef: last4(c.bookingRef),
    payoutIban: last4(c.payoutIban),
    signedAt: c.signedAt,
    submittedAt: c.submittedAt,
    createdAt: c.createdAt,
    events: c.events.map((e) => ({ status: e.status, note: e.note, createdAt: e.createdAt })),
  });
}
