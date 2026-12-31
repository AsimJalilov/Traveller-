import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import {
  CachedRates,
  RateLimiter,
  createCurrencyRateProvider,
  createVisaRuleSource,
  parseAdminEmails,
  RedisCache,
  createAvailabilityProvider,
  createFlightProvider,
  createGuideSourceFetcher,
  parseGuideCheckDays,
  parseTtl,
  bookingChangePollHours,
  flightAlertsEnabled,
  flightStatusDailyCap,
} from '@travelapp/core';
import { TelegramClient, createNotifiers } from '@travelapp/core/notify';
import { PrismaTelegramLinkStore, getPrisma, notificationRepo } from '@travelapp/db';
import { pollTelegram } from './telegram';
import { runAlertChecks } from './alerts';
import { runTripReminders } from './trips';
import { runDueReminders, runOfficialAvailability, runSlotFanout } from './visa';
import { runBuddyNotifications } from './buddy';
import { runExpenseNotices } from './expenses';
import { runClaimNotifications, runClaimSubmissions } from './claims';
import { createClaimMailer, createFlightStatusProvider } from '@travelapp/core/compensation';
import { createBookingChangeProvider } from '@travelapp/core/booking';
import {
  RedisDailyCounter,
  runBookingChangeNotices,
  runBookingChangePoll,
  runFlightStatusChecks,
} from './flight-alerts';
import { QUEUES, parseRedisUrl } from './queues';
import { parseRefreshDays, runVisaRefreshIfDue } from './visa-refresh';
import { flushMonitoring, initMonitoring, reportError } from './monitoring';
import { runGuideSourceCheck } from './guide-sources';
import { runApplicationReminders } from './visa-applications';
import { runPassportReminders } from './passport';
import { runHolidayReminders } from './holidays';
import { runDiscountCodeDaily, runDiscountCodeNotices } from './discount-codes';
import { runTravelTipNotices, runTravelTipsPurge } from './travel-tips';
import { purgeFareMonthSamples } from './fare-samples';

const monitoring = initMonitoring();

const connection = { ...parseRedisUrl(process.env.REDIS_URL), maxRetriesPerRequest: null };

const systemQueue = new Queue(QUEUES.system, { connection });
const alertsQueue = new Queue(QUEUES.alerts, { connection });
const visaQueue = new Queue(QUEUES.visa, { connection });

const flights = createFlightProvider();
const rates = new CachedRates(createCurrencyRateProvider(process.env), 6 * 3_600_000, (e) =>
  console.warn('[rates] using fallback rates:', e instanceof Error ? e.message : e),
);
const notifiers = createNotifiers(process.env, {
  onPushGone: (endpoint) => notificationRepo.deletePushEndpoint(getPrisma(), endpoint),
});
const cacheRedis = new Redis({ ...parseRedisUrl(process.env.REDIS_URL), maxRetriesPerRequest: 1 });
const cache = new RedisCache(cacheRedis);
const limiter = new RateLimiter(
  Math.max(1, Number(process.env.PROVIDER_MAX_CONCURRENCY) || 4),
  Math.max(0, Number(process.env.PROVIDER_MIN_INTERVAL_MS) || 0),
);
// Official appointment availability: off unless an official API is configured (never scraping).
const availability = createAvailabilityProvider();
const availabilityEveryMs =
  Math.max(5, Number(process.env.APPOINTMENT_POLL_MINUTES) || 15) * 60_000;
