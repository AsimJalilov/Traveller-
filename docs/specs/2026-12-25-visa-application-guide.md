# Visa application guide ("Viza müraciəti bələdçisi")

## Idea

Owner (25 Dec 2026): "visa müraciət üçün müraciət və visa üçün lazım olan sənəd siyahısı şengen
amerikan ingiltərə və s və necə doldurmaq lazımdır hara nə yazmaq detallə real nümunə" — for
visa-required destinations, starting with the Schengen area, the USA and the UK for Azerbaijani
passport holders: the document list, the application steps, how to fill in the official form field
by field with a worked example, common mistakes, fees and processing time, and a personal tracker.

**Owner wording "real nümunə"**: the worked example uses a **fictional sample person**, clearly
labelled as a sample, never a real person's data. This is the closest allowed version.

## Problem and users

AZ passport holders applying for a Schengen, US or UK visitor visa for the first time. Today they
piece together forum posts, agency advice and long official pages, and make form mistakes that
cost a refusal or a new appointment. After this feature one page per destination and visa type
tells them what to prepare, in which order, what each form field means and what to write, and lets
them tick off their own progress with reminders.

## Scope

- Destinations: Schengen states that already have checklists (DE, IT) plus others the admin adds,
  US, GB. Visa type **tourist** first (`visaKind`), other kinds later via admin.
- Sections on `/[locale]/visa/[slug]` (web) and `app/visa/[slug].tsx` (mobile), as tabs/anchors:
  1. **Sənədlər** — the existing checklist, now per visa kind.
  2. **Addımlar** — ordered application steps, each with an optional official link.
  3. **Formu necə doldurmaq** — field-by-field guide for the official form (Schengen harmonised
     application form, US DS-160, UK online visitor visa form): field reference, official label,
     what it means, what to write, the **sample value** of the fictional person, and a field tip.
  4. **Tez-tez edilən səhvlər** — common mistakes list.
  5. **Rüsum və müddət** — fees per applicant category and typical processing time, with source
     link.
  6. **Mənim müraciətim** — tracker (signed-in).
- **Tracker** steps: documents ready → appointment booked (via the official link) → applied →
  decision (approved / refused / withdrawn). Each step stores status and an optional date only.
- **Reminders** (optional): "check appointments weekly" creates an existing `Reminder` (prefilled
  passport + destination, counts toward the plan limit); "appointment tomorrow" sends one notice at
  09:00 Asia/Baku the day before the appointment date, via the existing notifier and channel
  fallback, once only.
- **Disclaimer** at the top of the guide: guidance, not legal advice; the official site and the
  consulate's decision always win; link to the official source.
- **AI helper** on the page answers from published guide data + checklist + VisaRule only, as
  today (sources, disclaimer, fixed "I don't know").
- **Admin**: structured editor for guides, steps, form fields, mistakes and fees; draft → publish.
- Country page and Səfərlərim visa warning link to the guide when a published one exists.

## Out of scope

- Scraping, monitoring or automating VFS Global, TLScontact, BLS, CEAC or any consulate site.
- Auto-filling, pre-filling, generating or submitting official forms; storing form answers.
- Booking appointments; storing application/reference numbers, passport numbers or documents.
- Paid application services, agencies, document translation.
- Visa types other than tourist in the first release; passports other than AZ (model supports it).

## Rules check

- **No scraping / automation**: only official links stored by admins; no fetch of VFS, TLScontact,
  BLS, CEAC or consulate pages by code. Tracker is manual.
- **No auto-fill / submit**: the form guide is reading material; no "copy all answers" or export
  of a filled form; sample values belong to the fictional person only.
- **Visa record rule**: every guide, form guide and fee record stores `sourceUrl`,
  `lastVerifiedAt`, `verifiedBy`; older than 30 days → "needs review" in admin only; users see the
  source link but no dates.
- **Personal data minimum**: tracker stores step status and dates only; included in data export
  and deleted with the account.
- **Adapters**: no new external provider. Reminders reuse `Reminder` and the notifier.
- **AI helper**: grounded in stored, **published** data only; drafts never reach the model.
- **i18n**: content JSON localized (az required, en/ru/tr optional with fallback); UI strings in
  i18n files.

## Content sourcing (owner decision)

This content must be accurate, and this environment cannot reach official government sites (most
hosts are blocked by the network policy). Options:

- **A. Admin editor + seeded draft skeleton.** Seed creates `draft` records: section structure,
  field references and empty "what to write" texts marked `DRAFT — verify`. An admin fills and
  checks them against the official source, then publishes. **Drafts are never shown to users or
  the AI helper.**
- **B. Owner supplies the texts** (e.g. a document per form) that the developer imports as drafts;
  the admin still verifies and publishes.
- **C. Allow official hosts** in the environment network policy (exact hosts chosen by the owner,
  e.g. the EU, US State Department and GOV.UK information pages — never CEAC, VFS, TLScontact or
  BLS) so an agent can prepare drafts from the official pages; the admin still verifies.

