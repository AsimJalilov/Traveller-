# Travel insurance and tours offers

## Idea

Owner (25 Dec 2026): "Sığorta və turlar" — travel insurance and tours/excursions partner offers
on the trip page (Səfərlərim) and the country page, web and mobile, built like the existing eSIM
offers. CLAUDE.md "Later phases" already lists "eSIM / insurance / tours affiliate offers in trip
page"; eSIM is done, this spec covers the other two.

## Problem and users

Budget travellers (AZ passport first) who have a destination or a saved trip. Today they leave
the app to find insurance (often needed for a Schengen visa application) and day tours, and do not
know whether a policy meets the visa minimum. After this feature they see the 3 best insurance
offers and 3 tours, priced in their currency, with a clear "required for the visa" note where our
stored data says so, one tap from the partner via `/go`.

## Scope

- **Insurance offers**: up to 3 quotes per destination and date range, cheapest first, with plan
  name, medical cover amount, price "from" in the user currency, "meets the visa minimum" chip
  where it can be checked, partner terms link and a buy button via `/go?k=insurance`.
- **Tours offers**: up to 3 tours/excursions per destination, with title (partner text, not
  translated), duration, rating if given, price "from" in the user currency, button via
  `/go?k=tour`.
- **Insurance disclaimer**, always visible above the insurance cards (not a tooltip): we are not
  the insurer, the policy is sold by the partner, its terms and exclusions are the partner's.
- **Visa insurance requirement**: when a stored `InsuranceRequirement` exists for the destination
  and the user's visa rule is not `visa_free`, show one line, e.g. "Şengen vizası üçün ən azı
  30 000 EUR tibbi sığorta tələb olunur" with the source link. The amount and text come from the
  stored record only, never from code.
- **Where**: web `/[locale]/country/[slug]` and `/[locale]/trips/[id]`, below the eSIM section;
  mobile `app/country/[slug].tsx` and `app/trips/[id].tsx`. Trip page uses the trip's dates and
  travellers; the country page uses a default 7-day window starting 14 days from today, labelled
  "7 günlük səfər üçün".
- Admin CRUD for `InsuranceRequirement` with source URL, verification date, verifier and the
  existing 30-day "needs review" flag (admin only).

## Out of scope

- Selling, issuing or comparing policy clauses in the app; claims; refunds.
- Collecting traveller names, ages, birth dates or passport data (the partner asks on its site).
- Tour booking or availability inside the app; tour translation.
- Insurance or tour notifications and reminders.
- AI recommendations about which policy to buy.

## Rules check

- **Adapters + mocks**: new `InsuranceProvider` and `TourProvider`, each with a deterministic mock
  and a Travelpayouts stub, chosen by env (`INSURANCE_PROVIDER`, `TOURS_PROVIDER`, default `mock`).
- **No scraping**: offers only from providers; no partner site parsing.
- **Personal data**: nothing new stored about the user. Only dates and traveller count (already on
  the trip) go to the provider.
- **Visa data rule**: `InsuranceRequirement` stores `sourceUrl`, `lastVerifiedAt`, `verifiedBy`;
  stale after 30 days in admin only; users see the source link but no dates.
- **Secrets**: `TRAVELPAYOUTS_TOKEN` / marker from env only; `.env.example` gets the two new
  provider vars.
- **i18n**: all labels, disclaimer and requirement text in az/en/ru/tr (requirement text is
  localized JSON, az required).
- **Visa warning (owner)**: unchanged; this section sits under it on both pages.
- **Design**: mobile-first cards, 44 px targets, loading / empty / error states.

## What exists

- `packages/core/src/travel/esim.ts` — `EsimProvider`, `MockEsimProvider`,
  `TravelpayoutsEsimProvider` (stub), `createEsimProvider`, `pickEsimPlans`; tests in `esim.test.ts`.
