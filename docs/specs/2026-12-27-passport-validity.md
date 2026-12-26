# Passport validity ("Pasport müddəti")

## Idea

Owner (27 Dec 2026) chose **"Pasport müddəti"**: the user enters **only the passport expiry
date** (never the number). The app shows which destinations they cannot enter because of
passport-validity rules (e.g. "valid 3 or 6 months beyond the stay or the arrival date"), warns
on Səfərlərim, country pages and trip pages, and reminds them **9, 6 and 3 months** before expiry
through the existing channels.

## Problem and users

Azerbaijani travellers are turned away at check-in or the border because the passport expires
too soon for the destination's rule (Schengen: 3 months after leaving; UAE/China: "at least
6 months"). Today the rule is buried in checklist item text ("Pasport (ən azı 6 ay etibarlı)")
and the app never relates it to the user's own passport or trip dates. People notice when it is
too late to renew (renewal takes weeks).

With this feature the user types one date in the profile. Every country page and saved trip then
says plainly whether that passport is enough, a page lists the countries it is no longer enough
for, and reminders give time to renew.

## Scope

- **One expiry date on the user's primary passport** (web profile + mobile profile), optional,
  removable, encrypted at field level. Nothing else about the passport (no number, issue date,
  photo, pages, name).
- **Passport-validity rules** per passport country + destination (`PassportValidityRule`):
  basis (arrival or departure), extra months, blank pages (text only), "ID card also accepted",
  source URL, verifiedBy, lastVerifiedAt. Admin CRUD + verify. Users see only verified rules.
- **Check engine** (pure core): for a country in general (latest possible arrival/departure)
  and for a saved trip (its dates). Countries **without a verified rule never show "OK"**: they
  show a neutral "Pasport tələbini rəsmi saytda yoxlayın" line, except for the fact-only check
  "the passport expires before the trip ends".
- **Where it shows** (web + mobile): profile field; new page **"Pasportum"**
  (`/[locale]/passport`, mobile Profile → Pasport müddəti) with "Bu ölkələrə pasportunuzla gedə
  bilməzsiniz" and "Tezliklə kifayət etməyəcək"; a banner + per-row chip on the home country list
  (web) / Explore (mobile); a "Pasport tələbi" block on country pages; a chip on Səfərlərim rows
  and a card on trip pages.
- **Reminders**: 9, 6 and 3 months before expiry, once each, from 09:00 Asia/Baku, via the
  existing channel fallback (Telegram → push → email), on by default, a switch next to the date.
- **Free for everyone** (recommended, owner question 3).
- Seed **drafts** (hidden from users until an admin verifies) only from rules the repo already
  states with a source; see Data source.

## Out of scope (later)

- Several passports per user (dual citizens) — the `Passport` table already allows it
  (`@@unique([userId, countryCode])`), but the profile is single-passport today.
- Issue date, "issued within 10 years" (Schengen) and blank-page checks — shown as rule text only.
- Automatic rule import from sherpa° / evisas.io (see Data source); AI assistant answers about
  validity; multi-country / transit trips; children's passports; validity of a third-country visa
  used for alt-entry.
- Offline trip pack: **unchanged** this run (pack v1 is a strict schema; adding the result needs a
  pack version step). Next pack version can carry the trip's check result (never the date).
- A filter on the country list (the chip + the Pasportum page cover it); an "expired" message on
  the expiry day; renewal links (no official source stored).

## Rules check

- **Personal data, minimum**: only the expiry date (day precision, needed at boundaries). No
  passport number — the existing hint "pasport nömrəsi heç vaxt soruşulmur" stays true.
- **Field-level encryption**: `Passport.expiresOn` is AES-GCM encrypted with `FieldCipher`
  (`packages/core/src/crypto/field.ts`), plaintext `YYYY-MM-DD`. **No plaintext derivative**
  (no month column, no precomputed due dates — those reveal the date as well). The worker decrypts
  in batches (see Changes → Worker). Never in logs, PostHog or Sentry (analytics event
  `passport_expiry_saved` carries no value).
- **Export and deletion**: export shows the decrypted date and the switch; account deletion
  cascades (`Passport` → `PassportReminderLog`). Clearing the date sets it to null and deletes the
  logs. Privacy policy + `docs/mobile-release.md` data inventory get one line.
- **Visa-record rules**: every `PassportValidityRule` stores `sourceUrl`, `lastVerifiedAt`,
  `verifiedBy` (+ `verifiedByUserId`), flagged "needs review" after 30 days **in admin only**.
  Users see the source link but **no verification date or staleness**.
- **No invented rules**: drafts only from texts already in the repo with their source; nothing is
  shown to users until an admin verifies it against the source. No scraping; no VFS/TLS/BLS or
  consulate sites.
- **Adapters**: no new external provider this run. A future rule import goes behind a
  `PassportRuleSource` interface with a mock, producing review items only, never publishing.
- **i18n**: all strings in az/en/ru/tr (`passportValidity.*`), message builder in `packages/i18n`.
- **Secrets**: none new (uses `FIELD_ENCRYPTION_KEY`).

## What exists

- `Passport` (country code, `isPrimary`) in `packages/db/prisma/schema.prisma`; profile save
  `apps/web/src/app/[locale]/profile/actions.ts` and `PATCH /api/v1/me`
  (`apps/web/src/app/api/v1/me/route.ts`) **delete and recreate** the passport row on every save —
  must become an in-place update, or the expiry would be lost.
- Profile UI: `apps/web/src/components/profile-form.tsx` (passport fieldset, `passportHint`),
  `apps/mobile/app/(tabs)/profile.tsx` (`Chip` picker, `updateMe`); `profileInputSchema` in
  `packages/core/src/profile/profile.ts`; `getViewerPassport` in `apps/web/src/lib/auth/session.ts`,
  `passportOf` in `apps/web/src/lib/api.ts`.
- `VisaRule` (source/verify fields, admin `/admin/visa-rules`, 30-day stale via
  `packages/core/src/visa/freshness.ts`); `InsuranceRequirement` draft pattern
  (`verifiedBy = "seed-draft"` hidden from users, `packages/db/src/repositories/insurance.ts`,
  admin `/admin/insurance`).
