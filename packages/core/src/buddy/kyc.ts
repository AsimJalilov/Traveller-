import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { ProviderNotConfiguredError } from '../providers/errors';

/**
 * Identity verification (document + selfie) runs at the KYC provider. We keep only the outcome:
 * status, whether the person is 18+, and when it was decided. No document data, no birth date.
 */
export type KycStatus = 'started' | 'approved' | 'declined' | 'resubmission' | 'review' | 'expired';

export interface KycSession {
  sessionId: string;
  /** Where the user completes the check (the provider's hosted flow). */
  url: string;
}

export interface KycDecision {
  sessionId: string;
  status: Exclude<KycStatus, 'started'>;
  /** Read once to compute 18+; never stored. */
  dateOfBirth: string | null;
}

export interface KycProvider {
  readonly name: string;
  startSession(i: { userId: string; locale: string; returnUrl: string }): Promise<KycSession>;
  /** Verifies the webhook signature and returns the decision (null for events we ignore). */
  parseWebhook(rawBody: string, headers: Headers): KycDecision | null;
}

export class KycSignatureError extends Error {
  constructor() {
    super('Invalid KYC webhook signature');
  }
}

/** Whole years between a YYYY-MM-DD birth date and `now` are at least 18. */
export function isAdult(dateOfBirth: string | null, now = new Date()): boolean | null {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null;
  const [y, m, d] = dateOfBirth.split('-').map(Number) as [number, number, number];
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d)) age--;
  return age >= 18;
}

/**
 * Development only: the "provider" is a page in this app where the tester picks the outcome.
 * Refused in production unless ALLOW_MOCK_KYC=1 (never set that in production).
 */
export class MockKycProvider implements KycProvider {
  readonly name = 'mock';
  constructor(private readonly siteUrl: string) {}
  async startSession(i: { userId: string; locale: string }) {
    const sessionId = `mock-${randomUUID()}`;
    return { sessionId, url: `${this.siteUrl}/${i.locale}/buddy/verify/mock?session=${sessionId}` };
  }
  parseWebhook(): KycDecision | null {
    return null; // decisions come from the mock page, not a webhook
  }
}

type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

const VERIFF_STATUS: Record<string, KycDecision['status']> = {
  approved: 'approved',
  declined: 'declined',
  resubmission_requested: 'resubmission',
  review: 'review',
  expired: 'expired',
  abandoned: 'expired',
};

/**
 * Veriff (https://devdocs.veriff.com): POST /v1/sessions creates the hosted flow; the decision
 * webhook is signed with HMAC-SHA256 of the raw body (X-HMAC-SIGNATURE, hex) using the shared
 * secret. Turn on "date of birth" in the integration so 18+ can be checked.
 */
export class VeriffKycProvider implements KycProvider {
  readonly name = 'veriff';
  constructor(
    private readonly apiKey: string,
    private readonly sharedSecret: string,
    private readonly baseUrl = 'https://stationapi.veriff.com',
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {}

  async startSession(i: { userId: string; returnUrl: string }) {
    const res = await this.fetchImpl(`${this.baseUrl}/v1/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-AUTH-CLIENT': this.apiKey },
      // vendorData is our opaque user id; no name or other personal data is sent from our side.
      body: JSON.stringify({ verification: { callback: i.returnUrl, vendorData: i.userId } }),
    });
    if (!res.ok) throw new Error(`Veriff HTTP ${res.status}`);
    const body = (await res.json()) as { verification?: { id?: unknown; url?: unknown } };
    const id = body.verification?.id;
    const url = body.verification?.url;
    if (typeof id !== 'string' || typeof url !== 'string') throw new Error('Veriff: bad response');
    return { sessionId: id, url };
  }

  parseWebhook(rawBody: string, headers: Headers): KycDecision | null {
    const got = headers.get('x-hmac-signature') ?? '';
    const want = createHmac('sha256', this.sharedSecret).update(rawBody).digest('hex');
    const a = Buffer.from(got.toLowerCase());
    const b = Buffer.from(want);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new KycSignatureError();
    const body = JSON.parse(rawBody) as {
      verification?: { id?: unknown; status?: unknown; person?: { dateOfBirth?: unknown } };
    };
    const v = body.verification;
    const status = typeof v?.status === 'string' ? VERIFF_STATUS[v.status] : undefined;
    if (!v || typeof v.id !== 'string' || !status) return null;
    const dob = v.person?.dateOfBirth;
    return { sessionId: v.id, status, dateOfBirth: typeof dob === 'string' ? dob : null };
  }
}

/** KYC_PROVIDER=mock (default outside production) | veriff. */
export function createKycProvider(
  env: Record<string, string | undefined> = process.env,
): KycProvider | null {
  const siteUrl = (env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const name = env.KYC_PROVIDER || (env.NODE_ENV === 'production' ? 'none' : 'mock');
  if (name === 'none') return null;
  if (name === 'mock') {
    if (env.NODE_ENV === 'production' && env.ALLOW_MOCK_KYC !== '1') return null;
    return new MockKycProvider(siteUrl);
  }
  if (name === 'veriff') {
    if (!env.VERIFF_API_KEY)
      throw new ProviderNotConfiguredError('VeriffKycProvider', 'VERIFF_API_KEY');
    if (!env.VERIFF_SHARED_SECRET)
      throw new ProviderNotConfiguredError('VeriffKycProvider', 'VERIFF_SHARED_SECRET');
    return new VeriffKycProvider(
      env.VERIFF_API_KEY,
      env.VERIFF_SHARED_SECRET,
      env.VERIFF_BASE_URL || undefined,
    );
  }
  throw new Error(`Unknown KYC_PROVIDER "${name}" (expected none | mock | veriff)`);
}
