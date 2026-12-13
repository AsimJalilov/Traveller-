import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  FREE,
  PREMIUM,
  MockPaymentProvider,
  StripePaymentProvider,
  InvalidWebhookError,
  addPeriod,
  createPaymentProvider,
  enabledPaymentProviders,
  entitlementsFor,
  isPremiumActive,
  mapStripeStatus,
  priceFor,
  yearlySavingPercent,
} from './index';

const now = new Date('2026-12-13T12:00:00Z');
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);

describe('isPremiumActive / entitlements', () => {
  it('active and cancelled subscriptions last until the period ends', () => {
    expect(isPremiumActive({ status: 'active', currentPeriodEnd: days(10) }, now)).toBe(true);
    expect(isPremiumActive({ status: 'canceled', currentPeriodEnd: days(1) }, now)).toBe(true);
    expect(isPremiumActive({ status: 'canceled', currentPeriodEnd: days(-1) }, now)).toBe(false);
    expect(isPremiumActive({ status: 'active', currentPeriodEnd: days(-1) }, now)).toBe(false);
  });
  it('past due keeps a short grace period; expired never counts', () => {
    expect(isPremiumActive({ status: 'past_due', currentPeriodEnd: days(-2) }, now)).toBe(true);
    expect(isPremiumActive({ status: 'past_due', currentPeriodEnd: days(-4) }, now)).toBe(false);
    expect(isPremiumActive({ status: 'expired', currentPeriodEnd: days(30) }, now)).toBe(false);
    expect(isPremiumActive(null, now)).toBe(false);
  });
  it('premium gives more of everything', () => {
    expect(entitlementsFor(null, now)).toBe(FREE);
    expect(entitlementsFor({ status: 'active', currentPeriodEnd: days(5) }, now)).toBe(PREMIUM);
    for (const k of ['maxActiveAlerts', 'maxReminders', 'assistantPerDay'] as const)
      expect(PREMIUM[k]).toBeGreaterThan(FREE[k]);
    expect(PREMIUM.alertCheckHours).toBeLessThan(FREE.alertCheckHours);
  });
});

describe('prices', () => {
  it('uses defaults and env overrides', () => {
    expect(priceFor('stripe', {})).toEqual({ currency: 'USD', monthly: 499, yearly: 3999 });
    expect(priceFor('azn', { PREMIUM_AZN_MONTHLY: '900' }).monthly).toBe(900);
    expect(priceFor('azn', { PREMIUM_AZN_MONTHLY: 'abc' }).monthly).toBe(849);
  });
  it('computes the yearly saving', () => {
    expect(yearlySavingPercent({ currency: 'USD', monthly: 500, yearly: 4000 })).toBe(33);
    expect(yearlySavingPercent({ currency: 'USD', monthly: 100, yearly: 2000 })).toBe(0);
  });
  it('adds a calendar period', () => {
    expect(addPeriod(new Date('2026-01-15T00:00:00Z'), 'monthly').toISOString()).toBe(
      '2026-02-15T00:00:00.000Z',
    );
    expect(addPeriod(new Date('2026-01-15T00:00:00Z'), 'yearly').toISOString()).toBe(
      '2027-01-15T00:00:00.000Z',
    );
  });
});

describe('provider selection', () => {
  it('drops mock payments in production unless allowed', () => {
    expect(enabledPaymentProviders({})).toEqual(['mock']);
    expect(
      enabledPaymentProviders({ PAYMENT_PROVIDERS: 'stripe,mock', NODE_ENV: 'production' }),
    ).toEqual(['stripe']);
    expect(
      enabledPaymentProviders({
        PAYMENT_PROVIDERS: 'mock',
        NODE_ENV: 'production',
        ALLOW_MOCK_PAYMENTS: '1',
      }),
    ).toEqual(['mock']);
    expect(enabledPaymentProviders({ PAYMENT_PROVIDERS: 'stripe, paypal' })).toEqual(['stripe']);
    expect(() => createPaymentProvider('mock', { NODE_ENV: 'production' })).toThrow(/disabled/);
  });
  it('stripe needs its keys', () => {
    expect(() => createPaymentProvider('stripe', { STRIPE_SECRET_KEY: 'sk' })).toThrow(
      /STRIPE_WEBHOOK_SECRET/,
    );
  });
});

