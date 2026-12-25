import { isAllowedGuideSource, type GuideSourceFetcher, type Notifier } from '@travelapp/core';
import { visaGuideRepo, type PrismaClient } from '@travelapp/db';
import { buildGuideSourceMessage } from '@travelapp/i18n';
import { notifyAdmins } from './visa-refresh';

export interface GuideSourceDeps {
  db: PrismaClient;
  fetcher: GuideSourceFetcher;
  notifiers: readonly Notifier[];
  siteUrl: string;
  adminEmails: ReadonlySet<string>;
  /** GUIDE_SOURCE_CHECK_DAYS (default 7). */
  intervalDays: number;
  now?: Date;
  log?: (line: string) => void;
  /** Limit the run to these URLs (tests); default: every watched source URL. */
  urls?: string[];
}

export interface GuideSourceSummary {
  ran: boolean;
  reason?: 'locked' | 'not_due';
  checked: number;
  changed: number;
  unreachable: number;
  skipped: number;
  flagged: number;
  notified: number;
}

/**
 * guide-source-check: every GUIDE_SOURCE_CHECK_DAYS, reads each distinct official source URL of
 * the visa guide once (GOV.UK via the Content API, other pages by content hash), stores the
 * result and flags records whose source changed (`source_changed`) or failed 3 runs in a row
 * (`source_unreachable`), then sends one notice to the admins. One run at a time (DB lock).
 * It never edits or publishes content: users keep seeing the last published text.
 */
export async function runGuideSourceCheck(deps: GuideSourceDeps): Promise<GuideSourceSummary> {
  const now = deps.now ?? new Date();
  const log = deps.log ?? console.log;
  const summary: GuideSourceSummary = {
    ran: false,
    checked: 0,
    changed: 0,
    unreachable: 0,
    skipped: 0,
    flagged: 0,
    notified: 0,
  };
  const run = await visaGuideRepo.startSourceRun(deps.db, deps.intervalDays, now);
  if (run === 'locked' || run === 'not_due') {
    summary.reason = run;
    summary.notified = await announceGuideSources(deps);
    return summary;
  }
  summary.ran = true;
  try {
    const hosts = await visaGuideRepo.sourceHosts(deps.db);
    const watched = await visaGuideRepo.watchedSourceUrls(deps.db);
    for (const url of deps.urls ? watched.filter((u) => deps.urls?.includes(u)) : watched) {
      // Only allowlisted official information pages; application systems are never requested.
      if (!isAllowedGuideSource(url, hosts).ok) {
        summary.skipped++;
        continue;
      }
      const previous = await visaGuideRepo.getSnapshot(deps.db, url);
      let result;
      try {
        result = await deps.fetcher.check(url, previous);
      } catch (e) {
        result = { status: 'error' as const, error: e instanceof Error ? e.message : String(e) };
      }
      summary.checked++;
      const { change, flagged } = await visaGuideRepo.applySourceResult(deps.db, url, result, now);
      summary.flagged += flagged;
      if (change === 'changed') summary.changed++;
      if (change === 'failed' && flagged > 0) summary.unreachable++;
      if (change === 'changed' || change === 'failed')
        log(`[guide-sources] ${change}: ${url}${result.error ? ` (${result.error})` : ''}`);
    }
  } finally {
    await visaGuideRepo.finishSourceRun(
      deps.db,
      run.id,
      { checked: summary.checked, changed: summary.changed, failed: summary.unreachable },
      new Date(Math.max(now.getTime(), Date.now())),
    );
  }
  summary.notified = await announceGuideSources(deps);
  return summary;
}

/** One admin notice for runs that found changes or newly unreachable sources. */
export async function announceGuideSources(deps: GuideSourceDeps): Promise<number> {
  const runs = await visaGuideRepo.runsToAnnounce(deps.db);
  if (runs.length === 0) return 0;
  const open = await visaGuideRepo.openSourceFlags(deps.db);
  const sent = await notifyAdmins(
    deps,
    (locale) =>
      buildGuideSourceMessage(locale, {
        changed: open.changed,
        unreachable: open.unreachable,
        url: `${deps.siteUrl}/${locale}/admin/visa-guides`,
      }),
    'guide-sources',
  );
  // The admin queue lists every flagged record, so a run is announced once.
  await visaGuideRepo.markRunsAnnounced(
    deps.db,
    runs.map((r) => r.id),
  );
  return sent;
}