- Rule texts already in the repo: Schengen checklist item and guide draft ("valid at least 3 months
  after you leave the Schengen area, 2 blank pages", source EU Visa Code on EUR-Lex,
  `packages/db/src/fixtures/visa-guide-drafts.ts`); UK guide draft "Passport valid for the whole
  of your stay" (GOV.UK); AE / CN / EC entry checklists "Pasport (ən azı 6 ay etibarlı)"
  (`packages/db/src/fixtures/seed-data.ts`, sources mfa.gov.az / vizam.az, basis not stated);
  TR / GE checklists: passport **or ID card**, no validity stated.
- Visa refresh sources: `packages/core/src/visa/sherpa-source.ts` reads only the
  `VISA_REQUIREMENTS` group (the test fixture has a `PASSPORT` document procedure but no validity
  fields); `EvisasVisaRuleSource` (`packages/core/src/visa/refresh.ts`) reads visa options only.
  Neither returns validity months today, and there is no key in this environment to check.
- Reminders: `apps/worker/src/trips.ts` + `packages/core/src/trips/reminders.ts` (`localDay`,
  `localHour`, Asia/Baku 09:00, `TripReminderLog` once-only claim), `apps/worker/src/visa-applications.ts`
  (claim-then-send with `VisaApplicationReminderLog`), schedulers in `apps/worker/src/index.ts`,
  `dispatchNotification` + `CHANNEL_PRIORITY` (`packages/core/src/notify/notify.ts`),
  `notificationRepo.recipientFor`, message builders in `packages/i18n/src/*-message.ts`.
- UI: country page `apps/web/src/app/[locale]/country/[slug]/page.tsx`, trips
  `apps/web/src/app/[locale]/trips/page.tsx`, `trips/[id]/page.tsx`, `TripVisaWarning` in
  `apps/web/src/components/trips/trip-ui.tsx`, home list `visa-category-list.tsx`, `VisaBadge`;
  mobile `app/country/[slug].tsx`, `app/trips/index.tsx`, `app/trips/[id].tsx`, `app/(tabs)/index.tsx`,
  `src/ui.tsx` (`Card`, `Notice`, `Chip`, `Toggle`, `Button`, `ErrorState`, `SignInPrompt`).
- Export `packages/db/src/repositories/export.ts` (passports already exported, `strip`),
  `deleteUserEverywhere`.

## Data source for rules (decision)

1. **Initial values: drafts from texts already in the repo, each with its source** (seed,
   `verifiedBy = "seed-draft"`, hidden):
   - 29 Schengen states: basis `departure`, `extraMonths 3`, `blankPages 2`, source EU Visa Code
     (EUR-Lex URL already used by the guide).
   - GB: basis `departure`, `extraMonths 0` ("whole of your stay"), source GOV.UK Standard
     Visitor.
   - AE, CN, EC: `extraMonths 6`, basis `arrival` **marked in `reviewNote` (admin-only) as
     "basis not stated in source — confirm"**, sources as in the checklist.
   - TR, GE: **no rule** (no validity stated); admin may add one with `idCardAccepted`.
   - That is 34 drafts; every other country has no rule.
2. **An admin verifies each draft against the source** (opens the link, confirms or corrects,
   clicks "Təsdiqlə") — only then users see it. Admins add more countries in the same form.
3. **sherpa° / evisas.io**: not this run. The adapters return visa type and stay only; whether
   sherpa°'s passport procedure carries validity months is unconfirmed. Owner question 1b: ask
   sherpa°. If yes, a later `PassportRuleSource` creates review items (like Visa review), never
   auto-publishes.
4. **No verified rule → neutral**: "Bu ölkənin pasport tələbi bizdə yoxdur — rəsmi saytda
   yoxlayın" (with the visa rule's `sourceUrl` when present). Never "OK".

## Changes

### Data model (`packages/db/prisma/schema.prisma`, additive)

```prisma
enum PassportValidityBasis { arrival departure }

model Passport {            // existing, new fields only
  expiresOn     String?   /// AES-GCM encrypted "YYYY-MM-DD" (FIELD_ENCRYPTION_KEY)
  expirySetAt   DateTime? // when the date was last set; reminder steps before it are skipped
  remindExpiry  Boolean   @default(true)
  expiryReminderLogs PassportReminderLog[]
}

/// One row per sent expiry reminder step; deleted when the date changes or is cleared.
model PassportReminderLog {
  passportId String
  step       String   @db.VarChar(4) // "9" | "6" | "3" (months before expiry)
  sentAt     DateTime @default(now())
  passport   Passport @relation(fields: [passportId], references: [id], onDelete: Cascade)
  @@id([passportId, step])
}

/// Passport validity needed to enter a destination with a given passport.
/// Shown to users only when verifiedBy != "seed-draft".
model PassportValidityRule {
  id                  String   @id @default(cuid())
  passportCountryCode String   @db.VarChar(2)
  destinationCode     String   @db.VarChar(2)
  basis               PassportValidityBasis
  extraMonths         Int      // 0–12; departure + 0 = valid for the whole stay
  blankPages          Int?     // 0–4, shown as text only
  idCardAccepted      Boolean  @default(false) // entry also possible with a national ID card
  reviewNote          String?  // admin-only, max 500
  sourceUrl           String
  lastVerifiedAt      DateTime
  verifiedBy          String
  verifiedByUserId    String?
  createdAt           DateTime @default(now())
  updatedAt           DateTime @updatedAt
  // relations to Country (passport, destination) and User (verifier, SetNull), like VisaRule
  @@unique([passportCountryCode, destinationCode])
  @@index([lastVerifiedAt])
}
```

`db:deploy` additive diff only (new nullable columns, new tables).

### Core (`packages/core/src/passport/validity.ts`, pure, unit-tested)

- `PASSPORT_EXPIRY_STEPS = [9, 6, 3]`, `PASSPORT_TIGHT_DAYS = 30`, `PASSPORT_SOON_DAYS = 90`,
  `PASSPORT_RULE_DRAFT = 'seed-draft'`, `passportExpirySchema` (YYYY-MM-DD, real calendar date,
  2000-01-01 … today + 15 years; past dates allowed → "expired").
- `addMonthsClamped(day, n)` (Aug 31 + 6 → Feb 28/29).
- `requiredUntil(rule, { arrival, departure })` = basis day + `extraMonths` (clamped).
- `checkTrip({ expiresOn, rule | null, start, end, today })` →
  `{ status, requiredUntil?, marginDays? }`, status one of
  `no_expiry | expired | ends_during_trip | fails | tight | ok | no_rule`, in this priority:
  no date → `no_expiry`; `expiresOn < today` → `expired`; `expiresOn < end` → `ends_during_trip`
  (fact, shown even without a rule); no verified rule → `no_rule`; `expiresOn < requiredUntil` →
  `fails`; margin ≤ 30 days → `tight`; else `ok`. `idCardAccepted` adds `idCardOk: true` to
  `fails` / `ends_during_trip` / `expired` (text changes, status stays).
