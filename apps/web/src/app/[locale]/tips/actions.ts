'use server';
import { revalidatePath } from 'next/cache';
import { REQUEST_LIMITS, validateTipReport, type TipFieldError } from '@travelapp/core';
import { TravelTipError, getPrisma, travelTipRepo } from '@travelapp/db';
import { isLocale, type Locale } from '@travelapp/i18n';
import { getCurrentUser, getViewerPassport } from '@/lib/auth/session';
import {
  parseTipParams,
  submitTip,
  toTipCard,
  travelTipsEnabled,
  visaFor,
  type TipCard,
} from '@/lib/travel-tips';
import { withinLimit } from '@/lib/rate-limit';

export type TipFormState = null | {
  errors?: TipFieldError[];
  /** Request-level error (phone_required, rate_limited, …). */
  error?: string;
  ok?: { id: string };
  /** Bumps on every answer so the client can move focus to the summary again. */
  at?: number;
};

export type TipActionResult =
  | { ok: true; helpfulCount?: number; voted?: boolean; hidden?: boolean }
  | { ok: false; error: string; errors?: TipFieldError[] };

const refresh = () => {
  revalidatePath('/[locale]/tips', 'layout');
  revalidatePath('/[locale]/country/[slug]', 'layout');
};

async function signedIn() {
  if (!travelTipsEnabled()) return null;
  return getCurrentUser();
}

function formRaw(form: FormData): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  for (const f of ['countryCode', 'city', 'category', 'title', 'body', 'language'])
    raw[f] = String(form.get(f) ?? '');
  const y = String(form.get('visitYear') ?? '');
  const m = String(form.get('visitMonth') ?? '');
  raw.visitedMonth = y && m ? `${y}-${m.padStart(2, '0')}` : '';
  raw.declarations = ['ownExperience', 'noPersonalData'].filter(
    (d) => form.get(`declare_${d}`) === 'on',
  );
  return raw;
}

/** New tip or edit (hidden `id`): every check runs on the server; refused text is never saved. */
export async function submitTipAction(_prev: TipFormState, form: FormData): Promise<TipFormState> {
  const at = Date.now();
  const user = await signedIn();
  if (!user) return { error: 'unauthorized', at };
  const editId = String(form.get('id') ?? '') || undefined;
  const acceptTerms = form.get('acceptTerms') === 'on';
  const r = await submitTip(user, formRaw(form), { editId, acceptTerms });
  if (r.ok) {
    refresh();
    return { ok: { id: r.id }, at };
  }
  if (r.error === 'tip_refused') return { errors: r.errors ?? [], at };
  if (r.error === 'terms_required')
    return { errors: [{ field: 'terms', code: 'termsRequired' }], at };
  // The daily publish limit uses the shared limiter; say which limit it was.
  if (r.error === 'rate_limited' && !editId) {
    const status = await travelTipRepo.authorStatus(getPrisma(), user.id);
    if (status.todayCount >= 3) return { error: 'daily_limit', at };
  }
  return { error: r.error, at };
}

function fail(e: unknown): TipActionResult {
  if (e instanceof TravelTipError) return { ok: false, error: e.code };
  console.error('[tips] action failed', e instanceof Error ? e.message : e);
  return { ok: false, error: 'actionError' };
}

export async function voteTipAction(id: string, on: boolean): Promise<TipActionResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: 'unauthorized' };
  if (!(await withinLimit(REQUEST_LIMITS.travelTipVote, `user:${user.id}`)))
    return { ok: false, error: 'rate_limited' };
  try {
    const r = await travelTipRepo.setVote(getPrisma(), id, user.id, on);
    return { ok: true, helpfulCount: r.helpfulCount, voted: r.voted };
  } catch (e) {
    return fail(e);
  }
}

export async function reportTipAction(
  id: string,
  raw: { reason: string; details: string },
): Promise<TipActionResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: 'unauthorized' };
  const parsed = validateTipReport(raw);
  if (!parsed.ok) return { ok: false, error: 'invalid', errors: parsed.errors };
  if (!(await withinLimit(REQUEST_LIMITS.travelTipReport, `user:${user.id}`)))
    return { ok: false, error: 'rate_limited' };
  try {
    const r = await travelTipRepo.reportTip(getPrisma(), id, user.id, parsed.value);
    if (r.hidden) refresh();
    return { ok: true, hidden: r.hidden };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTipAction(id: string): Promise<TipActionResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: 'unauthorized' };
  try {
    await travelTipRepo.deleteTip(getPrisma(), id, user.id);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** "Daha çox göstər": the next page of the same list. */
export async function loadMoreTipsAction(
  params: Record<string, string>,
  cursor: string,
  locale: string,
): Promise<{ items: TipCard[]; nextCursor: string | null }> {
  if (!travelTipsEnabled()) return { items: [], nextCursor: null };
  const user = await getCurrentUser().catch(() => null);
  const p = parseTipParams(params);
  const l: Locale = isLocale(locale) ? locale : 'az';
  const r = await travelTipRepo.listTips(
    getPrisma(),
    {
      country: p.country,
      cityKey: p.city,
      category: p.category,
      language: p.lang,
      terms: p.terms,
      sort: p.sort,
      cursor,
    },
    { userId: user?.id ?? null },
  );
  const visa = await visaFor(await getViewerPassport(), r.items);
  return {
    items: r.items.map((t) => toTipCard(t, l, { terms: p.terms, visa })),
    nextCursor: r.nextCursor,
  };
}
