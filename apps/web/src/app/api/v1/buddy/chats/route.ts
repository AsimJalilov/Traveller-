import { NextResponse } from 'next/server';
import { chatRepo, getPrisma } from '@travelapp/db';
import { apiJson, apiUser } from '@/lib/api';

/** The user's conversations (accepted requests with messages), newest first, with unread counts. */
export async function GET(req: Request) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const items = await chatRepo.myConversations(getPrisma(), user.id);
  return apiJson({
    items: items.map((c) => ({
      requestId: c.requestId,
      planId: c.plan.id,
      destinationCode: c.plan.destinationCode,
      city: c.plan.city,
      other: { id: c.other.id, displayName: c.other.displayName },
      lastAt: c.lastAt,
      unread: c.unread,
    })),
  });
}
