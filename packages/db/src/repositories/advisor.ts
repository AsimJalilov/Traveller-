import type { AdvisorKind, AdvisorOutcome, PrismaClient } from '../generated/prisma/client';

type Db = PrismaClient;

const DAY_MS = 86_400_000;
/** Outcomes that count toward the daily question limit ("failed" never does). */
const COUNTED: AdvisorOutcome[] = ['answered', 'unknown', 'rejected'];

/**
 * Counted questions in the last 24 h, and when the oldest of them stops counting (for "you can
 * ask again at …"). Explanations never count.
 */
export async function questionUsage(db: Db, userId: string, now = new Date()) {
  const where = {
    userId,
    kind: 'question' as const,
    outcome: { in: COUNTED },
    createdAt: { gt: new Date(now.getTime() - DAY_MS) },
  };
  const [count, oldest] = await Promise.all([
    db.advisorQuestion.count({ where }),
    db.advisorQuestion.findFirst({
      where,
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    }),
  ]);
  return { count, resetAt: oldest ? new Date(oldest.createdAt.getTime() + DAY_MS) : null };
}

/** One usage row: destination airport, provider, kind and outcome — never the text. */
export async function logUsage(
  db: Db,
  data: {
    userId: string;
    destination: string;
    provider: string;
    kind: AdvisorKind;
    outcome: AdvisorOutcome;
  },
) {
  await db.advisorQuestion.create({ data });
}

/** For the data export: date, destination, kind and outcome. */
export function exportRows(db: Db, userId: string) {
  return db.advisorQuestion.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true, destination: true, kind: true, outcome: true },
  });
}

/** Anonymous monthly aggregate, at most one row per key per day. */
export async function upsertFareMonthSample(
  db: Db,
  s: {
    provider: string;
    origin: string;
    destination: string;
    month: string;
    nights: number;
    capturedOn: string;
    pricedDays: number;
    minCents: number | null;
    medianCents: number | null;
  },
) {
  const capturedOn = new Date(`${s.capturedOn}T00:00:00Z`);
  const key = {
    provider: s.provider,
    origin: s.origin,
    destination: s.destination,
    month: s.month,
    nights: s.nights,
    capturedOn,
  };
  const values = { pricedDays: s.pricedDays, minCents: s.minCents, medianCents: s.medianCents };
  await db.fareMonthSample.upsert({
    where: { provider_origin_destination_month_nights_capturedOn: key },
    create: { ...key, ...values },
    update: values,
  });
}

/** Deletes samples captured before `before` (worker, daily). */
export async function purgeFareMonthSamples(db: Db, before: Date) {
  const r = await db.fareMonthSample.deleteMany({ where: { capturedOn: { lt: before } } });
  return r.count;
}
