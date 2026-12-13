import { NextResponse } from 'next/server';
import {
  InvalidWebhookError,
  createPaymentProvider,
  enabledPaymentProviders,
  type PaymentProviderName,
} from '@travelapp/core/billing';
import { billingRepo, getPrisma } from '@travelapp/db';

/** Provider webhooks (Stripe today). Verified by signature; each event is applied once. */
export async function POST(req: Request, ctx: RouteContext<'/api/billing/webhook/[provider]'>) {
  const { provider } = await ctx.params;
  const name = provider as PaymentProviderName;
  if (name === 'mock' || !enabledPaymentProviders().includes(name))
    return NextResponse.json({ error: 'unknown provider' }, { status: 404 });
  const raw = await req.text();
  try {
    const event = await createPaymentProvider(name).parseWebhook(raw, req.headers);
    if (event) await billingRepo.applyEvent(getPrisma(), name, event);
    return NextResponse.json({ received: true });
  } catch (e) {
    if (e instanceof InvalidWebhookError)
      return NextResponse.json({ error: 'invalid' }, { status: 400 });
    console.error('[billing] webhook failed', (e as Error).message);
    // A 500 makes the provider retry later.
    return NextResponse.json({ error: 'failed' }, { status: 500 });
  }
}
