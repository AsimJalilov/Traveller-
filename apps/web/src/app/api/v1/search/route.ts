import { REQUEST_LIMITS } from '@travelapp/core';
import { apiError, apiJson, apiLocale, apiOptionalUser, passportOf } from '@/lib/api';
import { clientIp, withinLimit } from '@/lib/rate-limit';
import { partnerHref, parseSearch, runBudgetSearch, todayUtc } from '@/lib/search/search';
import { siteUrl } from '@/lib/seo';
import { getDestinations } from '@/lib/visa';
import { checkerHref, quoteTransit, transitEnabled } from '@/lib/transit';
import { transitChipText } from '@/lib/transit-view';

/**
 * Budget search, same rules as the web page. Partner links go through `/go` so the click is
 * logged and the affiliate marker added.
 */
export async function GET(req: Request) {
  if (!(await withinLimit(REQUEST_LIMITS.search, await clientIp())))
    return apiError('rate_limited', 429);
  const q = new URL(req.url).searchParams;
  const user = await apiOptionalUser(req);
  const passport = passportOf(user, req);
  const locale = apiLocale(req, user?.locale);
  const parsed = parseSearch(
    {
      origin: q.get('origin') ?? undefined,
      departDate: q.get('departDate') ?? undefined,
      returnDate: q.get('returnDate') ?? undefined,
      flexDays: q.get('flexDays') ?? undefined,
      budget: q.get('budget') ?? undefined,
      travelers: q.get('travelers') ?? undefined,
      visa: q.get('visa') ?? undefined,
    },
    todayUtc(),
  );
  if (!parsed.ok) return apiJson({ error: 'invalid', errors: parsed.errors }, { status: 400 });
  const [result, destinations] = await Promise.all([
    runBudgetSearch(passport, parsed.params, user?.currency),
    getDestinations(passport, locale),
  ]);
  const byCode = new Map((destinations ?? []).map((d) => [d.code, d]));
  const site = siteUrl();
  const transit = await quoteTransit(result.options, passport);
  return apiJson({
    passport,
    currency: result.currency,
    budgetCents: result.budgetCents,
    travelers: parsed.params.travelers,
    isMock: result.isMock,
    partial: result.failed.length > 0,
    checked: result.checked,
    options: result.options.map((o) => {
      const d = byCode.get(o.destinationCode);
      return {
        destinationCode: o.destinationCode,
        name: d?.name ?? o.destinationCode,
        flag: d?.flag ?? '',
        slug: d?.slug ?? null,
        stale: d?.freshness.status === 'needs_review',
        visaType: o.visa.type,
        maxStayDays: o.visa.maxStayDays,
        departDate: o.departDate,
        returnDate: o.returnDate,
        nights: o.nights,
        transfers: o.flight.transfers,
        /**
         * Tranzit: `verdict` only when the connection airports are known (null → no data);
         * `chip` is the compact text (null for ok: no green on cards). Absent without transfers.
         */
        transit:
          transitEnabled() && o.flight.transfers > 0
            ? {
                verdict: transit.get(o.destinationCode)?.verdict ?? null,
                chip: transitChipText(locale, transit.get(o.destinationCode)?.verdict ?? null),
                airports: transit.get(o.destinationCode)?.airports ?? [],
                to: o.airport,
                checkerPath: checkerHref(locale, {
                  passport,
                  from: parsed.params.origin,
                  to: o.airport,
                  via: transit.get(o.destinationCode)?.airports,
                }),
              }
            : null,
        flightTotalCents: o.flightTotalCents,
        hotelTotalCents: o.hotelTotalCents,
        totalCents: o.totalCents,
        perPersonCents: o.perPersonCents,
        withinBudget: o.withinBudget,
        exceedsMaxStay: o.exceedsMaxStay,
        flightUrl:
          site + partnerHref(o.flight.provider, 'flight', o.destinationCode, o.flight.bookingUrl),
        hotelUrl:
          site + partnerHref(o.hotel.provider, 'hotel', o.destinationCode, o.hotel.bookingUrl),
      };
    }),
  });
}
