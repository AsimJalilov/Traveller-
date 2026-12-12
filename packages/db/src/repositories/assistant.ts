import type { AssistantOutcome, PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

/** Questions this user asked in the last 24 hours (answered or not). */
export function questionsLastDay(db: Db, userId: string, now = new Date()) {
  return db.assistantQuestion.count({
    where: { userId, createdAt: { gt: new Date(now.getTime() - 86_400_000) } },
  });
}

export async function logQuestion(
  db: Db,
  data: { userId: string; destinationCode: string; provider: string; outcome: AssistantOutcome },
) {
  await db.assistantQuestion.create({ data });
}
