# Travel insurance comparison and tours offers

## Idea

Owner (25 Dec 2026): "Sığorta və turlar" — travel insurance and tours/excursions partner offers
on the trip page (Səfərlərim) and the country page, web and mobile, built like the existing eSIM
offers. Owner decisions (25 Dec 2026): insurance is a **side-by-side comparison of local
(Azerbaijani) and international insurers — "hansı uyğunsa sığortanı şəxs özü seçsin"** (the user
chooses; we never pick); tours from international partners; offers also on visa-free
destinations; signed-out visitors see offers on the country page.

## Problem and users

Budget travellers (AZ passport first) with a destination or a saved trip. Today they leave the app
to compare insurance (often needed for a Schengen visa application) across local and foreign
insurers, and cannot easily tell which policy meets the visa minimum. After this feature they see
one comparison table of local and international offers in their currency, filter by
"Schengen-valid" and cover, sort by price or cover, and open the insurer they choose. Tours: the
top 3 tours for the destination, one tap from the partner.

## Scope

- **Insurance comparison** (all destinations, visa-free included):
  - Several `InsuranceProvider` implementations run at once (local and international); results are
    merged into **one comparison table** (cards on phone, table on desktop).
  - Each offer shows: **insurer name** (from the provider), **Local / International** label, plan
    name, **coverage amount**, **medical cover** and **Schengen-valid** flag (as stated by the
    provider), **deductible** (or "—" when not given), **price in the user currency** ("from",
    "≈" when converted), **policy terms link**, and a buy button via `/go?k=insurance`.
  - **Filters**: "Schengen-valid only" (switch), minimum coverage amount (chips from the offers'
    own cover values). **Sorting**: price (default, ascending) or coverage (descending).
  - **No "recommended" or "best" badge.** The only highlight is a rule chip the user can read,
    e.g. "Şengen minimumuna uyğundur", computed from the stored requirement. No default
    pre-selection, no paid placement ordering.
- **Visa insurance requirement line**: when a stored `InsuranceRequirement` exists and the user's
  visa rule is not `visa_free`, one line, e.g. "Şengen vizası üçün ən azı 30 000 EUR tibbi sığorta
  tələb olunur", with the source link. Visa-free destinations show the comparison **without** this
  line. Amount and text come from the stored record only, never from code.
- **Insurer disclaimer**, always visible above the comparison: we are not the insurer; each policy
  is sold by the insurer/partner; terms, exclusions and claims are theirs; we do not recommend a
  policy.
- **Tours**: up to 3 tours/excursions from international partners via `TourProvider` (mock first):
  title (partner text, not translated), duration, rating if given, price "from" in the user
  currency, button via `/go?k=tour`.
- **Where**: web `/[locale]/country/[slug]` (public, signed-out included) and
  `/[locale]/trips/[id]`, below the eSIM section; mobile `app/country/[slug].tsx` and
  `app/trips/[id].tsx`. Trip page uses the trip's dates and travellers; the country page uses a
  default 7-day window starting 14 days from today, labelled "7 günlük səfər üçün".
- Admin CRUD for `InsuranceRequirement` with source URL, verification date, verifier and the
  existing 30-day "needs review" flag (admin only).

## Out of scope

- Selling or issuing policies in the app, claims, refunds, comparing policy clauses beyond the
  listed fields.
- Choosing or recommending an insurer for the user; "best" or sponsored badges.
- Collecting traveller names, ages, birth dates or passport data (the insurer asks on its site).
- Tour booking or availability inside the app; tour translation.
- Insurance or tour notifications and reminders.

## Rules check

- **Adapters + mocks**: `InsuranceProvider` (several at once: one local mock, one international
  mock, real implementations per signed partner) and `TourProvider` (mock + Travelpayouts stub).
  Mocks use clearly fake insurer names ("Test Sığorta A", "Test Insurance B"). No real insurer or
  partner is named in code or this spec.
- **No scraping**: offers only from partner APIs/feeds; no insurer site parsing.
- **Personal data**: nothing new stored about the user; only dates and traveller count go to the
  providers.