- `apps/web/src/lib/esim.ts` — `getEsimOffers` with Redis `cached`, returns `null` on failure.
- `apps/web/src/components/esim-section.tsx`; trip page `apps/web/src/app/[locale]/trips/[id]`,
  country page `apps/web/src/app/[locale]/country/[slug]/page.tsx`.
- `packages/core/src/travel/affiliate.ts` — `AFFILIATE_HOSTS`, `AffiliateKind`,
  `buildAffiliateUrl`; `apps/web/src/app/go/route.ts` (kind parsing, `AffiliateClick`).
- `apps/web/src/lib/currency.ts` (`userMoney`), CurrencyRateProvider (CBAR + mock).
- `VisaRule`, `packages/core/src/visa/source.ts` (`isValidSourceUrl`),
  `visa/freshness.ts` (`VISA_RECORD_MAX_AGE_DAYS = 30`), admin pages under
  `apps/web/src/app/[locale]/admin`.
- Mobile: `apps/mobile/app/country/[slug].tsx`, `app/trips/[id].tsx`, `src/api-core.ts`.

## Changes

- **Data model** (`schema.prisma`):
  - `InsuranceRequirement { id, destinationCode (FK Country), required Boolean,
    minMedicalCover Int (whole units), coverCurrency VarChar(3), appliesTo VisaType[]
    (default [visa_required]), text Json (localized, az required), sourceUrl, lastVerifiedAt,
    verifiedBy, createdAt, updatedAt }`, unique on `destinationCode`, index on `lastVerifiedAt`.
  - Seed: rows for the Schengen destinations that already have checklists (DE, IT), marked
    `verifiedBy = "seed-draft"` and dated so they show as "needs review" immediately. The admin
    sets the real values and source.
- **Core** `packages/core/src/travel/insurance.ts`:
  - `InsuranceQuery { destinationCode, startDate, endDate, travelers, currency }`,
    `InsuranceQuote { id, provider, planName, medicalCover: number | null, coverCurrency,
    priceCents, currency, termsUrl, bookingUrl }`, `InsuranceProvider.quotesFor(q)`.
  - `MockInsuranceProvider` (deterministic via `stableUnit`, 4 plans, some below and some above
    30 000 EUR so the chip logic is testable), `TravelpayoutsInsuranceProvider` stub
    (`ProviderNotConfiguredError` / `ProviderNotImplementedError`), `createInsuranceProvider(env)`.
  - `pickInsuranceQuotes(quotes, requirement | null, limit = 3)`: drops non-positive prices;
    `meetsVisaMinimum` = true / false when cover currency equals the requirement currency, `null`
    otherwise or when cover is unknown; if a requirement exists, quotes that meet it rank first,
    then price ascending.
- **Core** `packages/core/src/travel/tours.ts`:
  - `TourQuery { countryCode, city?: IATA, currency }`, `TourOffer { id, provider, title,
    durationHours | null, rating | null (0–5), reviewCount | null, priceCents, currency,
    bookingUrl }`, `TourProvider.toursFor(q)`, `MockTourProvider`, `TravelpayoutsTourProvider`
    stub, `createTourProvider(env)`.
  - `pickTours(offers, limit = 3)`: positive prices only; rating desc (null last), then reviewCount
    desc, then price asc; flags the cheapest.
- **Affiliate**: `AffiliateKind` adds `'insurance' | 'tour'`; `/go` accepts `k=insurance|tour`.
  Partner hosts are added to `AFFILIATE_HOSTS` only once the owner picks partners.
- **Web lib** `apps/web/src/lib/insurance.ts`, `apps/web/src/lib/tours.ts`: like `getEsimOffers`,
  Redis keys `ins:{provider}:{dest}:{start}:{end}:{travelers}` and `tours:{provider}:{dest}`,
  TTL 6 h, `null` on failure; prices converted with `userMoney` (approximate "≈" when converted).
- **Web UI**: `components/insurance-section.tsx` (disclaimer, requirement line, cards, mock
  notice), `components/tours-section.tsx`; added to the trip and country pages.
