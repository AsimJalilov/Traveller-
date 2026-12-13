import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { ProviderNotConfiguredError, ProviderNotImplementedError } from '../providers/errors';
import { addPeriod, type BillingPeriod, type SubscriptionStatus } from './plans';

export interface CheckoutInput {
  userId: string;
  email: string | null;
  period: BillingPeriod;
  locale: string;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutSession {
  id: string;
  url: string;
}

/** A provider event, already verified, in our terms. */
export interface BillingEvent {
  /** Provider's event id: events are applied once. */
  eventId: string;
  userId: string;
  externalId: string;
  customerId: string | null;
  period: BillingPeriod;
  status: SubscriptionStatus;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
}

export class InvalidWebhookError extends Error {
  constructor(reason: string) {
    super(`Invalid billing webhook: ${reason}`);
    this.name = 'InvalidWebhookError';
  }
}

/**
 * A payment provider. Card data never reaches us: checkout happens on the provider's page and
 * we only store the subscription's id, status and period end.
 */
export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: CheckoutInput): Promise<CheckoutSession>;
  /** Verifies and parses a webhook. Returns null for events we don't use. */
  parseWebhook(rawBody: string, headers: Headers): Promise<BillingEvent | null>;
  /** Stops renewal; Premium stays until the paid period ends. */
  cancelAtPeriodEnd(externalId: string): Promise<void>;
  resume(externalId: string): Promise<void>;
  /** Ends the subscription now (account deletion). */
  cancelNow(externalId: string): Promise<void>;
}

// ---------- Mock ----------

/**
 * Test payments: checkout is a page on our own site that confirms with a signed token, so the
 * whole flow runs without keys. Refused in production unless ALLOW_MOCK_PAYMENTS=1.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock';
  constructor(
    private readonly secret: string,
    private readonly siteUrl: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  sign(payload: string) {
    return createHmac('sha256', this.secret).update(payload).digest('base64url');
  }

  /** Token carried by the test checkout page: what was bought, by whom, signed. */
  token(i: { userId: string; period: BillingPeriod; session: string }) {
    const payload = Buffer.from(JSON.stringify(i)).toString('base64url');
    return `${payload}.${this.sign(payload)}`;
  }

  readToken(token: string): { userId: string; period: BillingPeriod; session: string } | null {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const want = Buffer.from(this.sign(payload));
    const got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
    try {
      const v = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<string, unknown>;
      if (typeof v.userId !== 'string' || typeof v.session !== 'string') return null;
      if (v.period !== 'monthly' && v.period !== 'yearly') return null;
      return { userId: v.userId, period: v.period, session: v.session };
    } catch {
      return null;
    }
  }

  async createCheckout(i: CheckoutInput): Promise<CheckoutSession> {
    const session = `mock_cs_${randomUUID()}`;
    const t = this.token({ userId: i.userId, period: i.period, session });
    const url = `${this.siteUrl}/${i.locale}/premium/test-checkout?t=${encodeURIComponent(t)}`;
    return { id: session, url };
  }

  /** The event a completed test checkout produces. */
  completedEvent(token: string): BillingEvent | null {
    const v = this.readToken(token);
    if (!v) return null;
    return {
      eventId: `mock_evt_${v.session}`,
      userId: v.userId,
      externalId: `mock_sub_${v.session}`,
      customerId: null,
      period: v.period,
      status: 'active',
      currentPeriodEnd: addPeriod(this.now(), v.period),
      cancelAtPeriodEnd: false,
    };
  }

  async parseWebhook(): Promise<BillingEvent | null> {
    // Test payments are confirmed on the test checkout page, never by webhook.
    throw new InvalidWebhookError('mock provider has no webhooks');
  }
  async cancelAtPeriodEnd() {}
  async resume() {}
  async cancelNow() {}
}

// ---------- Stripe ----------

type Fetch = typeof fetch;
const STRIPE_API = 'https://api.stripe.com/v1';
const SIGNATURE_TOLERANCE_S = 300;