- **Visa data rule**: `InsuranceRequirement` stores `sourceUrl`, `lastVerifiedAt`, `verifiedBy`;
  stale after 30 days in admin only; users see the source link, no dates.
- **Secrets**: partner tokens from env only; `.env.example` gets `INSURANCE_PROVIDERS`,
  `TOURS_PROVIDER`.
- **i18n**: labels, filters, disclaimer and requirement text in az/en/ru/tr.
- **Visa warning (owner)**: unchanged; the section sits under it.
- **Design**: mobile-first, 44 px targets, loading / empty / error / partial states.

## What exists

- `packages/core/src/travel/esim.ts` — `EsimProvider`, mock, Travelpayouts stub, factory,
  `pickEsimPlans`; `esim.test.ts`.
- `apps/web/src/lib/esim.ts` — `getEsimOffers` with Redis `cached`, `null` on failure.
- `apps/web/src/components/esim-section.tsx`; trip page `apps/web/src/app/[locale]/trips/[id]`,
  country page `apps/web/src/app/[locale]/country/[slug]/page.tsx`.
- `packages/core/src/travel/affiliate.ts` — `AFFILIATE_HOSTS`, `AffiliateKind`,
  `buildAffiliateUrl`; `apps/web/src/app/go/route.ts`.
- `apps/web/src/lib/currency.ts` (`userMoney`), CurrencyRateProvider (CBAR + mock).
- `VisaRule`, `visa/source.ts` (`isValidSourceUrl`), `visa/freshness.ts`
  (`VISA_RECORD_MAX_AGE_DAYS = 30`), admin under `apps/web/src/app/[locale]/admin`.
- Mobile: `apps/mobile/app/country/[slug].tsx`, `app/trips/[id].tsx`, `src/api-core.ts`.

## Changes

- **Data model**: `InsuranceRequirement { id, destinationCode (FK Country) unique, required,
  minMedicalCover Int, coverCurrency VarChar(3), appliesTo VisaType[] default [visa_required],
  text Json (az/en/ru/tr), sourceUrl, lastVerifiedAt, verifiedBy, createdAt, updatedAt }`.
  Seed: draft rows for the 29 Schengen states (see the visa guide spec) with
  `verifiedBy = "seed-draft"` so they show as "needs review" until an admin verifies them.
- **Core** `packages/core/src/travel/insurance.ts`:
  - `InsuranceQuery { destinationCode, startDate, endDate, travelers, currency }`.
  - `InsuranceQuote { id, provider, market: 'local' | 'international', insurerName, planName,
    coverAmount: number | null, coverCurrency, medical: boolean | null,
    schengenValid: boolean | null, deductible: number | null, deductibleCurrency | null,
    priceCents, currency, termsUrl, bookingUrl }`.
  - `InsuranceProvider { name, market, quotesFor(q) }`; `MockLocalInsuranceProvider`
    ("Test Sığorta A/B"), `MockInternationalInsuranceProvider` ("Test Insurance C/D"), deterministic
    via `stableUnit`, covers above and below 30 000 EUR and some null deductibles.
  - `createInsuranceProviders(env)`: `INSURANCE_PROVIDERS` comma list (default
    `mock-local,mock-international`); unknown name throws; each partner adapter added when signed.
  - `compareInsurance(results, { requirement, schengenOnly, minCover, sort })`: merges providers
    (`Promise.allSettled`; failed ones reported in `failedMarkets`), drops non-positive prices and
    quotes without `termsUrl`, sets `meetsRequirement` (true/false when cover currency matches,
    `null` otherwise), applies filters, sorts by price asc or cover desc (ties: price), **never**
    adds a recommendation flag.
- **Core** `packages/core/src/travel/tours.ts`: `TourQuery`, `TourOffer { id, provider, title,
  durationHours, rating, reviewCount, priceCents, currency, bookingUrl }`, `TourProvider`,
  `MockTourProvider`, `TravelpayoutsTourProvider` stub, `createTourProvider(env)`,
  `pickTours(offers, 3)` (rating desc, reviews desc, price asc).