**Recommendation: A, with C as an optional speed-up.** Ship the editor and empty draft skeletons;
nothing is published until an admin verifies it. This spec does **not** contain the real
field-by-field guidance; the developer must not invent it.

### Structure of one form field (illustrative only — not verified content)

> ILLUSTRATIVE EXAMPLE, NOT VERIFIED — shows the shape of a record, not guidance to publish.
>
> - Form: Schengen harmonised application form · Field ref: `1` · Official label: "Surname
>   (Family name)"
> - Meaning (az): "Pasportda yazılan soyad."
> - What to write (az): "Pasportdakı kimi, eyni latın hərfləri ilə."
> - Sample value: `NÜMUNƏOVA` (fictional sample person "Aysel Nümunəova")
> - Tip: "Pasportdakı yazılışdan fərqli yazmayın."

## What exists

- `VisaChecklist`, `ChecklistItem`, `ChecklistProgress` (`schema.prisma`);
  `packages/core/src/checklist/checklist.ts` (`checklistInputSchema`, `pickLocalized`, localized
  JSON with az required, `MAX_CHECKLIST_ITEMS`).
- Seed checklists: `packages/db/src/fixtures/seed-data.ts` (DE, IT Schengen, GB, …, marked SAMPLE).
- Admin checklist CRUD with language tabs: `apps/web/src/app/[locale]/admin/checklists`;
  stale-first lists; `packages/core/src/visa/freshness.ts` (`VISA_RECORD_MAX_AGE_DAYS`),
  `visa/source.ts` (`isValidSourceUrl`).
- Visa pages `apps/web/src/app/[locale]/visa/[slug]/page.tsx`, `components/visa`,
  `assistant-action.ts`; `packages/core/src/assistant/assistant.ts` (`AssistantContext`).
- Reminders: `Reminder`, `packages/core/src/reminders/schedule.ts`, `/[locale]/reminders`,
  `/api/v1/reminders`; one-off notice pattern: `TripReminderLog` + worker trip-reminders.
- Data export and `deleteUserEverywhere`; plan limits `billing/plans.ts`.
- Mobile: `apps/mobile/app/visa/[slug].tsx`, `app/(tabs)/visa.tsx`, `src/api-core.ts`.

## Changes

- **Data model** (`schema.prisma`):
  - `VisaChecklist.visaKind String @default("tourist") @db.VarChar(20)`; unique becomes
    `[passportCountryCode, destinationCode, visaKind]` (existing rows = tourist).
  - `enum GuideStatus { draft published }`.
  - `VisaFormGuide { id, code unique (e.g. "schengen_c", "us_ds160", "uk_visitor"), name Json,
    officialFormUrl, status, sourceUrl, lastVerifiedAt, verifiedBy, publishedAt?, publishedBy? }`
    — shared by all destinations using that form.
  - `VisaFormField { id, formGuideId, order, section Json?, fieldRef VarChar(20), officialLabel
    String, meaning Json, whatToWrite Json, sampleValue String, tip Json?, sourceUrl? }`.
  - `VisaGuide { id, passportCountryCode, destinationCode, visaKind, formGuideId?, status,
    intro Json?, officialApplyUrl?, sourceUrl, lastVerifiedAt, verifiedBy, publishedAt?,
    publishedBy? }`, unique `[passport, destination, visaKind]`.
  - `VisaGuideStep { id, guideId, order, title Json, body Json, officialUrl? }`;
    `VisaGuideMistake { id, guideId, order, text Json }`.
  - `VisaFee { id, guideId, order, category Json, amount Int?, currency VarChar(3)?,
    processingText Json, sourceUrl, lastVerifiedAt, verifiedBy }`.
  - `VisaApplication { id, userId, passportCountryCode, destinationCode, visaKind, tripId?,
    documentsReadyAt Date?, appointmentBookedAt Date?, appointmentDate Date?, appliedAt Date?,
    decision ('pending'|'approved'|'refused'|'withdrawn') default pending, decisionAt Date?,
    remindAppointment Boolean default true, createdAt, updatedAt }`, cascade on user delete; max
    10 non-final per user. No free-text fields.
  - `VisaApplicationReminderLog { applicationId, kind, step, sentAt }` (once-only, like
    `TripReminderLog`).
- **Core** `packages/core/src/visa-guide/`:
  - zod schemas for each admin form (localized, az required; URLs via `isValidSourceUrl`; limits
    e.g. 80 fields per form, 30 steps, 20 mistakes).
  - `canPublish(record)` → errors when sourceUrl/verifiedBy missing, `verifiedBy == "seed-draft"`,
    any required text still has the `DRAFT` marker, or the admin did not tick "checked against the
    official source".
  - `validateSampleValue(value)` → rejects emails not on `example.com`, phone numbers not in the
    reserved fictional pattern, and values matching an AZ passport number pattern.
  - `trackerStep(app)` → current step + next action; `applicationInputSchema` (dates not in the
    far past, decision date ≥ applied date).
  - `dueApplicationReminders(app, today)` → "appointment tomorrow" once.
  - Assistant: `AssistantContext` gains published steps, form fields, mistakes, fees (with sources).
