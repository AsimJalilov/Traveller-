import { NextResponse } from 'next/server';
import { getPrisma, planRepo } from '@travelapp/db';
import { apiJson, apiUser } from '@/lib/api';

const day = (d: Date) => d.toISOString().slice(0, 10);

/** My plans (with new-request counts) and the requests I sent. */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const db = getPrisma();
  const [plans, requests] = await Promise.all([
    planRepo.myPlans(db, user.id),
    planRepo.myRequests(db, user.id),
  ]);
  return apiJson({
    plans: plans.map((p) => ({
      id: p.id,
      destinationCode: p.destinationCode,
      city: p.city,
      startDate: day(p.startDate),
      endDate: day(p.endDate),
      status: p.status,
      pending: p.requests.filter((r) => r.status === 'pending').length,
    })),
    requests: requests.map((r) => ({
      id: r.id,
      status: r.status,
      planId: r.planId,
      destinationCode: r.plan.destinationCode,
      city: r.plan.city,
      startDate: day(r.plan.startDate),
      endDate: day(r.plan.endDate),
      owner: { id: r.plan.owner.id, displayName: r.plan.owner.displayName },
    })),
  });
}