- `checkCountry({ expiresOn, rule, today })` → latest day the rule still allows:
  arrival basis → latest arrival = `expiresOn − extraMonths`; departure basis → latest departure
  = `expiresOn − extraMonths`. Status `blocked` (latest < today), `soon` (≤ 90 days), `ok`,
  `no_rule`, `expired`, `no_expiry`. No stay length is assumed.
- `duePassportReminder({ expiresOn, setDay, today, sent })` → `"9" | "6" | "3" | null`: a step's
  day is `expiresOn − n months`; due when `today ≥ stepDay`, not sent, `stepDay > setDay`
  (steps that had passed when the date was entered are skipped) and the next step's day has not
  come (only the latest due step is sent; earlier missed ones are marked sent too). Nothing
  after expiry.

### DB repos (`packages/db/src/repositories/passport.ts`)

- `getPrimaryPassport(db, userId)` (decrypts), `setExpiry(db, userId, day | null, remind)`
  (encrypts, sets `expirySetAt`, deletes logs when the date changes), `rulesFor(db, passport,
  { includeDrafts })`, `ruleFor(db, passport, destination)`, admin CRUD + `verifyRule`,
  `reminderBatch(db, cursor, 500)` (passports with `expiresOn` not null, `remindExpiry`, user not
  deleted), `claimPassportReminder(db, passportId, step)` (insert first, false on duplicate).
- Profile save (web action + `PATCH /api/v1/me`): **update the primary passport in place**;
  create only if missing. Changing the passport country **clears** the expiry and its logs
  (different document; owner question 5).
- Export: `passports[].expiresOn` decrypted, `remindExpiry`; logs omitted.

### Web lib (`apps/web/src/lib/passport.ts`)

`viewerPassportCheck(user)` loads the primary passport + verified rules once per request
(`React.cache`), returns `countryCheck(code)` and `tripCheck(trip)`.

### API (`/api/v1`, bearer as today, `Cache-Control: no-store` on personal responses)

- `GET /api/v1/me` adds `passport: { countryCode, expiresOn: "YYYY-MM-DD" | null, remindExpiry }`.
- `PATCH /api/v1/me` accepts `passportExpiresOn` (`"YYYY-MM-DD"` | `null`) and
  `remindPassportExpiry` (bool); 400 with `fields: ["passportExpiresOn"]` on a bad date.
- `GET /api/v1/passport-check` (401 signed out): `{ expiresOn, status, blocked: [{ code, slug,
  name, flag, basis, extraMonths, latestDay, idCardAccepted }], soon: [...], ruleCount,
  noRuleCount }`; `expiresOn: null` → `status: "no_expiry"`, empty lists.
- `GET /api/v1/countries/[slug]` adds `passportRule` (public: `basis`, `extraMonths`,
  `blankPages`, `idCardAccepted`, `sourceUrl`; never `verifiedBy`/`lastVerifiedAt`; null when no
  verified rule) and, signed in, `passportCheck: { status, latestDay }`.
- `GET /api/v1/trips` rows and `GET /api/v1/trips/[id]` add `passportCheck: { status,
  requiredUntil, idCardOk }`.
- Request limits: none new (reads only; `PATCH /me` unchanged).

### Worker (`apps/worker/src/passport.ts`)

- Scheduler `passport-reminders` every 60 min (like `visa-application-reminders`); does nothing
  before 09:00 Asia/Baku. Iterates `reminderBatch` by cursor (500), decrypts in memory,
  `duePassportReminder`, claims the log row, then `dispatchNotification(CHANNEL_PRIORITY, …)`.
  The message includes the count of now-blocked countries and up to 3 upcoming trips that fail.
  Undelivered (no channel) is counted, not retried. Plaintext dates are never logged.
- Why no plaintext schedule column: any stored due date reveals the expiry; decrypting all
  passports with a date (one per user) is cheap (AES-GCM, ~100k rows well under a second).

### Web pages

- Profile form: date field + reminder switch in the passport fieldset (Design).
- `/[locale]/passport` (signed-in; signed-out → existing sign-in prompt), in sitemap **no**
  (personal), `noindex`.
- Home list (`visa-category-list.tsx`): banner + chip for signed-in users with a date.
- Country page: "Pasport tələbi" block. Trips list chip, trip detail card.
- Admin: `/[locale]/admin/passport-rules` list (drafts first, then stale-first), new/edit form,
  "Təsdiqlə" (sets `verifiedBy` = admin name, `verifiedByUserId`, `lastVerifiedAt = now`), delete;
  dashboard counter "Pasport qaydaları: N qaralama, M yoxlanmalı".

### Mobile

- `app/(tabs)/profile.tsx`: date field (native date picker already used:
  `@react-native-community/datetimepicker`; typed date on web) + `Toggle`, "Sil" link.
- New `app/passport.tsx` (Pasportum), linked from Profile and from the badges.
- `app/(tabs)/index.tsx` Explore: banner + row chip; `app/country/[slug].tsx` block;
  `app/trips/index.tsx` chip; `app/trips/[id].tsx` card. API client types in `src/api-core.ts`.
- Push tap opens `/passport` (existing push routing with a `url`/route field).

### i18n

`passportValidity.*` (see Design → Copy), `admin.passportRules.*`, message builder
`buildPassportExpiryMessage` in `packages/i18n/src/passport-message.ts`; `profile.passportHint`
reworded (Design). Parity check covers all four files.

## Acceptance criteria

1. A signed-in user enters `2027-08-15` in the profile (web and mobile) and saves: the DB column
   holds a `v1.` encrypted value, never the plain date; `GET /api/v1/me` returns
   `expiresOn: "2027-08-15"` (integration).
2. Saving the profile again (name change only) keeps the date; changing the passport country
   clears it and its reminder logs (integration).
3. Invalid dates (`2027-02-30`, `abc`, > today + 15 years) → field error `passportExpiresOn`, in
   4 languages; clearing the field stores null (integration + screenshot).
4. `checkTrip` unit table: Schengen rule (departure +3): trip 2027-05-01→05-10 with expiry
   2027-08-09 → `fails` (required 2027-08-10); 2027-08-10 → `tight`; 2027-09-20 → `ok`. AE
   (arrival +6): arrival 2027-03-01, expiry 2027-08-31 → `fails`. Expiry 2027-05-05 → 
   `ends_during_trip` even for a country with no rule. Past expiry → `expired`. Month-end clamp:
   departure 2027-08-31 +6 → 2028-02-29.
