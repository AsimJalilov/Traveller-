import 'server-only';
import { pickLocalized, summarizeProgress, type ChecklistProgressSummary } from '@travelapp/core';
import { checklistRepo, getPrisma } from '@travelapp/db';
import type { Locale } from '@travelapp/i18n';

export interface ChecklistItemView {
  id: string;
  label: string;
  description: string | null;
  required: boolean;
}

export interface ChecklistView {
  id: string;
  destinationCode: string;
  slug: string;
  intro: string | null;
  sourceUrl: string;
  appointmentUrl: string | null;
  appointmentProvider: string | null;
  waitlistInfo: string | null;
  lastVerifiedAt: Date;
  items: ChecklistItemView[];
  /** Ids the current user ticked (empty for guests). */
  checked: string[];
}

export async function getChecklistView(
  passport: string,
  destinationCode: string,
  locale: Locale,
  userId: string | null,
): Promise<ChecklistView | null> {
  try {
    const db = getPrisma();
    const c = await checklistRepo.getChecklist(db, passport, destinationCode);
    if (!c) return null;
    const checked = userId ? await checklistRepo.checkedItemIds(db, userId, c.id) : [];
    return {
      id: c.id,
      destinationCode: c.destinationCode,
      slug: c.destination.slug,
      intro: pickLocalized(c.intro, locale),
      sourceUrl: c.sourceUrl,
      appointmentUrl: c.appointmentUrl,
      appointmentProvider: c.appointmentProvider,
      waitlistInfo: pickLocalized(c.waitlistInfo, locale),
      lastVerifiedAt: c.lastVerifiedAt,
      items: c.items.map((i) => ({
        id: i.id,
        label: pickLocalized(i.label, locale) ?? '—',
        description: pickLocalized(i.description, locale),
        required: i.required,
      })),
      checked,
    };
  } catch (error) {
    console.error('[checklist] failed to load', error);
    return null;
  }
}

export interface ChecklistSummaryView {
  destinationCode: string;
  slug: string;
  lastVerifiedAt: Date;
  itemCount: number;
  progress: ChecklistProgressSummary | null;
}

export async function listChecklistSummaries(
  passport: string,
  userId: string | null,
): Promise<ChecklistSummaryView[] | null> {
  try {
    const db = getPrisma();
    const [lists, checked] = await Promise.all([
      checklistRepo.listChecklistsForPassport(db, passport),
      userId ? checklistRepo.checkedItemIds(db, userId) : Promise.resolve([]),
    ]);
    return lists.map((c) => ({
      destinationCode: c.destinationCode,
      slug: c.destination.slug,
      lastVerifiedAt: c.lastVerifiedAt,
      itemCount: c.items.length,
      progress: userId ? summarizeProgress(c.items, checked) : null,
    }));
  } catch (error) {
    console.error('[checklist] failed to list', error);
    return null;
  }
}

/** Whether a checklist exists (for the country page CTA). Never throws. */
export async function hasChecklist(passport: string, destinationCode: string) {
  try {
    return !!(await checklistRepo.getChecklist(getPrisma(), passport, destinationCode));
  } catch {
    return false;
  }
}

/** Slugs of destinations with a checklist for the default (anonymous) passport, for the sitemap. */
export async function listChecklistSlugs(passport = 'AZ'): Promise<string[]> {
  try {
    const lists = await checklistRepo.listChecklistsForPassport(getPrisma(), passport);
    return lists.map((c) => c.destination.slug);
  } catch {
    return [];
  }
}