- **Affiliate**: `AffiliateKind` adds `'insurance' | 'tour'`; `/go` accepts them; partner hosts are
  added to `AFFILIATE_HOSTS` per signed partner. `AffiliateClick.context` stores provider and
  market, no personal data.
- **Web lib** `lib/insurance.ts`, `lib/tours.ts`: per-provider Redis keys
  `ins:{provider}:{dest}:{start}:{end}:{travelers}`, `tours:{provider}:{dest}`, TTL 6 h; filters
  and sorting applied after cache; conversion via `userMoney`.
- **Web UI**: `components/insurance-comparison.tsx` (disclaimer, requirement line, filter switch,
  cover chips, sort control, rows with Local/International label, partial-failure note, mock
  notice), `components/tours-section.tsx`.
- **API**: `GET /api/v1/countries/[slug]/insurance?start&end&travelers&schengenOnly&minCover&sort`,
  `GET /api/v1/countries/[slug]/tours`; public, `REQUEST_LIMITS.api`.
- **Admin**: `/[locale]/admin/insurance` list (stale first) + form; counted in "needs review".
- **Mobile**: comparison as cards with the same filters/sort in a sheet; tours list.
- **i18n** (`insurance.*`, `tours.*`): title, disclaimer, local, international, insurer, cover,
  medical, schengenValid, deductible, terms, from, forDays, filterSchengen, minCover, sortPrice,
  sortCover, meetsRequirement, belowRequirement, checkRequirement, requiredForVisa, buy, empty,
  noMatch, partialError, error, mockNotice; tours: title, duration, rating, from, open, empty,
  error, mockNotice.

## Acceptance criteria

1. `compareInsurance` merges local and international quotes; each keeps its `market`; sort by
   price is ascending, by cover descending; no output field marks a quote as recommended (unit).
2. "Schengen-valid only" removes quotes with `schengenValid` false or null; min cover removes
   lower covers (unit).
3. With a 30 000 EUR requirement, `meetsRequirement` is true/false for EUR covers and null for
   other currencies; without a requirement it is null for all (unit).
4. One provider throwing → the other market's offers are shown with the partial-error note (unit +
   screenshot).
5. `createInsuranceProviders({})` returns the two mocks; unknown name throws; tours factory as
   eSIM (unit).
6. A signed-in user (EUR) on a Germany trip page sees the disclaimer, the requirement line with a
   source link, and a mixed list where every row shows insurer name, Local/International label,
   cover, Schengen flag, deductible or "—", price in EUR and a terms link (screenshots 375/1440).
7. On a visa-free destination (e.g. Georgia) the comparison shows and no requirement line appears.
8. A signed-out visitor on `/az/country/germany` sees the comparison and tours (screenshot).
9. No "recommended", "best" or star badge appears anywhere in the section (screenshot + test on
   rendered text keys).
10. Mock offers show only fake names ("Test Sığorta A" etc.) and the sample-prices notice.
11. Editing the requirement amount in admin changes the page line (integration); a record older
    than 30 days is flagged in admin only.
12. Buy / tour buttons go to `/go?...&k=insurance|tour` and log `AffiliateClick` with that kind.
13. Provider failure for all → section error line, page still 200; no offers → empty text; filters
    with no match → `noMatch` text with "clear filters".
14. Second load within TTL makes no provider calls (counting mocks).
15. API endpoints return the same rows and order as web for the same filters; 121st call in 60 s →
    429.
16. Mobile country and trip screens show comparison (filters, sort) and tours in az and en
    (screenshots).
17. Lint, typecheck, i18n parity pass.

## Risks

- **Legal / neutrality**: insurance is regulated; the UI must not advise. No recommendation badge,
  neutral default sort by price, disclaimer; wording reviewed by a lawyer.
- **Comparable data**: insurers report cover, deductible and Schengen validity differently; unknown
  values shown as "—" and excluded by the Schengen filter rather than guessed.
- **Local partners**: Azerbaijani insurers may not have APIs; may need a feed or manual price table
  (separate adapter). Partners must sell to AZ residents.