5. A country with **no verified rule** (including a seed draft) never returns `ok`: country page
   shows the neutral "rəsmi saytda yoxlayın" line; `passportRule` is null in the API (unit +
   integration: a draft row is not exposed).
6. `/[locale]/passport` lists under "Bu ölkələrə pasportunuzla gedə bilməzsiniz" exactly the
   verified-rule countries whose latest day is before today, each with the reason line; "Tezliklə"
   those within 90 days; a count of countries without a rule (screenshot 375 / 1440, az + en).
7. Signed-in user without a date: Pasportum page shows the empty state with "Tarixi əlavə edin";
   country and trip pages show only the rule text + "Tarixi əlavə edin" link; signed-out users see
   the rule text on country pages (no check) and the sign-in prompt on `/passport`.
8. Home list (web) and Explore (mobile): with ≥ 1 blocked country a banner "Pasportunuzla N
   ölkəyə gedə bilməzsiniz" links to Pasportum; blocked rows show the "Pasport" chip (icon + word).
9. Səfərlərim: a trip with `fails` / `ends_during_trip` / `expired` shows the chip; trip detail
   shows the card with the required date and the source link; `tight` shows a caution card;
   `no_rule` shows the neutral line on detail only; `ok` shows a quiet success line (web + mobile
   screenshots).
10. `idCardAccepted` rule + failing passport → text "Şəxsiyyət vəsiqəsi ilə də girmək olar" in
    the card, still not "OK".
11. Reminders: expiry 2027-12-15, date set 2026-12-27 → "9" on 2027-03-15 from 09:00 Baku, "6"
    on 2027-06-15, "3" on 2027-09-15, each once (second run sends nothing); date set 5 months
    before expiry → only "3"; worker down 2027-06-15..07-01 → "6" sent once late; `remindExpiry
    false` → nothing; date changed → logs reset; deleted user → nothing (worker unit with fake
    clock + log table).
12. Messages in the user's locale via Telegram → push → email fallback, containing the expiry
    date, the number of blocked countries and up to 3 failing upcoming trips, and a link to
    `/{locale}/passport` (unit for `buildPassportExpiryMessage` in 4 languages).
13. Admin: non-admin → 404/redirect; admin creates, edits, verifies, deletes a rule; source URL
    required (https); `extraMonths` 0–12; drafts and rules older than 30 days marked in admin only;
    no verification date appears on any user page or API (test greps the JSON).
14. Export includes `expiresOn` (decrypted) and `remindExpiry`; account deletion removes the
    passport row and logs (integration).
15. Free and Premium users get the same feature (test).
16. i18n parity, lint, typecheck, unit + integration tests pass; smoke test extended (profile
    date → Pasportum list → country badge → trip card).

## Edge cases

- **Date boundary**: "today" is the Asia/Baku calendar day (as trip reminders); comparisons on
  `YYYY-MM-DD`. Expiry equal to the required day counts as enough (`tight`).
- **Leap years / month ends**: clamped month arithmetic both ways (step days and required days).
- **Expired passport**: status `expired` everywhere; Pasportum shows "Pasportunuzun müddəti
  bitib"; no reminders.
- **Passport expires during a trip**: `ends_during_trip` regardless of rules.
- **No passport row yet** (new user, viewer defaults to AZ): the date field saves together with
  the passport country, creating the row.
- **Rule edited / unverified by admin after a check**: pages recompute on each request; reminders
  already sent are not resent.
- **Visa-required / alt-entry countries**: the passport check is independent; the visa warning
  stays as it is. Validity of the other country's visa is out of scope.
- **TR / GE (ID card)**: no rule seeded → neutral line; once an admin adds `idCardAccepted`, the
  failing text mentions the ID card.
- **Many blocked countries** (expiry in < 3 months → all 29 Schengen states): Pasportum groups
  Schengen states under one collapsible row "Şengen ölkələri (29)" with the shared reason; list
  stays scrollable.
- **Trips far ahead** (> 11 months): checked like any trip.
- **Language change**: copy follows the UI language; dates formatted with the existing helpers.
- **Telegram not linked / no push**: fallback to email; none → counted undelivered.
- **Encryption key rotation**: same as other encrypted fields (existing backfill script pattern).

## Risks

- **Wrong rule → user turned away or cancels needlessly**: only admin-verified rules with a
  source link; neutral text elsewhere; every card ends with "Son qərarı sərhəd və aviaşirkət
  verir — rəsmi saytı yoxlayın" + source link. No rule texts invented.
- **Few verified rules at launch** (0 until an admin verifies the 34 drafts): the feature then
  shows mostly neutral lines and the "ends during trip" fact; owner question 1.
- **Privacy**: date encrypted, minimal; not in analytics, logs or the offline pack.
- **Cost**: none (no provider).

## Owner decisions needed

1. **Rule source**: (a) seed the 34 drafts listed above from texts already in the repo, hidden
   until an admin verifies each against its source; other countries neutral. **Recommend yes**,
   and that an admin verifies them before release. (b) Ask sherpa° whether their API returns
   passport-validity months; **recommend ask, build an import later** (review items only).
2. **One passport or several**: **Recommend one (the primary) now**; dual citizens later.
3. **Free vs Premium**: **Recommend free for everyone** (safety feature, no provider cost).
4. **Storage**: **Recommend encrypt the date, no plaintext month or schedule column**; the worker
   decrypts daily in batches.
5. **Changing the passport country clears the date**: **Recommend yes** (another document).
6. **Warnings**: "tight" when the margin is ≤ 30 days, "soon" list within 90 days, reminders only
   at 9 / 6 / 3 months (no message on the expiry day). **Recommend as listed.**

**Decision 2026-12-27 (recommended defaults)**:

1. Rule source: the 34 drafts are seeded hidden (`verifiedBy = "seed-draft"`); an admin verifies
   each against its source before users see it. Every other country shows "check the official
   site", never OK. sherpa° question asked later; no import this run.
2. One passport only (the primary).
3. Free for everyone.
4. The expiry date is encrypted; no plaintext month or schedule column; the worker decrypts in
   batches.
5. Changing the passport country clears the date (and its reminder logs).
6. "Tight" at ≤ 30 days margin, "soon" within 90 days, reminders at 9, 6 and 3 months only.