describe('MockPaymentProvider', () => {
  const p = new MockPaymentProvider('secret', 'https://app.test', () => now);
  it('round-trips a signed checkout and rejects tampering', async () => {
    const s = await p.createCheckout({
      userId: 'u1',
      email: null,
      period: 'yearly',
      locale: 'az',
      successUrl: '',
      cancelUrl: '',
    });
    expect(s.url).toMatch(/^https:\/\/app\.test\/az\/premium\/test-checkout\?t=/);
    const t = decodeURIComponent(new URL(s.url).searchParams.get('t') ?? '');
    const e = p.completedEvent(t);
    expect(e).toMatchObject({ userId: 'u1', period: 'yearly', status: 'active' });
    expect(e?.currentPeriodEnd.toISOString()).toBe('2027-12-13T12:00:00.000Z');
    const [payload] = t.split('.');
    const forged = Buffer.from(
      JSON.stringify({ userId: 'u2', period: 'yearly', session: 'x' }),
    ).toString('base64url');
    expect(p.completedEvent(`${forged}.${t.split('.')[1]}`)).toBeNull();
    expect(p.completedEvent(`${payload}.bad`)).toBeNull();
    expect(new MockPaymentProvider('other', '').completedEvent(t)).toBeNull();
  });
});

describe('StripePaymentProvider', () => {
  const cfg = {
    secretKey: 'sk_test',
    webhookSecret: 'whsec',
    priceMonthly: 'price_m',
    priceYearly: 'price_y',
  };
  const sign = (body: string, t = Math.floor(now.getTime() / 1000)) =>
    `t=${t},v1=${createHmac('sha256', 'whsec').update(`${t}.${body}`).digest('hex')}`;
  const evt = (type: string, obj: Record<string, unknown>) =>
    JSON.stringify({ id: 'evt_1', type, data: { object: obj } });
  const sub = {
    id: 'sub_1',
    customer: 'cus_1',
    status: 'active',
    cancel_at_period_end: false,
    metadata: { userId: 'u1', period: 'monthly' },
    items: { data: [{ price: { id: 'price_y' }, current_period_end: 1_800_000_000 }] },
  };

  it('creates a subscription checkout with the user reference', async () => {
    let body = '';
    const fake = (async (url: string, init: RequestInit) => {
      expect(url).toBe('https://api.stripe.com/v1/checkout/sessions');
      body = String(init.body);
      return new Response(JSON.stringify({ id: 'cs_1', url: 'https://checkout.stripe.com/x' }));
    }) as unknown as typeof fetch;
    const p = new StripePaymentProvider(cfg, fake, () => now);
    const s = await p.createCheckout({
      userId: 'u1',
      email: 'a@b.c',
      period: 'yearly',
      locale: 'az',
      successUrl: 'https://s',
      cancelUrl: 'https://c',
    });
    expect(s).toEqual({ id: 'cs_1', url: 'https://checkout.stripe.com/x' });
    const f = new URLSearchParams(body);
    expect(f.get('mode')).toBe('subscription');
    expect(f.get('line_items[0][price]')).toBe('price_y');
    expect(f.get('subscription_data[metadata][userId]')).toBe('u1');
    expect(f.get('customer_email')).toBe('a@b.c');
  });

  it('reports Stripe errors', async () => {
    const fake = (async () =>
      new Response(JSON.stringify({ error: { message: 'No such price' } }), {
        status: 400,
      })) as unknown as typeof fetch;
    await expect(new StripePaymentProvider(cfg, fake).cancelNow('sub_1')).rejects.toThrow(
      /No such price/,
    );
  });

  it('verifies signatures and maps subscription events', async () => {
    const p = new StripePaymentProvider(cfg, fetch, () => now);
    const body = evt('customer.subscription.updated', sub);
    const e = await p.parseWebhook(body, new Headers({ 'stripe-signature': sign(body) }));
    expect(e).toMatchObject({
      eventId: 'evt_1',
      userId: 'u1',
      externalId: 'sub_1',
      customerId: 'cus_1',
      period: 'yearly',
      status: 'active',
    });
    expect(e?.currentPeriodEnd.getTime()).toBe(1_800_000_000_000);
    await expect(
      p.parseWebhook(body, new Headers({ 'stripe-signature': sign(body + ' ') })),
    ).rejects.toThrow(InvalidWebhookError);
    await expect(
      p.parseWebhook(
        body,
        new Headers({ 'stripe-signature': sign(body, Math.floor(now.getTime() / 1000) - 600) }),
      ),
    ).rejects.toThrow(/stale/);
    await expect(p.parseWebhook(body, new Headers())).rejects.toThrow(/missing/);
    const other = evt('invoice.paid', {});
    expect(
      await p.parseWebhook(other, new Headers({ 'stripe-signature': sign(other) })),
    ).toBeNull();
  });

  it('maps statuses', () => {
    expect(mapStripeStatus('customer.subscription.updated', 'active', true)).toBe('canceled');
    expect(mapStripeStatus('customer.subscription.updated', 'past_due', false)).toBe('past_due');
    expect(mapStripeStatus('customer.subscription.updated', 'unpaid', false)).toBe('expired');
    expect(mapStripeStatus('customer.subscription.deleted', 'active', false)).toBe('expired');
  });
});