- **API**: `GET /api/v1/countries/[slug]/insurance?start&end&travelers` and
  `GET /api/v1/countries/[slug]/tours`; public like the country page, `REQUEST_LIMITS.api`,
  defaults as on the web country page; currency from the bearer user, else `USD`.
- **Admin**: `/[locale]/admin/insurance` list (stale first) + form; included in the dashboard
  "needs review" count.
- **Mobile**: two sections on the country and trip screens; buttons open `/go` in the browser.
- **i18n** (`insurance.*`, `tours.*`): title, disclaimer, termsLink, from, forDays, cover,
  meetsMinimum, belowMinimum, checkMinimum, requiredForVisa, buy, empty, error, mockNotice;
  tours: title, duration, rating, from, open, empty, error, mockNotice.
- No worker job.

## Acceptance criteria

1. `pickInsuranceQuotes` with a 30 000 EUR requirement returns quotes meeting it first, then by
   price; a USD-cover quote gets `meetsVisaMinimum = null`; no requirement → plain price order
   (unit tests).
2. `pickTours` orders by rating, reviews, price and drops zero prices (unit test).
3. `createInsuranceProvider({})` / `createTourProvider({})` return mocks; `travelpayouts` without
   token throws `ProviderNotConfiguredError`; unknown name throws (unit tests).
4. A signed-in user (EUR) on `/az/trips/<id>` for a Germany trip sees the disclaimer above at most
   3 insurance cards, prices in EUR, and the stored requirement line with a source link
   (screenshot 375 px and 1440 px).
5. The requirement line text and amount change when an admin edits the record (integration test:
   edit → page shows new amount); with no record no line is shown.
6. For a destination whose visa rule is `visa_free`, no requirement line is shown even if a record
   exists (unit/integration test).
7. Country page for a visitor shows "7 günlük səfər üçün" and offers; the disclaimer is visible
   without interaction (screenshot).
8. Buy / tour buttons link to `/go?...&k=insurance|tour`; a click stores `AffiliateClick` with that
   kind (integration test).
9. Provider failure: both pages return 200, the section shows the error line, the rest of the page
   renders (integration test with a throwing mock).
10. No offers: empty text is shown, no empty cards (test).
11. Second load within TTL makes no provider calls (counting mock).
12. With mock providers the "sample prices" notice is shown.
13. `GET /api/v1/countries/germany/insurance` returns the same quotes and requirement as web;
    `.../tours` likewise; 121st call in 60 s → 429.
14. Admin: a record older than 30 days appears as "needs review" in admin only; no date is shown on
    user pages (screenshot of both).
15. Mobile country and trip screens show both sections in az and en (screenshots).
16. Lint, typecheck, i18n parity pass.

## Risks

- **Legal**: insurance is a regulated product; wording must not suggest we sell or advise on cover.
  Disclaimer copy and partner choice need the owner (and ideally a lawyer) to confirm. Partners
  must accept buyers resident in Azerbaijan.
- **Visa minimum accuracy**: wrong stored amount could cause a refused application → seed rows are
  drafts with "needs review", source link always shown.
- **Price accuracy**: quotes depend on age and exact dates on the partner site → always "from".
- **Provider limits / cost**: cached 6 h; tours rarely change.
- **Partner API availability**: real endpoints unknown until partners are chosen; stubs until then.

## Owner decisions needed

1. Which insurance and which tours partners (and are they available via Travelpayouts)? —
   **Recommend: choose partners that accept Azerbaijani residents and have an affiliate API or
   feed; keep mocks until then. We do not name partners in this spec.**
2. Show offers to signed-out visitors on the country page? — **Recommend yes, like eSIM (no
   personal data involved); the trip page is signed-in by nature.**
3. Who verifies the Schengen minimum cover record before launch? — **Recommend an admin checks it
   against the official EU source and replaces the seed draft before the section goes live.**
4. Show insurance for visa-free destinations too? — **Recommend yes, without the requirement line.**