## Design

### Where it lives

- **Profile** (web `/[locale]/profile`, mobile Profile tab): the date field sits **inside the
  "Pasportum" fieldset**, right under the country picker — the passport is one thing.
- **Pasportum page** `/[locale]/passport` (web) / `app/passport.tsx` (mobile). Entry points: a
  "Pasport müddəti" link row in Profile (web profile page card, mobile Profile list), the home /
  Explore banner, every badge and card below, the reminder message. Not in the tab bar (tab bar
  stays Explore, Search, Prices, Visa, More); web "More" menu gets "Pasportum" under Səfərlərim.
- **Country page** (web + mobile): "Pasport tələbi" block directly under the visa block.
- **Səfərlərim list**: chip on the trip row; **trip page**: card directly under the visa warning
  (`TripVisaWarning`), above flight/hotel.
- **Home country list / Explore**: banner above the groups + chip on rows.

### Profile — date field

Main action stays **Save profile**. Under the passport chips:

- Label `passportValidity.expiryLabel` "Pasportun bitmə tarixi (istəyə bağlı)".
- Web: `<input type="date">` with the shared `inputCls`, `min` = 2000-01-01, `max` = today + 15 y,
  `aria-describedby` hint. Mobile: a field-looking `Pressable` (48 px) showing the date or
  "Tarix seçin", opening the native date picker; typed date on web builds.
- Hint (muted xs, `ShieldCheck` icon as today): `passportValidity.expiryHint` "Yalnız bitmə
  tarixi saxlanılır, şifrələnmiş. Pasport nömrəsi soruşulmur." (replaces `profile.passportHint`
  when the field is shown).
- Below, only when a date is set: switch (`Toggle` on mobile, checkbox styled as the
  notifications switches on web) `passportValidity.remindLabel` "Bitmədən 9, 6 və 3 ay əvvəl
  xatırlat" (default on), and a text button `passportValidity.clear` "Tarixi sil" (44 px, no
  confirm — it is undoable by typing again).
- After save with a date: inline success line with link `passportValidity.seeResult` "Hansı
  ölkələrə gedə bilərəm? →" to Pasportum.
- Error: field ring rose + `passportValidity.expiryError` "Düzgün tarix yazın (gün.ay.il)."
- Changing the country while a date is set: inline note `passportValidity.countryChangeNote`
  "Ölkəni dəyişsəniz, bitmə tarixi silinəcək." shown before save.

### Pasportum page

Phone: single column; desktop: max-w-3xl centred, same cards. Main action: **understand where the
passport is not enough** (no primary button unless there is no date).

1. **Summary card** (`Card`): flag + `passportValidity.title` "Pasportum" (h1), line
   "Azərbaycan pasportu · {date} bitir" and a status pill (icon + word):
   - > 9 months left, nothing blocked: `CheckCircle2` "Hələ vaxt var · {n} ay qalıb" (neutral
     ink pill, not green "OK" — we do not know every country).
   - blocked ≥ 1: `AlertTriangle` amber "{n} ölkə üçün kifayət etmir".
   - expired: `XCircle` rose "Müddəti bitib".
   Text button "Tarixi dəyiş" → profile#passport.
