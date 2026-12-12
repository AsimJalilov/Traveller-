import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { RateLimiter, RedisCache, createFlightProvider, parseTtl } from '@travelapp/core';
import { TelegramClient, createNotifiers } from '@travelapp/core/notify';
import { PrismaTelegramLinkStore, getPrisma, notificationRepo } from '@travelapp/db';
import { pollTelegram } from './telegram';
import { runAlertChecks } from './alerts';
import { QUEUES, parseRedisUrl } from './queues';

const connection = { ...parseRedisUrl(process.env.REDIS_URL), maxRetriesPerRequest: null };

const systemQueue = new Queue(QUEUES.system, { connection });
const alertsQueue = new Queue(QUEUES.alerts, { connection });

const flights = createFlightProvider();
const notifiers = createNotifiers(process.env, {
  onPushGone: (endpoint) => notificationRepo.deletePushEndpoint(getPrisma(), endpoint),
});
const cacheRedis = new Redis({ ...parseRedisUrl(process.env.REDIS_URL), maxRetriesPerRequest: 1 });
const cache = new RedisCache(cacheRedis);
const limiter = new RateLimiter(
  Math.max(1, Number(process.env.PROVIDER_MAX_CONCURRENCY) || 4),
  Math.max(0, Number(process.env.PROVIDER_MIN_INTERVAL_MS) || 0),
);
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

const systemWorker = new Worker(
  QUEUES.system,
  async (job) => {
    if (job.name === 'heartbeat') return { ok: true, at: new Date().toISOString() };
    throw new Error(`Unknown job: ${job.name}`);
  },
  { connection },
);

// One alert run at a time: each run picks the alerts that are due (ALERT_CHECK_INTERVAL_HOURS).
const alertsWorker = new Worker(
  QUEUES.alerts,
  async (job) => {
    if (job.name !== 'check-due-alerts') throw new Error(`Unknown job: ${job.name}`);
    const summary = await runAlertChecks({
      db: getPrisma(),
      flights,
      notifiers,
      cache,
      cacheTtlSeconds: parseTtl(process.env.SEARCH_CACHE_TTL_SECONDS),
      limiter,
      siteUrl,
    });
    if (summary.due > 0) console.log('[alerts] run:', JSON.stringify(summary));
    return summary;
  },
  { connection, concurrency: 1 },
);

for (const w of [systemWorker, alertsWorker]) {
  w.on('failed', (job, err) => console.error(`[worker] job ${job?.name} failed:`, err.message));
}
systemWorker.on('ready', () =>
  console.log(
    `[worker] connected to Redis, listening on ${Object.values(QUEUES).join(', ')}; ` +
      `flights=${flights.name}, notifiers=${notifiers.map((n) => n.name).join('+')}`,
  ),
);

await systemQueue.upsertJobScheduler('heartbeat', { every: 60_000 }, { name: 'heartbeat' });
// The tick is frequent; each alert is still checked only every ALERT_CHECK_INTERVAL_HOURS.
const tickMinutes = Math.max(1, Number(process.env.ALERT_TICK_MINUTES) || 15);
await alertsQueue.upsertJobScheduler(
  'check-due-alerts',
  { every: tickMinutes * 60_000 },
  { name: 'check-due-alerts', opts: { removeOnComplete: 100, removeOnFail: 100 } },
);

// Telegram bot: /start <token> links a chat, /stop unlinks. Polling unless webhook mode is chosen.
const telegramAbort = new AbortController();
if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_UPDATES !== 'webhook') {
  void pollTelegram(
    new TelegramClient(process.env.TELEGRAM_BOT_TOKEN),
    new PrismaTelegramLinkStore(getPrisma()),
    telegramAbort.signal,
  );
}

async function shutdown() {
  console.log('[worker] shutting down…');
  telegramAbort.abort();
  await Promise.all([systemWorker.close(), alertsWorker.close()]);
  await Promise.all([systemQueue.close(), alertsQueue.close()]);
  cacheRedis.disconnect();
  await getPrisma().$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