let lastAvailabilityRun = 0;
const claimMailer = createClaimMailer();
const claimsReplyTo = process.env.CLAIMS_REPLY_TO || null;
// VISA_REFRESH_SOURCE: sherpa (default, SHERPA_API_KEY) | evisas (EVISAS_API_URL, EVISAS_API_KEY).
// Only official partner APIs are used; owner/admin-entered rules are never overwritten.
const visaSource = createVisaRuleSource(process.env);
const visaRefreshDays = parseRefreshDays(process.env.VISA_REFRESH_DAYS);
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
// Visa guide sources: allowlisted official pages only (GOV.UK via its Content API), robots.txt
// respected; a change flags records for admins and never publishes anything.
const guideFetcher = createGuideSourceFetcher(process.env);
const guideCheckDays = parseGuideCheckDays(process.env.GUIDE_SOURCE_CHECK_DAYS);
// Canlı uçuş bildirişləri: FlightStatusProvider (mock | aerodatabox) and Duffel airline changes.
const flightStatus = (() => {
  try {
    return createFlightStatusProvider(process.env);
  } catch (e) {
    console.warn('[flight-status] off:', e instanceof Error ? e.message : e);
    return null;
  }
})();
const flightAlertsOn = flightAlertsEnabled(process.env) && flightStatus !== null;
const flightCounter = new RedisDailyCounter(cacheRedis);
const flightLimiter = new RateLimiter(
  1,
  Math.max(0, Number(process.env.FLIGHT_STATUS_MIN_INTERVAL_MS ?? 1000) || 0),
);
const bookingChanges = (() => {
  try {
    return createBookingChangeProvider(process.env);
  } catch (e) {
    console.warn('[booking-changes] off:', e instanceof Error ? e.message : e);
    return null;
  }
})();