/** Stripe Checkout (subscription mode) + webhooks, over the REST API. */
export class StripePaymentProvider implements PaymentProvider {
  readonly name = 'stripe';
  constructor(
    private readonly cfg: {
      secretKey: string;
      webhookSecret: string;
      priceMonthly: string;
      priceYearly: string;
    },
    private readonly fetchImpl: Fetch = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private async call(method: 'GET' | 'POST' | 'DELETE', path: string, form?: URLSearchParams) {
    const res = await this.fetchImpl(`${STRIPE_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.cfg.secretKey}`,
        ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      },
      body: form?.toString(),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const err = json.error as { message?: string } | undefined;
      throw new Error(
        `Stripe ${method} ${path} failed (${res.status}): ${err?.message ?? 'error'}`,
      );
    }
    return json;
  }

  async createCheckout(i: CheckoutInput): Promise<CheckoutSession> {
    const f = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': i.period === 'monthly' ? this.cfg.priceMonthly : this.cfg.priceYearly,
      'line_items[0][quantity]': '1',
      client_reference_id: i.userId,
      'subscription_data[metadata][userId]': i.userId,
      'subscription_data[metadata][period]': i.period,
      success_url: i.successUrl,
      cancel_url: i.cancelUrl,
      locale: ['az', 'ru', 'tr', 'en'].includes(i.locale) ? i.locale : 'auto',
    });
    if (i.email) f.set('customer_email', i.email);
    const s = await this.call('POST', '/checkout/sessions', f);
    if (typeof s.id !== 'string' || typeof s.url !== 'string')
      throw new Error('Stripe checkout session without url');
    return { id: s.id, url: s.url };
  }

  /** Stripe-Signature: t=<unix>,v1=<hex hmac of "t.body">. */
  verify(rawBody: string, header: string | null) {
    if (!header) throw new InvalidWebhookError('missing signature');
    const parts = Object.fromEntries(
      header.split(',').map((p) => {
        const [k, ...v] = p.split('=');
        return [k?.trim() ?? '', v.join('=')];
      }),
    );
    const t = Number(parts.t);
    const sigs = header
      .split(',')
      .filter((p) => p.trim().startsWith('v1='))
      .map((p) => p.trim().slice(3));
    if (!Number.isFinite(t) || sigs.length === 0) throw new InvalidWebhookError('bad signature');
    if (Math.abs(this.now().getTime() / 1000 - t) > SIGNATURE_TOLERANCE_S)
      throw new InvalidWebhookError('stale signature');
    const want = createHmac('sha256', this.cfg.webhookSecret)
      .update(`${t}.${rawBody}`)
      .digest('hex');
    const ok = sigs.some(
      (s) => s.length === want.length && timingSafeEqual(Buffer.from(s), Buffer.from(want)),
    );
    if (!ok) throw new InvalidWebhookError('signature mismatch');
  }

  async parseWebhook(rawBody: string, headers: Headers): Promise<BillingEvent | null> {
    this.verify(rawBody, headers.get('stripe-signature'));
    let evt: { id?: string; type?: string; data?: { object?: Record<string, unknown> } };
    try {
      evt = JSON.parse(rawBody) as typeof evt;
    } catch {
      throw new InvalidWebhookError('bad json');
    }
    const obj = evt.data?.object;
    if (!evt.id || !obj) throw new InvalidWebhookError('no event object');
    // Subscription events carry everything we need; checkout completion is followed by one.
    if (
      evt.type !== 'customer.subscription.created' &&
      evt.type !== 'customer.subscription.updated' &&
      evt.type !== 'customer.subscription.deleted'
    )
      return null;
    const meta = (obj.metadata ?? {}) as Record<string, string>;
    if (!meta.userId) return null;
    const items = (obj.items as { data?: Array<Record<string, unknown>> } | undefined)?.data;
    // Newer API versions moved the period end onto the item.
    const end = Number(obj.current_period_end ?? items?.[0]?.current_period_end);
    if (!Number.isFinite(end)) throw new InvalidWebhookError('no period end');
    const priceId = (items?.[0]?.price as { id?: string } | undefined)?.id;
    const period: BillingPeriod =
      priceId === this.cfg.priceYearly || meta.period === 'yearly' ? 'yearly' : 'monthly';
    return {
      eventId: evt.id,
      userId: meta.userId,
      externalId: String(obj.id),
      customerId: typeof obj.customer === 'string' ? obj.customer : null,
      period,
      status: mapStripeStatus(evt.type, String(obj.status), Boolean(obj.cancel_at_period_end)),
      currentPeriodEnd: new Date(end * 1000),
      cancelAtPeriodEnd: Boolean(obj.cancel_at_period_end),
    };
  }

  async cancelAtPeriodEnd(id: string) {
    await this.call(
      'POST',
      `/subscriptions/${encodeURIComponent(id)}`,
      new URLSearchParams({ cancel_at_period_end: 'true' }),
    );
  }
  async resume(id: string) {
    await this.call(
      'POST',
      `/subscriptions/${encodeURIComponent(id)}`,
      new URLSearchParams({ cancel_at_period_end: 'false' }),
    );
  }
  async cancelNow(id: string) {
    await this.call('DELETE', `/subscriptions/${encodeURIComponent(id)}`);
  }
}