- **Seed**: draft `VisaFormGuide` for the three forms and draft `VisaGuide` for DE, IT, US, GB with
  `verifiedBy = "seed-draft"`, field rows with references only and `DRAFT — verify` texts.
- **Web**: visa page tabs/anchors for the six sections; only `published` content rendered; if no
  published guide, the page looks as today plus "Bələdçi hazırlanır". Sample blocks carry a
  "NÜMUNƏ — uydurma şəxs" label on every block. Tracker card with step buttons, date pickers,
  reminder switches.
- **Admin**: `/[locale]/admin/visa-guides` (stale first, draft/published filter), editors for
  guide, steps, mistakes, fees; `/admin/visa-forms` for form guides and fields (reorder, language
  tabs); Publish / Unpublish actions recording `publishedBy`; counted in the "needs review" total.
- **API**: `GET /api/v1/visa/[slug]/guide?kind=tourist` (published only);
  `GET/POST /api/v1/visa-applications`, `PATCH/DELETE /api/v1/visa-applications/[id]` (bearer,
  `REQUEST_LIMITS.trips`).
- **Worker**: `visa-application-reminders` daily at 09:00 Asia/Baku.
- **Mobile**: same sections on `visa/[slug]` (accordion), tracker card, reminder switches.
- **Export / deletion**: `VisaApplication` included in the JSON export and removed with the account.
- **i18n** (`visaGuide.*`): section titles, disclaimer, sampleLabel, fieldRef, meaning,
  whatToWrite, sample, tip, fees, processing, source, preparing, tracker steps and decisions,
  remindWeekly, remindAppointment, notify.appointmentTomorrow, limitReached, empty, error.

## Acceptance criteria

1. Existing checklists become `visaKind = tourist` and their ticks survive the migration
   (integration test).
2. A signed-in user on `/az/visa/germany` with a published guide sees the six sections, the
   disclaimer at the top and source links; no verification dates (screenshots 375 / 1440 px).
3. A draft guide or draft form guide is not rendered, not returned by
   `GET /api/v1/visa/[slug]/guide`, and not sent to the AI helper (tests).
4. `canPublish` fails for seed drafts, missing source, `DRAFT` text left, or unticked confirmation;
   passes once all are set (unit tests). The admin Publish button shows those errors.
5. Every sample block shows "NÜMUNƏ — uydurma şəxs" (screenshot); `validateSampleValue` rejects a
   non-example.com email and a passport-number-like value (unit tests).
6. The form guide has no "copy", "fill" or "submit" action and no link to auto-fill; official
   links point to the stored `officialFormUrl` / `officialApplyUrl` only (screenshot + test).
7. The fees section shows amount, currency, category and processing text from `VisaFee` with its
   source link; editing a fee in admin changes the page (integration test).
8. Tracker: marking "documents ready", "appointment booked" with a date, "applied" and "decision:
   approved" stores only those fields (DB assertion: no other columns written) and shows the next
   step (test).
9. With `remindAppointment` on and appointment date tomorrow, the worker sends one notice at 09:00
   Baku and none on a second run (unit test with fake clock + log).
10. "Remind me weekly" creates a `Reminder` for that passport + destination; at the plan limit the
    existing limit message appears (test).
11. The 11th active application → limit error (test). Signed-out users see the guide but the
    tracker shows a sign-in prompt.
12. Data export contains the user's applications; account deletion removes them (integration test).
13. Admin lists guides, form guides and fees older than 30 days as "needs review"; users see no
    date (screenshots).
14. AI helper asked a question not covered by published data answers the fixed "I don't know,
    check the official site" with the source link (test with mock assistant).
15. No code path fetches a VFS, TLScontact, BLS, CEAC or consulate host (static test over the
    adapters / grep in CI).
16. Mobile visa screen shows the sections and tracker in az and en (screenshots).
17. Lint, typecheck, i18n parity pass.

## Risks

- **Accuracy / liability**: wrong guidance can cause refusals. Drafts hidden, admin verification
  required, disclaimer and source link on every section, 30-day admin review.
- **Content effort**: three forms × many fields × four languages is substantial editorial work;
  az + en first, ru/tr fall back.
- **Form changes**: official forms change without notice → review flag, `officialFormUrl` always
  shown.
- **Privacy**: users may want to type answers into the app — deliberately not offered.
- **Legal**: field guidance close to "advice"; disclaimer wording should be lawyer-reviewed with the
  privacy policy.

## Owner decisions needed

1. Content sourcing: A (admin editor + draft skeleton), B (you supply texts) or C (allow official
   hosts)? — **Recommend A, optionally plus C for drafting; nothing published without admin
   verification.**
2. Which Schengen states first? — **Recommend the two with checklists (DE, IT) plus the ones most
   used by AZ applicants that you name; one shared Schengen form guide covers all.**
3. Languages for the first release of guide content? — **Recommend az + en, ru/tr fall back.**
4. Tracker limit: 10 active applications for everyone, no Premium difference? — **Recommend yes.**
5. Store an appointment date in the tracker (needed for the "tomorrow" reminder)? — **Recommend yes,
   date only, no time, no location, no reference number.**
