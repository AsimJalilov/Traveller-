import { NextResponse } from 'next/server';
import { REQUEST_LIMITS, parseForm } from '@travelapp/core';
import { chatMessageSchema, chatRisks } from '@travelapp/core/buddy';
import { ChatError, chatRepo, getPrisma } from '@travelapp/db';
import { apiBody, apiError, apiJson, apiUser } from '@/lib/api';
import { withinLimit } from '@/lib/rate-limit';

/**
 * One conversation for an accepted (or later withdrawn) join request. Only the plan owner and
 * the requester see it; it's read-only after a block, suspension or withdrawal. Opening it marks
 * it read. Each message carries safety hints (`risks`), never a block.
 */
export async function GET(req: Request, ctx: RouteContext<'/api/v1/buddy/chats/[id]'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const id = (await ctx.params).id;
  const db = getPrisma();
  const c = await chatRepo.conversation(db, id, user.id);
  if (!c) return apiError('not_found', 404);
  await chatRepo.markRead(db, id, user.id);
  return apiJson({
    requestId: id,
    access: c.access,
    plan: {
      id: c.plan.id,
      destinationCode: c.plan.destinationCode,
      city: c.plan.city,
      startDate: c.plan.startDate.toISOString().slice(0, 10),
      endDate: c.plan.endDate.toISOString().slice(0, 10),
    },
    other: { id: c.other.id, displayName: c.other.displayName },
    messages: c.messages.map((m) => ({
      id: m.id,
      mine: m.mine,
      body: m.body,
      createdAt: m.createdAt,
      risks: chatRisks(m.body),
    })),
  });
}

/** Sends `{ "body": "..." }`. 400 with `errors.body` (empty/tooLong); 409 `chat_limit` or `closed`. */
export async function POST(req: Request, ctx: RouteContext<'/api/v1/buddy/chats/[id]'>) {
  const user = await apiUser(req);
  if (user instanceof NextResponse) return user;
  const b = await apiBody(req);
  const parsed = parseForm(chatMessageSchema, { body: String(b?.body ?? '') });
  if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
  if (!(await withinLimit(REQUEST_LIMITS.chatMessage, user.id))) return apiError('chat_limit', 409);
  try {
    await chatRepo.sendMessage(getPrisma(), (await ctx.params).id, user.id, parsed.data.body);
  } catch (error) {
    if (error instanceof ChatError)
      return error.code === 'notFound' ? apiError('not_found', 404) : apiError('closed', 409);
    throw error;
  }
  return apiJson({ ok: true }, { status: 201 });
}
