import { ProviderNotConfiguredError } from '../providers/errors';
import { feeSplit } from './engine';
import { authorizationText } from './letter';

export type ClaimStatus =
  | 'draft'
  | 'signed'
  | 'needs_contact'
  | 'submitted'
  | 'airline_replied'
  | 'paid'
  | 'payout_sent'
  | 'rejected'
  | 'escalated'
  | 'withdrawn';

/**
 * What an admin may move a claim to. Sending (signed/needs_contact → submitted) is done only by
 * the worker, after the passenger signed; draft/signed/withdrawn belong to the passenger.
 */
export const ADMIN_TRANSITIONS: Readonly<Record<ClaimStatus, readonly ClaimStatus[]>> = {
  draft: [],
  signed: [],
  needs_contact: ['rejected'],
  submitted: ['airline_replied', 'paid', 'rejected', 'escalated'],
  airline_replied: ['paid', 'rejected', 'escalated'],
  escalated: ['airline_replied', 'paid', 'rejected'],
  paid: ['payout_sent'],
  payout_sent: [],
  rejected: ['escalated'],
  withdrawn: [],
};

export function canAdminTransition(from: ClaimStatus, to: ClaimStatus): boolean {
  return ADMIN_TRANSITIONS[from].includes(to);
}

/** Steps the passenger is told about. Their own actions (sign, withdraw) are not echoed back. */
export const NOTIFY_STATUSES: readonly ClaimStatus[] = [
  'needs_contact',
  'submitted',
  'airline_replied',
  'paid',
  'payout_sent',
  'rejected',
  'escalated',
];

/** Money received from the airline → the agreed fee, the rest to the passenger (minor units). */
export function settle(receivedMinor: number, feePercent: number) {
  if (!Number.isInteger(receivedMinor) || receivedMinor <= 0)
    throw new RangeError('receivedMinor must be a positive integer');
  if (!Number.isInteger(feePercent) || feePercent < 0 || feePercent > 50)
    throw new RangeError('feePercent must be an integer between 0 and 50');
  const { fee, payout } = feeSplit(receivedMinor, feePercent / 100);
  return { receivedMinor, feeMinor: fee, payoutMinor: payout };
}

/** Airline contacts older than this are not used for sending until an admin re-verifies them. */
export const CONTACT_MAX_AGE_DAYS = 30;

export function isContactUsable(
  c: { claimsEmail: string | null; lastVerifiedAt: Date } | null,
  now = new Date(),
): c is { claimsEmail: string; lastVerifiedAt: Date } {
  if (!c?.claimsEmail) return false;
  return now.getTime() - c.lastVerifiedAt.getTime() <= CONTACT_MAX_AGE_DAYS * 86_400_000;
}

export interface SubmissionFacts {
  claimId: string;
  passengerName: string;
  bookingRef: string;
  flightNumber: string;
  flightDate: string; // YYYY-MM-DD
  fromIata: string;
  toIata: string;
  letter: string;
  signatureName: string;
  signedAt: Date;
  signatureHash: string;
  /** The fee in the authorisation the passenger signed. */
  feePercent: number;
}

export interface ClaimEmail {
  to: string;
  replyTo: string | null;
  subject: string;
  text: string;
  /** Stable key so a retried send is not delivered twice by providers that support it. */
  idempotencyKey: string;
}

/** The message the airline receives: the signed letter plus the signed authorisation. */
export function buildSubmissionEmail(
  f: SubmissionFacts,
  to: string,
  replyTo: string | null,
  /** The platform's account for the airline's payment (CLAIMS_PAYMENT_DETAILS). */
  paymentDetails: string | null = null,
): ClaimEmail {
  const auth = authorizationText(f, f.feePercent);
  const text = [
    f.letter.trim(),
    '',
    '---',
    'AUTHORISATION (signed electronically by the passenger)',
    auth,
    '',
    `Signed by: ${f.signatureName}`,
    `Signed at: ${f.signedAt.toISOString()}`,
    `Document fingerprint (SHA-256): ${f.signatureHash}`,
    `Our reference: ${f.claimId}`,
    replyTo ? `Please reply to: ${replyTo}` : '',
    paymentDetails ? `Please pay the compensation to: ${paymentDetails}` : '',
  ]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n')
    .trim();
  return {
    to,
    replyTo,
    subject: `Compensation claim — flight ${f.flightNumber} on ${f.flightDate} (${f.fromIata}–${f.toIata}), booking ${f.bookingRef}, passenger ${f.passengerName}`,
    text,
    idempotencyKey: `claim-${f.claimId}`,
  };
}

export interface ClaimMailer {
  readonly name: string;
  /** Returns the provider's message id. */
  send(m: ClaimEmail): Promise<string>;
}

/** Mock: nothing leaves the machine; logs only the recipient domain and the claim reference. */
export class ConsoleClaimMailer implements ClaimMailer {
  readonly name = 'console';
  readonly sent: ClaimEmail[] = [];
  constructor(private readonly log: (line: string) => void = console.log) {}
  async send(m: ClaimEmail) {
    this.sent.push(m);
    this.log(`[claims:console] would send ${m.idempotencyKey} to *@${m.to.split('@')[1] ?? '?'}`);
    return `console-${m.idempotencyKey}`;
  }
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Sends through Resend from the platform's claims address. */
export class ResendClaimMailer implements ClaimMailer {
  readonly name = 'resend';
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {}
  async send(m: ClaimEmail) {
    const res = await this.fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': m.idempotencyKey,
      },
      body: JSON.stringify({
        from: this.from,
        to: [m.to],
        ...(m.replyTo ? { reply_to: m.replyTo } : {}),
        subject: m.subject,
        text: m.text,
      }),
    });
    if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
    const body = (await res.json()) as { id?: unknown };
    return typeof body.id === 'string' ? body.id : 'resend';
  }
}

/**
 * CLAIMS_MAILER=console (default without keys) | resend.
 * Resend needs RESEND_API_KEY and CLAIMS_FROM (or EMAIL_FROM).
 */
export function createClaimMailer(
  env: Record<string, string | undefined> = process.env,
): ClaimMailer {
  const name = env.CLAIMS_MAILER ?? (env.RESEND_API_KEY ? 'resend' : 'console');
  if (name === 'console') return new ConsoleClaimMailer();
  if (name === 'resend') {
    const from = env.CLAIMS_FROM || env.EMAIL_FROM;
    if (!env.RESEND_API_KEY)
      throw new ProviderNotConfiguredError('ResendClaimMailer', 'RESEND_API_KEY');
    if (!from) throw new ProviderNotConfiguredError('ResendClaimMailer', 'CLAIMS_FROM');
    return new ResendClaimMailer(env.RESEND_API_KEY, from);
  }
  throw new Error(`Unknown CLAIMS_MAILER "${name}" (expected console | resend)`);
}