2. **"Bu ölkələrə pasportunuzla gedə bilməzsiniz ({n})"** (h2): rows (≥ 56 px, whole row a link
   to the country page): flag, name, reason line in muted text
   (`passportValidity.reason.arrival` "Girişdən sonra {m} ay etibarlı olmalıdır" /
   `reason.departure` "Çıxışdan sonra {m} ay etibarlı olmalıdır" / `reason.stay` "Bütün səfər
   boyu etibarlı olmalıdır"), trailing `ChevronRight`. Schengen states collapse into one
   `<details>` row "Şengen ölkələri ({n})" with the shared reason. ID-card rule adds a second
   line "Şəxsiyyət vəsiqəsi ilə girmək olar".
3. **"Tezliklə kifayət etməyəcək ({n})"**: same rows, reason "{date} tarixinədək gedin"
   (`passportValidity.goBy` for arrival basis) / "{date} tarixinədək qayıdın" (`returnBy`,
   departure basis).
4. **Note card** (ink-50): `passportValidity.coverage` "{r} ölkə üçün pasport tələbini
   yoxlamışıq. Digər {k} ölkə üçün rəsmi saytı yoxlayın." + `passportValidity.disclaimer`.
5. Footer link "Səfərlərim" when the user has trips.

States: **no date** → empty card with `IdCard` icon, `passportValidity.emptyTitle` "Pasportun
bitmə tarixini əlavə edin", `emptyBody` "Hansı ölkələrə bu pasportla gedə bilməyəcəyinizi və
yeniləmə vaxtını göstərəcəyik.", primary button `addDate` "Tarixi əlavə et" → profile#passport.
**Nothing blocked or soon** → section 2/3 replaced by one line `noneBlocked` "Yoxlanmış ölkələrin
heç biri üçün problem yoxdur." (not "hər yerə gedə bilərsiniz"). **Expired** → summary rose, list
replaced by `expiredBody` "Pasportunuzun müddəti bitib. Səfərdən əvvəl yeniləyin." **Loading**:
skeleton cards (web) / `Loading` (mobile). **Error**: `ErrorState` with retry. **Signed out**:
existing sign-in prompt.

### Country page — "Pasport tələbi" block

A `Card` row in the visa section, icon `IdCard` (lucide) / `id-card-outline` (Ionicons):

- **Verified rule, signed out or no date**: title `passportValidity.blockTitle` "Pasport tələbi",
  rule sentence (reason keys above) + `blankPages` "· {n} boş səhifə", ID-card line if any,
  source link "Mənbə" (`ExternalLink`, host shown). Signed-in without date: link "Tarixi əlavə
  edin, yoxlayaq".
- **With date**: one status line first, then the rule sentence:
  - ok: `CheckCircle2` emerald "Pasportunuz {date}-dək getmək üçün kifayətdir" (arrival basis:
    "{date} tarixinədək gedə bilərsiniz"; departure: "{date} tarixinədək qayıtmalısınız").
  - soon: amber `Clock` same sentence + "· tezliklə".
  - blocked: rose-800 on rose-50, `AlertTriangle`, `blocked` "Pasportunuzla bu ölkəyə artıq
    gedə bilməzsiniz — yeniləmək lazımdır."
  - expired: `expired` "Pasportunuzun müddəti bitib."
- **No verified rule**: neutral ink-50 card, `Info` icon, `noRule` "Bu ölkənin pasport
  tələbi bizdə yoxdur. Rəsmi saytda yoxlayın." + visa `sourceUrl` link when present. No status
  line even with a date, except `expired`.
- Footer (all variants with a rule): `disclaimer` muted xs.

### Səfərlərim and trip page

- **List row chip** (only for problems): `AlertTriangle` + `passportValidity.chip` "Pasport"
  amber (fails / ends_during_trip / expired); `Clock` + "Pasport" ink for tight. Never a chip for
  ok or no_rule. `aria-label` = full status sentence.
- **Trip card** under the visa warning (same amber card style as `TripVisaWarning` for problems):
  - fails: "Pasportunuz bu səfər üçün kifayət etmir: {date} tarixinədək etibarlı olmalıdır,
    sizinki {expiry} bitir." + reason + source link + button-link "Pasportum".
  - ends_during_trip: "Pasportunuzun müddəti səfər bitmədən ({expiry}) bitir."
  - tight: ink card "Pasport tələbi az fərqlə ödənir ({n} gün). Rəsmi saytda yoxlayın."
  - ok: one quiet line with `CheckCircle2` "Pasport tələbi ödənir ({date}-dək lazımdır)."
  - no_rule: neutral line `noRuleTrip` "Bu ölkənin pasport tələbi bizdə yoxdur — rəsmi saytda
    yoxlayın."
  - no date: link line "Pasportun bitmə tarixini əlavə edin — səfər üçün yoxlayaq".
- Same on mobile (`Notice` tone warn/error + text links ≥ 44 px).

### Home list / Explore banner

Signed-in with a date and ≥ 1 blocked: an amber banner above the groups, `AlertTriangle` +
`passportValidity.banner` "Pasportunuzla {n} ölkəyə gedə bilməzsiniz" + link "Siyahıya bax" →
Pasportum. Expired: "Pasportunuzun müddəti bitib" + link. Blocked rows in the grouped list get the
"Pasport" chip after the name (icon + word). No banner when nothing is blocked (silence is fine;
no green "all good").

### Reminder copy

`buildPassportExpiryMessage(locale, { step, expiresOn, blockedCount, trips, url })`; title
`passportValidity.msg.title` "Pasport müddəti", body:

- 9: `msg.m9` "Pasportunuzun müddəti {date} bitir — 9 ay qalıb. Bəzi ölkələr girişdə 3–6 ay əlavə
  müddət istəyir; yeniləməni indidən planlaşdırın."
- 6: `msg.m6` "Pasportunuzun müddəti {date} bitir — 6 ay qalıb. Girişdən sonra 6 ay tələb edən
  ölkələrə artıq gedə bilməyəcəksiniz."
- 3: `msg.m3` "Pasportunuzun müddəti {date} bitir — 3 ay qalıb. Şengen və bir çox ölkə üçün artıq
  kifayət etmir. Pasportu yeniləyin."
- then, if any: `msg.blocked` "Hazırda {n} ölkə üçün kifayət etmir." and per trip (≤ 3)
  `msg.trip` "{country} səfəriniz ({date}) üçün kifayət etmir."
- link `msg.cta` "Ölkələrə baxın" → `{site}/{locale}/passport`. Email subject = title + date.

Note for the developer: the "3–6 ay" and "Şengen" phrases are generic; keep them only if the
Schengen drafts are verified at release, else drop the "Şengen" clause (`msg.m3` without it is
`msg.m3Plain`).

### Copy (i18n keys, az · en · ru · tr)

| Key | az | en | ru | tr |
|---|---|---|---|---|
| `passportValidity.expiryLabel` | Pasportun bitmə tarixi (istəyə bağlı) | Passport expiry date (optional) | Срок действия паспорта (необязательно) | Pasaport bitiş tarihi (isteğe bağlı) |
| `passportValidity.expiryHint` | Yalnız bitmə tarixi saxlanılır, şifrələnmiş. Pasport nömrəsi soruşulmur. | We store only the expiry date, encrypted. We never ask for the passport number. | Храним только дату окончания, в зашифрованном виде. Номер паспорта не запрашиваем. | Yalnızca bitiş tarihi şifreli saklanır. Pasaport numarası istenmez. |
| `passportValidity.pickDate` | Tarix seçin | Choose a date | Выберите дату | Tarih seçin |
| `passportValidity.expiryError` | Düzgün tarix yazın (gün.ay.il). | Enter a valid date (dd.mm.yyyy). | Введите правильную дату (дд.мм.гггг). | Geçerli bir tarih girin (gg.aa.yyyy). |
| `passportValidity.remindLabel` | Bitmədən 9, 6 və 3 ay əvvəl xatırlat | Remind me 9, 6 and 3 months before it expires | Напомнить за 9, 6 и 3 месяца до окончания | Bitmeden 9, 6 ve 3 ay önce hatırlat |
| `passportValidity.clear` | Tarixi sil | Remove date | Удалить дату | Tarihi sil |
| `passportValidity.seeResult` | Hansı ölkələrə gedə bilərəm? | Where can I go? | Куда я могу поехать? | Nereye gidebilirim? |
| `passportValidity.countryChangeNote` | Ölkəni dəyişsəniz, bitmə tarixi silinəcək. | Changing the country removes the expiry date. | При смене страны дата окончания удалится. | Ülkeyi değiştirirseniz bitiş tarihi silinir. |
| `passportValidity.title` | Pasportum | My passport | Мой паспорт | Pasaportum |
| `passportValidity.expiresOn` | {country} pasportu · {date} bitir | {country} passport · expires {date} | Паспорт: {country} · до {date} | {country} pasaportu · {date} tarihinde bitiyor |
| `passportValidity.timeLeft` | Hələ vaxt var · {n} ay qalıb | Time left · {n} months | Ещё есть время · {n} мес. | Henüz vakit var · {n} ay kaldı |
| `passportValidity.blockedPill` | {n} ölkə üçün kifayət etmir | Not enough for {n} countries | Недостаточно для {n} стран | {n} ülke için yetersiz |
| `passportValidity.expiredPill` | Müddəti bitib | Expired | Срок истёк | Süresi doldu |
| `passportValidity.changeDate` | Tarixi dəyiş | Change date | Изменить дату | Tarihi değiştir |
| `passportValidity.blockedTitle` | Bu ölkələrə pasportunuzla gedə bilməzsiniz ({n}) | You can't enter these countries with your passport ({n}) | С вашим паспортом нельзя въехать в эти страны ({n}) | Bu ülkelere pasaportunuzla giremezsiniz ({n}) |
| `passportValidity.soonTitle` | Tezliklə kifayət etməyəcək ({n}) | Soon not enough ({n}) | Скоро будет недостаточно ({n}) | Yakında yetmeyecek ({n}) |
| `passportValidity.reason.arrival` | Girişdən sonra {m} ay etibarlı olmalıdır | Must be valid {m} months after arrival | Должен действовать {m} мес. после въезда | Girişten sonra {m} ay geçerli olmalı |
| `passportValidity.reason.departure` | Çıxışdan sonra {m} ay etibarlı olmalıdır | Must be valid {m} months after departure | Должен действовать {m} мес. после выезда | Çıkıştan sonra {m} ay geçerli olmalı |
| `passportValidity.reason.stay` | Bütün səfər boyu etibarlı olmalıdır | Must be valid for the whole stay | Должен действовать всё время поездки | Kalış süresi boyunca geçerli olmalı |
| `passportValidity.blankPages` | {n} boş səhifə | {n} blank pages | {n} чистые страницы | {n} boş sayfa |
| `passportValidity.idCard` | Şəxsiyyət vəsiqəsi ilə də girmək olar | You can also enter with an ID card | Можно въехать и по ID-карте | Kimlik kartıyla da girilebilir |
| `passportValidity.schengenGroup` | Şengen ölkələri ({n}) | Schengen countries ({n}) | Страны Шенгена ({n}) | Schengen ülkeleri ({n}) |
| `passportValidity.goBy` | {date} tarixinədək gedə bilərsiniz | You can arrive until {date} | Въехать можно до {date} | {date} tarihine kadar girebilirsiniz |
| `passportValidity.returnBy` | {date} tarixinədək qayıtmalısınız | You must leave by {date} | Выехать нужно до {date} | {date} tarihine kadar çıkmalısınız |
| `passportValidity.coverage` | {r} ölkə üçün pasport tələbini yoxlamışıq. Digər {k} ölkə üçün rəsmi saytı yoxlayın. | We have checked passport rules for {r} countries. For the other {k}, check the official site. | Мы проверили требования к паспорту для {r} стран. Для остальных {k} смотрите официальный сайт. | {r} ülke için pasaport kuralını kontrol ettik. Diğer {k} ülke için resmî siteye bakın. |
| `passportValidity.disclaimer` | Son qərarı sərhəd xidməti və aviaşirkət verir — rəsmi saytı yoxlayın. | The border service and airline decide — check the official site. | Окончательное решение за погранслужбой и авиакомпанией — проверьте официальный сайт. | Son kararı sınır görevlisi ve havayolu verir — resmî siteyi kontrol edin. |
| `passportValidity.emptyTitle` | Pasportun bitmə tarixini əlavə edin | Add your passport expiry date | Добавьте срок действия паспорта | Pasaport bitiş tarihini ekleyin |
| `passportValidity.emptyBody` | Hansı ölkələrə bu pasportla gedə bilməyəcəyinizi və yeniləmə vaxtını göstərəcəyik. | We'll show where this passport won't get you in and when to renew it. | Покажем, куда с этим паспортом не въехать и когда его продлить. | Bu pasaportla nereye giremeyeceğinizi ve ne zaman yenilemeniz gerektiğini gösteririz. |
| `passportValidity.addDate` | Tarixi əlavə et | Add date | Добавить дату | Tarih ekle |
| `passportValidity.addDateCheck` | Tarixi əlavə edin, yoxlayaq | Add the date and we'll check | Добавьте дату — мы проверим | Tarihi ekleyin, kontrol edelim |
| `passportValidity.noneBlocked` | Yoxlanmış ölkələrin heç biri üçün problem yoxdur. | No problem for any of the countries we've checked. | Для проверенных стран проблем нет. | Kontrol ettiğimiz ülkelerin hiçbirinde sorun yok. |
| `passportValidity.expiredBody` | Pasportunuzun müddəti bitib. Səfərdən əvvəl yeniləyin. | Your passport has expired. Renew it before you travel. | Срок действия паспорта истёк. Продлите его до поездки. | Pasaportunuzun süresi doldu. Seyahatten önce yenileyin. |
| `passportValidity.blockTitle` | Pasport tələbi | Passport requirement | Требование к паспорту | Pasaport şartı |
| `passportValidity.source` | Mənbə | Source | Источник | Kaynak |
| `passportValidity.okCountry` | Pasportunuz kifayətdir: {when} | Your passport is enough: {when} | Паспорта достаточно: {when} | Pasaportunuz yeterli: {when} |
| `passportValidity.soonSuffix` | tezliklə | soon | скоро | yakında |
| `passportValidity.blocked` | Pasportunuzla bu ölkəyə artıq gedə bilməzsiniz — yeniləmək lazımdır. | You can no longer enter this country with your passport — it needs renewing. | С вашим паспортом въехать сюда уже нельзя — его нужно продлить. | Pasaportunuzla bu ülkeye artık giremezsiniz — yenilemeniz gerekir. |
| `passportValidity.expired` | Pasportunuzun müddəti bitib. | Your passport has expired. | Срок действия паспорта истёк. | Pasaportunuzun süresi doldu. |
| `passportValidity.noRule` | Bu ölkənin pasport tələbi bizdə yoxdur. Rəsmi saytda yoxlayın. | We don't have this country's passport rule. Check the official site. | У нас нет требований этой страны к паспорту. Проверьте официальный сайт. | Bu ülkenin pasaport şartı bizde yok. Resmî siteyi kontrol edin. |
| `passportValidity.chip` | Pasport | Passport | Паспорт | Pasaport |
| `passportValidity.tripFails` | Pasportunuz bu səfər üçün kifayət etmir: {required} tarixinədək etibarlı olmalıdır, sizinki {expiry} bitir. | Your passport isn't enough for this trip: it must be valid until {required}, yours expires {expiry}. | Паспорта недостаточно для этой поездки: нужен до {required}, ваш действует до {expiry}. | Pasaportunuz bu seyahat için yetersiz: {required} tarihine kadar geçerli olmalı, sizinki {expiry} tarihinde bitiyor. |
| `passportValidity.tripEnds` | Pasportunuzun müddəti səfər bitmədən ({expiry}) bitir. | Your passport expires before the trip ends ({expiry}). | Паспорт истекает до конца поездки ({expiry}). | Pasaportunuz seyahat bitmeden ({expiry}) sona eriyor. |
| `passportValidity.tripTight` | Pasport tələbi az fərqlə ödənir ({n} gün). Rəsmi saytda yoxlayın. | The passport rule is met by a small margin ({n} days). Check the official site. | Требование выполняется с небольшим запасом ({n} дн.). Проверьте официальный сайт. | Pasaport şartı az farkla karşılanıyor ({n} gün). Resmî siteyi kontrol edin. |
| `passportValidity.tripOk` | Pasport tələbi ödənir ({required} tarixinədək lazımdır). | Passport rule met (needed until {required}). | Требование к паспорту выполнено (нужен до {required}). | Pasaport şartı karşılanıyor ({required} tarihine kadar gerekli). |
| `passportValidity.noRuleTrip` | Bu ölkənin pasport tələbi bizdə yoxdur — rəsmi saytda yoxlayın. | We don't have this country's passport rule — check the official site. | Требований этой страны к паспорту у нас нет — проверьте официальный сайт. | Bu ülkenin pasaport şartı bizde yok — resmî siteyi kontrol edin. |
| `passportValidity.tripAddDate` | Pasportun bitmə tarixini əlavə edin — səfər üçün yoxlayaq | Add your passport expiry date and we'll check this trip | Добавьте срок действия паспорта — проверим поездку | Pasaport bitiş tarihini ekleyin, seyahati kontrol edelim |
| `passportValidity.banner` | Pasportunuzla {n} ölkəyə gedə bilməzsiniz | You can't enter {n} countries with your passport | С вашим паспортом нельзя въехать в {n} стран | Pasaportunuzla {n} ülkeye giremezsiniz |
| `passportValidity.seeList` | Siyahıya bax | See the list | Смотреть список | Listeyi gör |
| `passportValidity.menu` | Pasport müddəti | Passport expiry | Срок паспорта | Pasaport süresi |
| `passportValidity.msg.title` | Pasport müddəti | Passport expiry | Срок действия паспорта | Pasaport süresi |
| `passportValidity.msg.m9` | Pasportunuzun müddəti {date} bitir — 9 ay qalıb. Bəzi ölkələr girişdə 3–6 ay əlavə müddət istəyir; yeniləməni indidən planlaşdırın. | Your passport expires on {date} — 9 months left. Some countries require 3–6 extra months at entry; plan the renewal now. | Паспорт действует до {date} — осталось 9 месяцев. Некоторые страны требуют 3–6 месяцев запаса при въезде; запланируйте продление. | Pasaportunuz {date} tarihinde bitiyor — 9 ay kaldı. Bazı ülkeler girişte 3–6 ay ek süre ister; yenilemeyi şimdiden planlayın. |
| `passportValidity.msg.m6` | Pasportunuzun müddəti {date} bitir — 6 ay qalıb. Girişdən sonra 6 ay tələb edən ölkələrə artıq gedə bilməyəcəksiniz. | Your passport expires on {date} — 6 months left. You can no longer enter countries that require 6 months after arrival. | Паспорт действует до {date} — осталось 6 месяцев. В страны, где нужно 6 месяцев после въезда, уже не попасть. | Pasaportunuz {date} tarihinde bitiyor — 6 ay kaldı. Girişten sonra 6 ay isteyen ülkelere artık giremezsiniz. |
| `passportValidity.msg.m3` | Pasportunuzun müddəti {date} bitir — 3 ay qalıb. Şengen və bir çox ölkə üçün artıq kifayət etmir. Pasportu yeniləyin. | Your passport expires on {date} — 3 months left. It's no longer enough for Schengen and many other countries. Renew it. | Паспорт действует до {date} — осталось 3 месяца. Для Шенгена и многих стран его уже недостаточно. Продлите паспорт. | Pasaportunuz {date} tarihinde bitiyor — 3 ay kaldı. Schengen ve birçok ülke için artık yetmiyor. Pasaportu yenileyin. |
| `passportValidity.msg.m3Plain` | Pasportunuzun müddəti {date} bitir — 3 ay qalıb. Bir çox ölkə üçün artıq kifayət etməyə bilər. Pasportu yeniləyin. | Your passport expires on {date} — 3 months left. It may no longer be enough for many countries. Renew it. | Паспорт действует до {date} — осталось 3 месяца. Для многих стран его может быть уже недостаточно. Продлите паспорт. | Pasaportunuz {date} tarihinde bitiyor — 3 ay kaldı. Birçok ülke için artık yetmeyebilir. Pasaportu yenileyin. |
| `passportValidity.msg.blocked` | Hazırda {n} ölkə üçün kifayət etmir. | It's already not enough for {n} countries. | Уже недостаточно для {n} стран. | Şu an {n} ülke için yetersiz. |
| `passportValidity.msg.trip` | {country} səfəriniz ({date}) üçün kifayət etmir. | Not enough for your {country} trip ({date}). | Недостаточно для поездки в {country} ({date}). | {country} seyahatiniz ({date}) için yetersiz. |
| `passportValidity.msg.cta` | Ölkələrə baxın | See countries | Посмотреть страны | Ülkelere bakın |

Counts use the existing `plural` helper (ru "страны/стран", az/tr no plural change). Dates via the
existing locale date helpers ("15 avq 2027"). Admin strings `admin.passportRules.*` (az/en/ru/tr,
admin pages already translated): list title "Pasport qaydaları", columns, "Qaralama", "Yoxlanmalı",
"Təsdiqlə", form labels "Əsas: giriş / çıxış", "Əlavə ay", "Boş səhifə", "Şəxsiyyət vəsiqəsi ilə
giriş", "Mənbə URL", "Admin qeydi".

### Accessibility

- Every status = icon + word (+ colour); chips carry `aria-label` with the full sentence; never
  colour alone. Rose/amber text uses the 800 shades on 50 backgrounds (≥ 4.5:1, as the existing
  amber cards).
- Date input has a visible label and hint linked by `aria-describedby`; error announced
  (`aria-invalid`, `role="alert"` on the message). Mobile picker trigger has
  `accessibilityRole="button"` and label "Pasportun bitmə tarixi, {date | seçilməyib}".
- Rows, links, "Tarixi sil", switches ≥ 44 px; country rows on Pasportum are single links (one
  tab stop each); Schengen `<details>` summary is keyboard-operable.
- Reading order: status line before the rule sentence; summary card before lists.
- Long country names wrap; dates never wrap (`whitespace-nowrap`).