const systemWorker = new Worker(
  QUEUES.system,
  async (job) => {
    if (job.name === 'heartbeat') return { ok: true, at: new Date().toISOString() };
    if (job.name === 'visa-refresh') {
      // Checked hourly; each passport is refreshed only every VISA_REFRESH_DAYS (default 15).
      const result = await runVisaRefreshIfDue({
        db: getPrisma(),
        source: visaSource,
        notifiers,
        siteUrl,
        intervalDays: visaRefreshDays,
        adminEmails: parseAdminEmails(process.env.ADMIN_EMAILS),
      });
      if (result.runs.length || result.notified)
        console.log('[visa-refresh]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'guide-source-check') {
      // Checked hourly; runs every GUIDE_SOURCE_CHECK_DAYS (default 7), one run at a time.
      const result = await runGuideSourceCheck({
        db: getPrisma(),
        fetcher: guideFetcher,
        notifiers,
        siteUrl,
        intervalDays: guideCheckDays,
        adminEmails: parseAdminEmails(process.env.ADMIN_EMAILS),
      });
      if (result.ran || result.notified) console.log('[guide-sources]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'visa-application-reminders') {
      // Hourly; "appointment tomorrow" from 09:00 Asia/Baku, once per application.
      const result = await runApplicationReminders({ db: getPrisma(), notifiers, siteUrl });
      if (result.due) console.log('[visa-applications]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'passport-reminders') {
      // Hourly; 9 / 6 / 3 months before passport expiry from 09:00 Asia/Baku, once per step.
      const result = await runPassportReminders({ db: getPrisma(), notifiers, siteUrl });
      if (result.due || result.failed) console.log('[passport]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'fare-month-samples-purge') {
      // Daily 03:40 Baku: anonymous "Ən ucuz vaxt" samples older than 400 days.
      const result = await purgeFareMonthSamples(getPrisma());
      if (result.deleted) console.log('[fare-samples]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'holiday-reminders') {
      // Hourly; 8 / 6 weeks before a published rest span from 10:00 Asia/Baku (opt-in), once per step.
      if (process.env.HOLIDAYS_ENABLED === 'false') return { skipped: true };
      const result = await runHolidayReminders({ db: getPrisma(), notifiers, siteUrl, cache });
      if (result.due || result.failed) console.log('[holidays]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'trip-reminders') {
      // Hourly; sends from 09:00 Asia/Baku, each trip step once (TripReminderLog).
      const result = await runTripReminders({
        db: getPrisma(),
        flights,
        notifiers,
        cache,
        cacheTtlSeconds: parseTtl(process.env.SEARCH_CACHE_TTL_SECONDS),
        limiter,
        rates,
        siteUrl,
      });
      if (result.reminders || result.prices || result.failed)
        console.log('[trips]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'discount-codes-expire') {
      // Daily 03:10 Asia/Baku: expiry, "probably not working", 180-day purge, expiring notices.
      const result = await runDiscountCodeDaily({ db: getPrisma() });
      console.log('[discount-codes]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'discount-code-notices') {
      // Every 10 min: approved / rejected / hidden / expiring; claimed merged, once a day.
      const result = await runDiscountCodeNotices({ db: getPrisma(), notifiers, siteUrl });
      if (result.notified || result.failed) console.log('[discount-codes]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'flight-status') {
      // Every 5 min: due tracked flights (cadence by departure), then booking-change notices.
      const changes = await runBookingChangeNotices({ db: getPrisma(), notifiers, siteUrl });
      if (!flightAlertsOn || !flightStatus) return { skipped: true, changes };
      const result = await runFlightStatusChecks({
        db: getPrisma(),
        notifiers,
        siteUrl,
        provider: flightStatus,
        cache,
        counter: flightCounter,
        dailyCap: flightStatusDailyCap(process.env),
        limiter: flightLimiter,
      });
      if (result.due || changes.notified)
        console.log('[flight-status]', JSON.stringify({ ...result, changes }));
      return { ...result, changes };
    }
    if (job.name === 'booking-changes') {
      // Hourly: re-read airline-initiated changes of upcoming bookings (webhook fallback).
      if (!bookingChanges) return { skipped: true };
      const result = await runBookingChangePoll({
        db: getPrisma(),
        provider: bookingChanges,
        everyHours: bookingChangePollHours(process.env),
      });
      if (result.checked || result.failed) console.log('[booking-changes]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'travel-tips-purge') {
      // Daily 03:20 Asia/Baku: hidden tips 180 days after the status change.
      const result = await runTravelTipsPurge({ db: getPrisma() });
      console.log('[tips]', JSON.stringify(result));
      return result;
    }
    if (job.name === 'travel-tip-notices') {
      // Every 10 min: hidden after reports / hidden by admin / restored, in the author's language.
      const result = await runTravelTipNotices({ db: getPrisma(), notifiers, siteUrl });
      if (result.notified || result.failed) console.log('[tips]', JSON.stringify(result));
      return result;
    }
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
      rates,
      siteUrl,
    });
    if (summary.due > 0) console.log('[alerts] run:', JSON.stringify(summary));
    return summary;
  },
  { connection, concurrency: 1 },
);

// Every minute: due reminders, then fan-out of new free-slot reports.
const visaWorker = new Worker(
  QUEUES.visa,
  async (job) => {
    if (job.name !== 'visa-tick') throw new Error(`Unknown job: ${job.name}`);
    const deps = { db: getPrisma(), notifiers, siteUrl };
    let official = null;
    if (availability && Date.now() - lastAvailabilityRun >= availabilityEveryMs) {
      lastAvailabilityRun = Date.now();
      official = await runOfficialAvailability({ ...deps, provider: availability });
    }
    const reminders = await runDueReminders(deps);
    const slots = await runSlotFanout(deps);
    // Compensation claims: send signed ones, then tell passengers about new steps.
    const claimDeps = {
      ...deps,
      mailer: claimMailer,
      replyTo: claimsReplyTo,
      paymentDetails: process.env.CLAIMS_PAYMENT_DETAILS || null,
    };
    const claims = await runClaimSubmissions(claimDeps);
    const claimNotices = await runClaimNotifications(claimDeps);
    // Travel buddy: new join requests and answers.
    const buddy = await runBuddyNotifications(deps);
    // Trip expense split: expenses that involve members (merged over 10 min) and settle-ups.
    const expenses = await runExpenseNotices(deps);
    if (
      reminders.due ||
      slots.reports ||
      official?.added ||
      claims.sent ||
      claimNotices.notified ||
      buddy.notified ||
      expenses.notified ||
      expenses.failed
    )
      console.log(
        '[visa] tick:',
        JSON.stringify({ reminders, slots, official, claims, claimNotices, buddy, expenses }),
      );
    return { reminders, slots, official, claims, claimNotices, buddy, expenses };
  },
  { connection, concurrency: 1 },
);

for (const w of [systemWorker, alertsWorker, visaWorker]) {
  w.on('failed', (job, err) => {
    console.error(`[worker] job ${job?.name} failed:`, err.message);
    reportError(err, { job: job?.name });
  });
}
systemWorker.on('ready', () =>
  console.log(
    `[worker] connected to Redis, listening on ${Object.values(QUEUES).join(', ')}; ` +
      `flights=${flights.name}, notifiers=${notifiers.map((n) => n.name).join('+')}, ` +
      `appointments=${availability?.name ?? 'none (user reports only)'}, claims=${claimMailer.name}, flightStatus=${flightAlertsOn ? (flightStatus?.name ?? 'off') : 'off'}, bookingChanges=${bookingChanges?.name ?? 'off'}, sentry=${monitoring ? 'on' : 'off'}`,
  ),
);

await systemQueue.upsertJobScheduler('heartbeat', { every: 60_000 }, { name: 'heartbeat' });
if (process.env.VISA_REFRESH !== 'off')
  await systemQueue.upsertJobScheduler(
    'visa-refresh',
    { every: 60 * 60_000, immediately: true },
    { name: 'visa-refresh', opts: { removeOnComplete: 50, removeOnFail: 50 } },
  );
else await systemQueue.removeJobScheduler('visa-refresh');
// Trip reminders (Səfərlərim): departure, checklist, hotel and price updates every 3–4 days.
await systemQueue.upsertJobScheduler(
  'trip-reminders',
  { every: 60 * 60_000 },
  { name: 'trip-reminders', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
if (process.env.GUIDE_SOURCE_CHECK !== 'off')
  await systemQueue.upsertJobScheduler(
    'guide-source-check',
    { every: 60 * 60_000 },
    { name: 'guide-source-check', opts: { removeOnComplete: 50, removeOnFail: 50 } },
  );
else await systemQueue.removeJobScheduler('guide-source-check');
await systemQueue.upsertJobScheduler(
  'visa-application-reminders',
  { every: 60 * 60_000 },
  { name: 'visa-application-reminders', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
await systemQueue.upsertJobScheduler(
  'passport-reminders',
  { every: 60 * 60_000 },
  { name: 'passport-reminders', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
await systemQueue.upsertJobScheduler(
  'holiday-reminders',
  { every: 60 * 60_000 },
  { name: 'holiday-reminders', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
await systemQueue.upsertJobScheduler(
  'fare-month-samples-purge',
  { pattern: '40 3 * * *', tz: 'Asia/Baku' },
  { name: 'fare-month-samples-purge', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
// Endirim kodları (DISCOUNT_CODES_ENABLED=false turns the section off; jobs still tidy up).
await systemQueue.upsertJobScheduler(
  'discount-codes-expire',
  { pattern: '10 3 * * *', tz: 'Asia/Baku' },
  { name: 'discount-codes-expire', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
await systemQueue.upsertJobScheduler(
  'discount-code-notices',
  { every: 10 * 60_000 },
  { name: 'discount-code-notices', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
// Səyyah məsləhətləri (TRAVEL_TIPS_ENABLED=false hides the section; jobs still tidy up).
await systemQueue.upsertJobScheduler(
  'travel-tips-purge',
  { pattern: '20 3 * * *', tz: 'Asia/Baku' },
  { name: 'travel-tips-purge', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
await systemQueue.upsertJobScheduler(
  'travel-tip-notices',
  { every: 10 * 60_000 },
  { name: 'travel-tip-notices', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
// Canlı uçuş bildirişləri: tracked flights every 5 min, Duffel change fallback hourly.
await systemQueue.upsertJobScheduler(
  'flight-status',
  { every: 5 * 60_000 },
  { name: 'flight-status', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
await systemQueue.upsertJobScheduler(
  'booking-changes',
  { every: 60 * 60_000 },
  { name: 'booking-changes', opts: { removeOnComplete: 50, removeOnFail: 50 } },
);
// The tick is frequent; each alert is still checked only every ALERT_CHECK_INTERVAL_HOURS.
const tickMinutes = Math.max(1, Number(process.env.ALERT_TICK_MINUTES) || 15);
await alertsQueue.upsertJobScheduler(
  'check-due-alerts',
  { every: tickMinutes * 60_000 },
  { name: 'check-due-alerts', opts: { removeOnComplete: 100, removeOnFail: 100 } },
);

await visaQueue.upsertJobScheduler(
  'visa-tick',
  { every: 60_000 },
  { name: 'visa-tick', opts: { removeOnComplete: 100, removeOnFail: 100 } },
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
  await Promise.all([systemWorker.close(), alertsWorker.close(), visaWorker.close()]);
  await Promise.all([systemQueue.close(), alertsQueue.close(), visaQueue.close()]);
  cacheRedis.disconnect();
  await getPrisma().$disconnect();
  await flushMonitoring();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