- **Visa minimum accuracy**: seed rows are drafts; source link always shown.
- **Price accuracy**: depends on age and dates → "from".

## Owner decisions

Decided (25 Dec 2026): comparison of local + international insurers, user chooses; offers on
visa-free destinations too (no requirement line); signed-out visitors see offers on the country
page; tours from international partners (mock first).

Still open:

1. Which local and international insurers and which tours partner to sign? — **Recommend partners
   with an API or price feed that sell to AZ residents; mocks until contracts exist. No names in
   code until signed.**
2. Who verifies the Schengen minimum cover record before launch? — **Recommend an admin checks it
   against the official EU source and replaces the seed drafts.**
3. If a local insurer has no API: allow an admin-maintained price table as a provider? —
   **Recommend yes, as a separate adapter with source and date per row and the 30-day review flag.**

## Design

### Where it lives

- **Web**: country page `/[locale]/country/[slug]` (public) and trip page `/[locale]/trips/[id]`,
  directly **below `EsimSection`**: `InsuranceComparison` then `ToursSection`, each an anchored
  card (`#insurance`, `#tours`) in the same `rounded-[1.75rem] bg-white shadow-soft` shell as
  `EsimSection`. The trip page's side column uses the `stacked` layout. `TripVisaWarning` on the
  trip page links to `#insurance` when a requirement exists.
- **Mobile**: `app/country/[slug].tsx` and `app/trips/[id].tsx`, below the eSIM block; filters
  and sort in a BottomSheet. No new tab.

### Insurance comparison (phone first)

Main action: **open the insurer the user chose** (`/go?k=insurance`). We never pre-select.

