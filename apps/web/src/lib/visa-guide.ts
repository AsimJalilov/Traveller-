import 'server-only';
import {
  DEFAULT_VISA_KIND,
  formView,
  mergeGuide,
  pickLocalized,
  trackerStep,
  type AssistantGuide,
  type FormView,
  type MergedGuide,
  type TrackerPosition,
} from '@travelapp/core';
import { checklistRepo, getPrisma, visaApplicationRepo, visaGuideRepo } from '@travelapp/db';
import { formatMoney, type Locale } from '@travelapp/i18n';
import type { ChecklistItemView } from './checklist';

export interface GuideView {
  guide: MergedGuide;
  form: FormView | null;
  groupCode: string | null;
}

/**
 * The published guide for a destination in one language: shared Schengen + country, or the
 * country's own (US, GB). Null when nothing is published; 'error' when it could not be read.
 * Drafts and unpublished edits are never read here.
 */
export async function getGuideView(
  passport: string,
  destinationCode: string,
  locale: Locale,
  visaKind: string = DEFAULT_VISA_KIND,
): Promise<GuideView | null | 'error'> {
  try {
    const p = await visaGuideRepo.publishedGuide(getPrisma(), passport, destinationCode, visaKind);
    if (!p) return null;
    const guide = mergeGuide(p.shared, p.country, locale);
    if (!guide) return null;
    return { guide, form: p.form ? formView(p.form, locale) : null, groupCode: p.groupCode };
  } catch (error) {
    console.error('[visa-guide] failed to load', error);
    return 'error';
  }
}

/** The destination is covered by the guide (a draft exists): "being prepared" + official link. */
export async function guidePlanned(
  passport: string,
  destinationCode: string,
): Promise<{ officialUrl: string | null } | null> {
  try {
    return await visaGuideRepo.guideRecordLink(getPrisma(), passport, destinationCode);
  } catch {
    return null;
  }
}

/** Destinations with a published guide (Visa tab chips, country page link). Never throws. */
export async function guideDestinations(passport: string): Promise<Set<string>> {
  try {
    return await visaGuideRepo.publishedGuideDestinations(getPrisma(), passport);
  } catch {
    return new Set();
  }
}

export interface SharedChecklistView {
  id: string;
  intro: string | null;
  items: ChecklistItemView[];
  checked: string[];
}

/** Shared group documents (e.g. Schengen) shown before a member's own list, or null. */
export async function getSharedChecklistView(
  passport: string,
  destinationCode: string,
  locale: Locale,
  userId: string | null,
): Promise<SharedChecklistView | null> {
  try {
    const db = getPrisma();
    const [group] = await visaGuideRepo.groupsOf(db, destinationCode);
    if (!group) return null;
    const c = await checklistRepo.getGroupChecklist(db, passport, group);
    if (!c || c.items.length === 0) return null;
    return {
      id: c.id,
      intro: pickLocalized(c.intro, locale),
      items: c.items.map((i) => ({
        id: i.id,
        label: pickLocalized(i.label, locale) ?? '—',
        description: pickLocalized(i.description, locale),
        required: i.required,
      })),
      checked: userId ? await checklistRepo.checkedItemIds(db, userId, c.id) : [],
    };
  } catch (error) {
    console.error('[visa-guide] shared checklist failed', error);
    return null;
  }
}

export interface ApplicationView {
  id: string;
  destinationCode: string;
  visaKind: string;
  documentsReady: boolean;
  appointmentBooked: boolean;
  appointmentDate: string | null;
  applied: boolean;
  decision: 'pending' | 'approved' | 'refused' | 'withdrawn';
  remindAppointment: boolean;
  position: TrackerPosition;
}

export function applicationView(a: visaApplicationRepo.VisaApplicationRecord): ApplicationView {
  return {
    id: a.id,
    destinationCode: a.destinationCode,
    visaKind: a.visaKind,
    documentsReady: !!a.documentsReadyAt,
    appointmentBooked: !!a.appointmentBookedAt,
    appointmentDate: a.appointmentDate?.toISOString().slice(0, 10) ?? null,
    applied: !!a.appliedAt,
    decision: a.decision,
    remindAppointment: a.remindAppointment,
    position: trackerStep(a),
  };
}

export async function trackerFor(userId: string, destinationCode: string) {
  const db = getPrisma();
  const [app, active] = await Promise.all([
    visaApplicationRepo.activeApplicationFor(db, userId, destinationCode),
    visaApplicationRepo.countActive(db, userId),
  ]);
  return { application: app ? applicationView(app) : null, active };
}

/** Published guide facts for the AI helper (never drafts). */
export function assistantGuide(
  view: GuideView | null | 'error',
  locale: Locale,
): AssistantGuide | null {
  if (!view || view === 'error') return null;
  const g = view.guide;
  return {
    steps: g.steps.map((s) => ({ title: s.title, text: s.text })),
    mistakes: g.mistakes.map((m) => ({ wrong: m.wrong, right: m.right })),
    fees: g.fees.map((f) => ({
      category: f.category,
      amount:
        f.amountCents !== null && f.currency
          ? formatMoney(locale, f.amountCents, f.currency)
          : null,
      processing: f.processing,
    })),
    formName: view.form?.name ?? null,
    sources: g.sources,
  };
}

/** Country slugs for a set of destination codes (application list links). */
export async function slugsFor(codes: string[]): Promise<Map<string, string>> {
  if (!codes.length) return new Map();
  const rows = await getPrisma().country.findMany({
    where: { code: { in: codes } },
    select: { code: true, slug: true },
  });
  return new Map(rows.map((r) => [r.code, r.slug]));
}
