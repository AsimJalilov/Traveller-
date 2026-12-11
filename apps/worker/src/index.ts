import { Queue, Worker } from 'bullmq';
import { QUEUES, parseRedisUrl } from './queues';

const connection = { ...parseRedisUrl(process.env.REDIS_URL), maxRetriesPerRequest: null };

const systemQueue = new Queue(QUEUES.system, { connection });

const worker = new Worker(
  QUEUES.system,
  async (job) => {
    if (job.name === 'heartbeat') return { ok: true, at: new Date().toISOString() };
    throw new Error(`Unknown job: ${job.name}`);
  },
  { connection },
);

worker.on('ready', () =>
  console.log('[worker] connected to Redis, listening on', Object.values(QUEUES)),
);
worker.on('failed', (job, err) => console.error(`[worker] job ${job?.name} failed:`, err.message));

// Repeating heartbeat proves the scheduler works end-to-end. Price checks plug in here in Phase 4.
await systemQueue.upsertJobScheduler('heartbeat', { every: 60_000 }, { name: 'heartbeat' });

async function shutdown() {
  console.log('[worker] shutting down…');
  await worker.close();
  await systemQueue.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
