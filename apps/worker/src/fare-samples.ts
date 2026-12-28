import { advisorRepo, type PrismaClient } from '@travelapp/db';

/** "Ən ucuz vaxt" monthly samples are kept this long (owner decision 4). */
export const FARE_SAMPLE_KEEP_DAYS = 400;

/** Deletes anonymous `FareMonthSample` rows captured more than 400 days ago. */
export async function purgeFareMonthSamples(db: PrismaClient, now = new Date()) {
  const before = new Date(now.getTime() - FARE_SAMPLE_KEEP_DAYS * 86_400_000);
  before.setUTCHours(0, 0, 0, 0);
  return { deleted: await advisorRepo.purgeFareMonthSamples(db, before) };
}
