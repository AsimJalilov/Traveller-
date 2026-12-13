'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  authorizationText,
  createLetterWriter,
  normalizeIban,
  signatureHash,
  SUCCESS_FEE_PERCENT,
  type Disruption,
  type Reason,
} from '@travelapp/core/compensation';
import { ClaimLimitError, claimRepo, getPrisma } from '@travelapp/db';
import { isLocale } from '@travelapp/i18n';
import { getCurrentUser } from '@/lib/auth/session';
import {
  DISRUPTIONS,
  REASONS,
  readCheckValues,
  runCheck,
  type CheckValues,
} from '@/lib/compensation';
import { todayUtc } from '@/lib/search/search';

export type ClaimFormState = { errors: Record<string, string> } | null;

const CHECK_KEYS: (keyof CheckValues)[] = [
  'flight',
  'date',
  'from',
  'to',
  'type',
  'delay',
  'notice',
  'earlier',
  'later',
  'reason',
  'volunteered',
];

function localeOf(form: FormData) {
  const l = String(form.get('locale') ?? '');
  return isLocale(l) ? l : 'az';
}

async function userOrRedirect(locale: string, next: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/${locale}/sign-in?next=${encodeURIComponent(next)}`);
  return user;
}

/** Creates (or refreshes) a draft claim. Eligibility is re-checked on the server. */
export async function startClaimAction(
  _prev: ClaimFormState,
  form: FormData,
): Promise<ClaimFormState> {
  const locale = localeOf(form);
  const user = await userOrRedirect(locale, `/${locale}/compensation`);
  const values = readCheckValues(
    Object.fromEntries(CHECK_KEYS.map((k) => [k, String(form.get(k) ?? '')])),
  );
  const check = await runCheck(values, todayUtc());
  if (!check.ok) return { errors: { _form: 'notEligible' } };
  const a = check.result.assessment;
  if ((a.outcome !== 'eligible' && a.outcome !== 'reduced') || !a.regime || a.distanceKm === null)
    return { errors: { _form: 'notEligible' } };

  const errors: Record<string, string> = {};
  const name = String(form.get('name') ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 100) errors.name = 'name';
  const bookingRef = String(form.get('bookingRef') ?? '')
    .trim()
    .toUpperCase();
  if (!/^[A-Z0-9]{5,8}$/.test(bookingRef)) errors.bookingRef = 'bookingRef';
  const iban = normalizeIban(String(form.get('iban') ?? ''));
  if (!iban) errors.iban = 'iban';
  if (form.get('consent') !== '1') errors.consent = 'consent';
  if (Object.keys(errors).length || !iban) return { errors };

  const delay =
    values.type === 'delay'
      ? values.delay
        ? Number(values.delay)
        : (check.result.status?.arrivalDelayMinutes ?? null)
      : null;
  const facts = {
    regime: a.regime,
    flightNumber: values.flight.replace(/\s+/g, ''),
    flightDate: values.date,
    from: values.from,
    to: values.to,
    disruption: (DISRUPTIONS as readonly string[]).includes(values.type)
      ? (values.type as Disruption)
      : 'delay',
    reason: (REASONS as readonly string[]).includes(values.reason)
      ? (values.reason as Reason)
      : 'unknown',
    delayMinutes: delay,
    noticeDays: values.notice ? Number(values.notice) : null,
    distanceKm: a.distanceKm,
    amount: a.amount,
    currency: a.currency,
    passengerName: name,
    bookingRef,
  };
  const writer = createLetterWriter();
  const letter = await writer.write(facts);

  let id: string;
  try {
    const r = await claimRepo.createClaim(getPrisma(), user.id, {
      regime: facts.regime,
      flightNumber: facts.flightNumber,
      flightDate: new Date(facts.flightDate),
      fromIata: facts.from,
      toIata: facts.to,
      carrier: check.result.carrier,
      disruption: facts.disruption,
      reason: facts.reason,
      delayMinutes: facts.delayMinutes,
      noticeDays: facts.noticeDays,
      distanceKm: facts.distanceKm,
      amountClaimed: facts.amount,
      currency: facts.currency,
      feePercent: SUCCESS_FEE_PERCENT,
      passengerName: name,
      bookingRef,
      payoutIban: iban,
      letter,
      letterProvider: writer.name,
    });
    if (r.duplicate) redirect(`/${locale}/compensation/claims/${r.id}?toast=duplicate`);
    id = r.id;
  } catch (error) {
    if (error instanceof ClaimLimitError) return { errors: { _form: 'limit' } };
    throw error;
  }
  redirect(`/${locale}/compensation/claims/${id}?toast=created`);
}

export async function signClaimAction(
  _prev: ClaimFormState,
  form: FormData,
): Promise<ClaimFormState> {
  const locale = localeOf(form);
  const id = String(form.get('id') ?? '');
  const user = await userOrRedirect(locale, `/${locale}/compensation/claims/${id}`);
  const db = getPrisma();
  const claim = await claimRepo.getClaim(db, user.id, id);
  if (!claim || claim.status !== 'draft') return { errors: { _form: 'generic' } };
  const errors: Record<string, string> = {};
  const typed = String(form.get('signName') ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  if (typed.toLocaleLowerCase() !== claim.passengerName.toLocaleLowerCase())
    errors.signName = 'signName';
  if (form.get('signConsent') !== '1') errors.signConsent = 'signConsent';
  if (Object.keys(errors).length) return { errors };

  const signedAt = new Date();
  const authorization = authorizationText(
    {
      passengerName: claim.passengerName,
      flightNumber: claim.flightNumber,
      flightDate: claim.flightDate.toISOString().slice(0, 10),
    },
    claim.feePercent,
  );
  const hash = signatureHash({ letter: claim.letter, authorization, name: typed, signedAt });
  await claimRepo.signClaim(db, user.id, id, { name: typed, signedAt, hash });
  revalidatePath('/[locale]/compensation/claims', 'layout');
  redirect(`/${locale}/compensation/claims/${id}?toast=signed`);
}

export async function withdrawClaimAction(form: FormData) {
  const locale = localeOf(form);
  const id = String(form.get('id') ?? '');
  const user = await userOrRedirect(locale, `/${locale}/compensation/claims`);
  await claimRepo.withdrawClaim(getPrisma(), user.id, id);
  revalidatePath('/[locale]/compensation/claims', 'layout');
  redirect(`/${locale}/compensation/claims/${id}?toast=withdrawn`);
}
