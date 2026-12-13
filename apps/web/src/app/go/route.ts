import { NextResponse, type NextRequest } from 'next/server';
import { buildAffiliateUrl, REQUEST_LIMITS } from '@travelapp/core';
import { getPrisma } from '@travelapp/db';
import { getCurrentUser } from '@/lib/auth/session';
import { clientIp, withinLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/** Affiliate redirect: validates the partner URL, logs an AffiliateClick, adds the marker. */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const provider = sp.get('p') ?? '';
  const k = sp.get('k');
  const kind = k === 'hotel' || k === 'esim' ? k : 'flight';
  const raw = sp.get('u') ?? '';
  const destination = (sp.get('d') ?? '').toUpperCase().slice(0, 2);
  const target = buildAffiliateUrl(provider, raw);
  if (!target) return new NextResponse('Not found', { status: 404 });

  // Over the limit: still redirect (never block the traveller), but don't log the click.
  const log = await withinLimit(REQUEST_LIMITS.affiliateClick, await clientIp());
  if (log)
    try {
      const user = await getCurrentUser().catch(() => null);
      await getPrisma().affiliateClick.create({
        data: {
          userId: user?.id ?? null,
          provider,
          kind,
          // Stored without the marker; no personal data in context.
          targetUrl: raw.slice(0, 2000),
          context: /^[A-Z]{2}$/.test(destination) ? { destination } : undefined,
        },
      });
    } catch (error) {
      // Losing a click log must never block the user from reaching the partner.
      console.error('[go] failed to log affiliate click:', error);
    }

  const res = NextResponse.redirect(target, 302);
  res.headers.set('Referrer-Policy', 'no-referrer');
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}