1. Header: ShieldCheck icon tile (`bg-emerald-50 text-emerald-700`), h2 `insurance.title`,
   subtitle `insurance.forDays` ("7 günlük səfər üçün, 1 nəfər" or the trip's dates/travellers).
2. **Disclaimer** — always visible, not collapsible: Info icon, `bg-ink-50 ring-ink-100` note,
   `insurance.disclaimer`. Placed above everything users can tap.
3. **Requirement line** (only if a record exists and the visa rule is not `visa_free`): FileCheck
   icon + `insurance.requiredForVisa` + "Mənbə" link (stored `sourceUrl`). No dates.
4. **Controls**: switch `insurance.filterSchengen` (reuse `Switch` from `trips/trip-controls.tsx`;
   mobile `Toggle`), min-cover chips from offer values ("Hamısı", "30 000 €+", "50 000 €+"…;
   `Pill`/`Chip`, `aria-pressed`), sort segmented control `insurance.sortPrice` /
   `insurance.sortCover` (`role="radiogroup"`). Result count line `insurance.count` ("6 təklif")
   in an `aria-live="polite"` region. Mobile: one "Süzgəc və sıralama (2)" button opens the sheet.
5. **Offers** — phone: stacked cards; desktop (`lg`, main column): `<table>` with `<caption>`.
   Card order (and table columns): insurer name (h3) + **market label** text chip
   "Yerli" (MapPin icon) / "Beynəlxalq" (Globe icon), neutral `ink-100` bg for both so neither
   looks preferred → plan name → **Teminat** amount → Tibbi: Bəli/Xeyr/— → Şengen: icon + word
   (Check "Bəli" / X "Xeyr" / "—" "Məlum deyil") → Françiza amount or "—" → rule chip
   `meetsRequirement` true: "Şengen minimumuna uyğundur" (Check, outline style, not a badge),
   false: "Minimumdan aşağıdır" (AlertTriangle, amber text) → price large `insurance.from`
   ("~24 €-dan", "≈" when converted) → buttons: primary `insurance.buy` ("{insurer} saytında
   bax"), text link `insurance.terms` ("Şərtlər", ExternalLink).
   No stars, ranks, "best", "recommended" or highlighted row; all rows the same style.
6. Under the list: partial-failure note, `insurance.mockNotice` (amber) when mocks are active.

### Tours

Main action: open a tour at the partner. Header Map icon tile, h2 `tours.title`. Up to 3 cards
(phone stacked, desktop 3 columns, trip side column stacked): title (partner text, `lang`
attribute not set to UI locale, 3 lines max then wraps — no truncation of meaning, full title in
`title`), Clock + duration ("3 saat"), rating as text "4,6 / 5 (120 rəy)" with Star icon only
when given, price `tours.from`, secondary button `tours.open` ("Partnyorda bax"). Mobile reuses
`Card` + `Button`; web cards reuse the eSIM plan card markup (extract `OfferCard` shell from
`esim-section.tsx` so eSIM, insurance cards and tours share one component).

### States

| State | Insurance | Tours |
|---|---|---|
| Loading | Skeleton: disclaimer shown real (static), 3 card skeletons, controls disabled; `aria-busy`. | 3 card skeletons. |
| Empty | `insurance.empty` + link "Səfər tarixlərini dəyiş" (trip) / nothing else (country). Disclaimer stays. | `tours.empty`, section stays short. |
| No match (filters) | `insurance.noMatch` + button `insurance.clearFilters`. | — |
| Partial | Offers of the working market + `insurance.partialError` ("Yerli təkliflər hazırda yüklənmədi") + retry. | — |
| Error | `insurance.error` + `RetryButton`; page 200. | `tours.error` + retry. |
| Signed out | Same as signed in on the country page (trip page requires sign-in already). | Same. |
| Many offers | Show 6, then "Daha çox göstər ({n})"; sort/filter apply to all. | Max 3. |
| Long text | Insurer/plan names wrap; amounts `whitespace-nowrap`; ru/tr chip labels wrap to 2 lines, chips row scrolls inside itself, page never scrolls sideways. | Titles wrap. |

### Accessibility

Contrast ≥ 4.5:1 (amber text uses `amber-800`+ on white); Schengen/medical/market never shown by
colour or icon alone — always a word; switch has a visible label; buttons name the insurer
(`aria-label` "Test Sığorta A saytında bax, yeni pəncərədə"); 44 px targets; focus order:
filters → sort → first offer; table header cells `scope="col"`.

### Copy (az → en / ru / tr)

- `insurance.title`: "Səyahət sığortası müqayisəsi" / "Compare travel insurance" / "Сравнение
  туристических страховок" / "Seyahat sigortası karşılaştırması"
- `insurance.disclaimer`: "Biz sığortaçı deyilik və polis tövsiyə etmirik. Polisi sığorta şirkəti
  satır; şərtlər, istisnalar və ödənişlər onundur. Seçim sizindir." / "We are not an insurer and
  do not recommend a policy. Policies are sold by the insurer; terms, exclusions and claims are
  theirs. The choice is yours." / "Мы не страховщик и не рекомендуем полис. Полис продаёт
  страховая компания; условия, исключения и выплаты — её. Выбор за вами." / "Sigortacı değiliz ve
  poliçe önermiyoruz. Poliçeyi sigorta şirketi satar; koşullar, istisnalar ve tazminatlar onundur.
  Seçim sizin."
- `insurance.local` / `international`: "Yerli" / "Beynəlxalq" · "Local" / "International" ·
  "Местная" / "Международная" · "Yerel" / "Uluslararası"
- `insurance.filterSchengen`: "Yalnız Şengen üçün etibarlı" / "Schengen-valid only" / "Только
  для Шенгена" / "Yalnızca Schengen için geçerli"
- `insurance.sortPrice` / `sortCover`: "Qiymətə görə" / "Teminata görə" (en "By price / By
  cover", ru "По цене / По покрытию", tr "Fiyata göre / Teminata göre")
- `insurance.noMatch`: "Bu süzgəclərə uyğun təklif yoxdur." + `clearFilters` "Süzgəcləri sıfırla"
- `insurance.buy`: "{insurer} saytında bax" / "View at {insurer}" / "Смотреть на сайте {insurer}"
  / "{insurer} sitesinde gör"
- `tours.title`: "Turlar və ekskursiyalar" / "Tours and excursions" / "Туры и экскурсии" /
  "Turlar ve geziler"
