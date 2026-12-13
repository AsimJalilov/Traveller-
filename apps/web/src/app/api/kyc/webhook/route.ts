import { KycSignatureError } from '@travelapp/core/buddy';
import { kycProvider, recordKycDecision } from '@/lib/buddy';

export const dynamic = 'force-dynamic';

/** Decision webhook from the KYC provider (signature-checked). Always 200 for handled events. */
export async function POST(req: Request) {
  const provider = kycProvider();
  if (!provider) return new Response('KYC not configured', { status: 404 });
  const raw = await req.text();
  if (raw.length > 200_000) return new Response('Too large', { status: 413 });
  try {
    const decision = provider.parseWebhook(raw, req.headers);
    if (decision) await recordKycDecision(decision);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof KycSignatureError) return new Response('Bad signature', { status: 401 });
    if (e instanceof SyntaxError) return new Response('Bad body', { status: 400 });
    throw e;
  }
}