export function mapStripeStatus(
  type: string | undefined,
  status: string,
  cancelAtPeriodEnd: boolean,
): SubscriptionStatus {
  if (type === 'customer.subscription.deleted') return 'expired';
  switch (status) {
    case 'active':
    case 'trialing':
      return cancelAtPeriodEnd ? 'canceled' : 'active';
    case 'past_due':
      return 'past_due';
    default:
      // incomplete, incomplete_expired, unpaid, canceled, paused
      return 'expired';
  }
}

// ---------- Local AZN (stub) ----------

/** Placeholder for a local AZN card acquirer; implemented once one is chosen. */
export class AznPaymentProvider implements PaymentProvider {
  readonly name = 'azn';
  async createCheckout(): Promise<CheckoutSession> {
    throw new ProviderNotImplementedError('AznPaymentProvider', 'createCheckout');
  }
  async parseWebhook(): Promise<BillingEvent | null> {
    throw new ProviderNotImplementedError('AznPaymentProvider', 'parseWebhook');
  }
  async cancelAtPeriodEnd() {
    throw new ProviderNotImplementedError('AznPaymentProvider', 'cancelAtPeriodEnd');
  }
  async resume() {
    throw new ProviderNotImplementedError('AznPaymentProvider', 'resume');
  }
  async cancelNow() {
    throw new ProviderNotImplementedError('AznPaymentProvider', 'cancelNow');
  }
}

// ---------- Factory ----------

export type PaymentProviderName = 'mock' | 'stripe' | 'azn';

/**
 * Providers offered at checkout. PAYMENT_PROVIDERS is a comma list (default "mock"); "azn" is
 * listed only when explicitly enabled, since its adapter is still a stub.
 */
export function enabledPaymentProviders(
  env: Record<string, string | undefined> = process.env,
): PaymentProviderName[] {
  const raw = (env.PAYMENT_PROVIDERS ?? 'mock').split(',').map((s) => s.trim());
  const out = raw.filter((p): p is PaymentProviderName => ['mock', 'stripe', 'azn'].includes(p));
  if (out.includes('mock') && env.NODE_ENV === 'production' && env.ALLOW_MOCK_PAYMENTS !== '1')
    return out.filter((p) => p !== 'mock');
  return [...new Set(out)];
}

export function createPaymentProvider(
  name: PaymentProviderName,
  env: Record<string, string | undefined> = process.env,
): PaymentProvider {
  switch (name) {
    case 'mock': {
      if (env.NODE_ENV === 'production' && env.ALLOW_MOCK_PAYMENTS !== '1')
        throw new Error('Mock payments are disabled in production (set ALLOW_MOCK_PAYMENTS=1)');
      const secret = env.PAYMENT_MOCK_SECRET ?? env.FIELD_ENCRYPTION_KEY ?? 'dev-mock-payments';
      return new MockPaymentProvider(secret, env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000');
    }
    case 'stripe': {
      for (const k of [
        'STRIPE_SECRET_KEY',
        'STRIPE_WEBHOOK_SECRET',
        'STRIPE_PRICE_MONTHLY',
        'STRIPE_PRICE_YEARLY',
      ])
        if (!env[k]) throw new ProviderNotConfiguredError('Stripe', k);
      return new StripePaymentProvider({
        secretKey: env.STRIPE_SECRET_KEY ?? '',
        webhookSecret: env.STRIPE_WEBHOOK_SECRET ?? '',
        priceMonthly: env.STRIPE_PRICE_MONTHLY ?? '',
        priceYearly: env.STRIPE_PRICE_YEARLY ?? '',
      });
    }
    case 'azn':
      return new AznPaymentProvider();
  }
}
