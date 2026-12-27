'use server';
import { revalidatePath } from 'next/cache';
import {
  REQUEST_LIMITS,
  validateDiscountCodeInput,
  validateDiscountReport,
  type FieldErrors,
} from '@travelapp/core';
import { DiscountCodeError, discountCodeRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import { discountCodesEnabled, parseListParams, toCard, type CardCode } from '@/lib/discount-codes';
import { clientIp, withinLimit } from '@/lib/rate-limit';

export type DcFormState = null | {
  errors?: FieldErrors;
  matches?: Record<string, string>;
  /** Code-level error (phone_required, duplicate, rate_limited, …). */
  error?: string;
  duplicateId?: string;
  ok?: { id: string; status: 'pending' | 'published' };
};

export type DcActionResult =
  | { ok: true; code?: string; hidden?: boolean }
  | { ok: false; error: string; errors?: FieldErrors; matches?: Record<string, string> };

const refresh = () => revalidatePath('/[locale]/discount-codes', 'layout');

async function signedIn() {
  if (!discountCodesEnabled()) return null;
  return getCurrentUser();
}

function fail(e: unknown): DcActionResult {
  if (e instanceof DiscountCodeError)
    return { ok: false, error: e.code, errors: e.extra.errors, matches: e.extra.matches };
  console.error('[discount-codes] action failed', e instanceof Error ? e.message : e);
  return { ok: false, error: 'actionError' };
}

function formRaw(form: FormData) {
  const raw: Record<string, unknown> = {};
  for (const f of ['category', 'brand', 'code', 'validUntil', 'percent', 'conditions', 'kind'])
    raw[f] = String(form.get(f) ?? '');
  for (const d of ['transferable', 'notPaid', 'free'])
    raw[`declare_${d}`] = form.get(`declare_${d}`) === 'on';
  return raw;
}

export async function createCodeAction(_prev: DcFormState, form: FormData): Promise<DcFormState> {
  const user = await signedIn();
  if (!user) return { error: 'unauthorized' };
  const parsed = validateDiscountCodeInput(formRaw(form));
  const status = await discountCodeRepo.posterStatus(getPrisma(), user.id);
  const acceptTerms = form.get('acceptTerms') === 'on';
  if (!parsed.ok) {
    const errors = { ...parsed.errors };
    if (!status.termsAccepted && !acceptTerms) errors.terms = 'termsRequired';
    return { errors, matches: parsed.matches };
  }
  if (!status.termsAccepted && !acceptTerms) return { errors: { terms: 'termsRequired' } };
  if (!(await withinLimit(REQUEST_LIMITS.discountCodeCreate, `user:${user.id}`)))
    return { error: 'daily_limit' };
  try {
    const r = await discountCodeRepo.createCode(getPrisma(), user.id, parsed.data, { acceptTerms });
    refresh();
    return { ok: r };
  } catch (e) {
    if (e instanceof DiscountCodeError)
      return e.code === 'terms_required'
        ? { errors: { terms: 'termsRequired' } }
        : { error: e.code, duplicateId: e.extra.id };
    throw e;
  }
}

export async function editCodeAction(_prev: DcFormState, form: FormData): Promise<DcFormState> {
  const user = await signedIn();
  if (!user) return { error: 'unauthorized' };
  if (!(await withinLimit(REQUEST_LIMITS.discountCodeEdit, `user:${user.id}`)))
    return { error: 'rate_limited' };
  const id = String(form.get('id') ?? '');
  const raw: Record<string, unknown> = { validUntil: String(form.get('validUntil') ?? '') };
  if (form.get('locked') !== '1')
    for (const f of ['brand', 'percent', 'conditions']) raw[f] = String(form.get(f) ?? '');
  try {
    await discountCodeRepo.editCode(getPrisma(), id, user.id, raw);
    refresh();
    return { ok: { id, status: 'published' } };
  } catch (e) {
    if (e instanceof DiscountCodeError) {
      if (e.code === 'invalid' || e.code === 'locked_after_reveal')
        return {
          errors: e.extra.errors,
          matches: e.extra.matches,
          error: e.code === 'invalid' ? undefined : e.code,
        };
      return { error: e.code };
    }
    throw e;
  }
}

export async function withdrawCodeAction(id: string): Promise<DcActionResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: 'unauthorized' };
  try {
    await discountCodeRepo.withdrawCode(getPrisma(), id, user.id);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function revealCodeAction(id: string): Promise<DcActionResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: 'unauthorized' };
  if (
    !(await withinLimit(REQUEST_LIMITS.discountCodeReveal, `user:${user.id}`)) ||
    !(await withinLimit(REQUEST_LIMITS.discountCodeRevealIp, `ip:${await clientIp()}`))
  )
    return { ok: false, error: 'rate_limited' };
  try {
    const r = await discountCodeRepo.revealCode(getPrisma(), id, user.id);
    return { ok: true, code: r.code };
  } catch (e) {
    return fail(e);
  }
}

export async function claimCodeAction(id: string): Promise<DcActionResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: 'unauthorized' };
  if (!(await withinLimit(REQUEST_LIMITS.discountCodeClaim, `user:${user.id}`)))
    return { ok: false, error: 'rate_limited' };
  try {
    const r = await discountCodeRepo.claimCode(getPrisma(), id, user.id);
    return { ok: true, code: r.code };
  } catch (e) {
    return fail(e);
  }
}

export async function feedbackAction(
  id: string,
  result: 'worked' | 'failed',
): Promise<DcActionResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: 'unauthorized' };
  if (result !== 'worked' && result !== 'failed') return { ok: false, error: 'invalid' };
  if (!(await withinLimit(REQUEST_LIMITS.discountCodeFeedback, `user:${user.id}`)))
    return { ok: false, error: 'rate_limited' };
  try {
    await discountCodeRepo.setFeedback(getPrisma(), id, user.id, result);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function reportCodeAction(
  id: string,
  raw: { reason: string; details: string },
): Promise<DcActionResult> {
  const user = await signedIn();
  if (!user) return { ok: false, error: 'unauthorized' };
  const parsed = validateDiscountReport(raw);
  if (!parsed.ok)
    return { ok: false, error: 'invalid', errors: parsed.errors, matches: parsed.matches };
  if (!(await withinLimit(REQUEST_LIMITS.discountCodeReport, `user:${user.id}`)))
    return { ok: false, error: 'rate_limited' };
  try {
    const r = await discountCodeRepo.reportCode(getPrisma(), id, user.id, parsed.data);
    if (r.hidden) refresh();
    return { ok: true, hidden: r.hidden };
  } catch (e) {
    return fail(e);
  }
}

/** "Daha çox göstər": the next page of the same list. */
export async function loadMoreAction(
  params: Record<string, string>,
  cursor: string,
  locale: string,
): Promise<{ items: CardCode[]; nextCursor: string | null }> {
  if (!discountCodesEnabled()) return { items: [], nextCursor: null };
  const user = await getCurrentUser().catch(() => null);
  const p = parseListParams(params);
  const r = await discountCodeRepo.listCodes(
    getPrisma(),
    { ...p, cursor },
    { userId: user?.id ?? null },
  );
  const l = isLocale(locale) ? locale : 'az';
  return { items: r.items.map((c) => toCard(c, l)), nextCursor: r.nextCursor };
}
