# Visa application guide ("Viza müraciəti bələdçisi")

## Idea

Owner (25 Dec 2026): "visa müraciət üçün müraciət və visa üçün lazım olan sənəd siyahısı şengen
amerikan ingiltərə və s və necə doldurmaq lazımdır hara nə yazmaq detallə real nümunə" — for
visa-required destinations (**all 29 Schengen states, the USA and the UK**) for Azerbaijani
passport holders: the document list, the application steps, how to fill in the official form
field by field with a worked example, common mistakes, fees and processing time, and a personal
tracker. Owner decisions (25 Dec 2026): content comes **from official sites and official sources
and is updated when they change**; guide in **az, ru, en and tr**; tracker limit 10; appointment
date only.

**Owner wording "real nümunə"**: the worked example uses a **fictional sample person**, clearly
labelled as a sample, never a real person's data. This is the closest allowed version.

## Problem and users

AZ passport holders applying for a Schengen, US or UK visitor visa, often for the first time.
Today they piece together forum posts, agency advice and long official pages, and make form
mistakes that cost a refusal or a new appointment. After this feature one page per destination and
visa type tells them, in their language, what to prepare, in which order, what each form field
means and what to write, with official sources, and lets them tick off their own progress.

## Scope

- **Destinations**: all 29 Schengen states — AT, BE, BG, CH, CZ, DE, DK, EE, ES, FI, FR, GR, HR,
  HU, IS, IT, LI, LT, LU, LV, MT, NL, NO, PL, PT, RO, SE, SI, SK — plus US and GB. The member list
  is stored data (`CountryGroupMember`, group `SCHENGEN`) with its own source, not a code constant.
- **Shared vs per-country**: the Schengen application form guide and the common Schengen rules
  (shared steps, shared documents, shared mistakes) are **one shared record set** for group
  `SCHENGEN`. Per-country records hold the differences: embassy or visa centre (official link
  only), extra documents, fees in local terms, local steps. The page shows shared + country
  content together. US and GB have their own full records.
- Visa type **tourist** first (`visaKind`); other kinds later via admin.
- Sections on `/[locale]/visa/[slug]` (web) and `app/visa/[slug].tsx` (mobile):
  1. **Sənədlər** — the existing checklist per visa kind (shared Schengen items + country extras).
  2. **Addımlar** — ordered steps, each with an optional official link.
  3. **Formu necə doldurmaq** — field-by-field guide for the official form (Schengen harmonised
     application form, US DS-160, UK online visitor visa form): field reference, official label,
     meaning, what to write, **sample value** of the fictional person, tip.
  4. **Tez-tez edilən səhvlər**.
  5. **Rüsum və müddət** — fees per applicant category and processing time, with source link.
  6. **Mənim müraciətim** — tracker (signed-in).
- **Languages**: az, en, ru and tr are **all required** for every published text.
- **Content from official sources, kept up to date** (see "Content sourcing and updates").
- **Tracker**: documents ready → appointment booked (via the official link) → applied → decision
  (approved / refused / withdrawn). Step status and dates only; appointment **date** only.
  Limit **10 active applications for every plan**.
- **Reminders** (optional): "check appointments weekly" creates an existing `Reminder` (counts
  toward the plan's reminder limit); "appointment tomorrow" sends one notice at 09:00 Asia/Baku the
  day before, via the existing notifier, once only.
- **Disclaimer** at the top: guidance, not legal advice; the official site and the consulate's
  decision always win; official source linked.
- **AI helper** answers from published guide data + checklist + VisaRule only (sources, disclaimer,
  fixed "I don't know").
- Country page and the Səfərlərim visa warning link to the guide when a published one exists.

## Out of scope

- Scraping, monitoring or automating VFS Global, TLScontact, BLS, CEAC or any consulate booking
  page; checking appointment availability.
- Auto-filling, generating or submitting official forms; storing form answers.
- Auto-publishing changed source content.
- Booking appointments; storing application/reference numbers, passport numbers or documents.
- Agencies, paid application services, translation of user documents.
- Visa types other than tourist in the first release; passports other than AZ (model supports it).

## Rules check

- **No scraping / automation of application systems**: the CLAUDE.md rule stays. The source
  watcher only reads **official information pages** on an allowlist (below); VFS, TLScontact, BLS,
  CEAC application pages and consulate booking pages are refused by host and path rules, enforced
  in code and tested.
- **No auto-fill / submit**: the form guide is reading material; no copy-all, export or pre-fill.
- **Visa record rule**: every guide, form, fee, group and checklist record stores `sourceUrl`,
  `lastVerifiedAt`, `verifiedBy`; older than 30 days or changed at source → "needs review" in admin
  only; users see source links but no dates or staleness warnings.
- **Never auto-published**: a wrong rule can cost a traveller their visa, so changed source content
  only flags the record; users keep seeing the last published (verified) text until an admin
  re-verifies.
- **Personal data minimum**: tracker = step status and dates; in export and account deletion.
- **Adapters**: new `GuideSourceFetcher` interface (mock + HTTP + GOV.UK Content API); no other new
  provider.
- **i18n**: all four languages required for content; UI strings in i18n files.

## Content sourcing and updates

Built like the existing visa refresh (`VISA_REFRESH_DAYS`, Admin → Visa review queue):

- **Allowed source kinds** (stored per record as `sourceKind`): `gov_uk` (gov.uk), `us_state_dept`
  (travel.state.gov), `eu_commission` (the European Commission's home-affairs pages), `national_mfa`
  (national foreign-ministry pages of Schengen states, exact hosts entered by the admin and kept in
  an admin-managed `GuideSourceHost` allowlist). `isAllowedGuideSource(url)` rejects anything else
  and always rejects VFS, TLScontact, BLS and CEAC hosts and booking/application paths.
- **Watcher job** `guide-source-check` every `GUIDE_SOURCE_CHECK_DAYS` (default 7):
  - For each distinct `sourceUrl` of published or draft records: GOV.UK pages via the GOV.UK
    Content API (`/api/content/<path>`, compare `public_updated_at` and a hash of the body);
    others via one HTTP GET, readable text extracted, normalised, SHA-256 hashed.
  - Respects robots.txt (cached per host for 24 h; disallowed → `blocked_by_robots`, no fetch), one
    request per page per run, a few seconds between requests to the same host, `User-Agent:
    TravelApp-guide-check/1.0` with no personal data, ETag / Last-Modified when offered. Results
    stored in `GuideSourceSnapshot` (hash, fetchedAt, status).
  - Hash changed → every record using that URL gets `reviewReason = source_changed`, shows first in
    the admin review queue, and admins get the existing admin notice (email/Telegram). Fetch errors
    3 runs in a row → `source_unreachable` in the queue.
  - Nothing is published or edited by the job.
- **Admin flow**: open the record, see "source changed on …" with a link to the source (and the
  old/new text excerpt where available), update the text in all 4 language tabs, tick "checked
  against the official source", re-verify → new `lastVerifiedAt`, `verifiedBy`, published.
- **First content**: seed creates **draft** skeletons (structure, field references, `DRAFT —
  verify` texts) for the shared Schengen set, 29 country records, US and GB. Admins (or the owner)
  write the texts from the official pages; drafts are never shown to users or the AI helper.
- **Network**: this environment cannot reach most official hosts; the production worker needs
  outbound access to the allowlisted hosts. Drafting with an agent here needs those exact hosts
  allowed (owner decision).
- This spec does **not** contain real field-by-field guidance; the developer must not invent it.

### Structure of one form field (illustrative only — not verified content)

> ILLUSTRATIVE EXAMPLE, NOT VERIFIED — shows the shape of a record, not guidance to publish.
>
> - Form: Schengen harmonised application form · Field ref: `1` · Official label: "Surname
>   (Family name)"
> - Meaning (az): "Pasportda yazılan soyad." (en/ru/tr tabs also required)
> - What to write (az): "Pasportdakı kimi, eyni latın hərfləri ilə."
> - Sample value: `NÜMUNƏOVA` (fictional sample person "Aysel Nümunəova")
> - Tip: "Pasportdakı yazılışdan fərqli yazmayın."

## What exists

- `VisaChecklist`, `ChecklistItem`, `ChecklistProgress`; `packages/core/src/checklist/checklist.ts`
  (`checklistInputSchema`, `pickLocalized`, `LocalizedText`).
- Seed checklists `packages/db/src/fixtures/seed-data.ts` (DE, IT Schengen, GB, …, marked SAMPLE).
- Admin checklist CRUD with language tabs `apps/web/src/app/[locale]/admin/checklists`; Admin →
  Visa review `admin/visa-review`; `visa/freshness.ts` (`VISA_RECORD_MAX_AGE_DAYS`),
  `visa/source.ts` (`isValidSourceUrl`).
- Visa refresh pattern: `packages/core/src/visa/refresh.ts` (sources, `User-Agent`),
  `apps/worker/src/visa-refresh.ts` (+ test), `VISA_REFRESH_DAYS`, admin notices.
- Visa pages `apps/web/src/app/[locale]/visa/[slug]/page.tsx`, `components/visa`,
  `assistant-action.ts`; `packages/core/src/assistant/assistant.ts`.
- Reminders: `Reminder`, `reminders/schedule.ts`; once-only pattern `TripReminderLog`.
- Data export, `deleteUserEverywhere`, `billing/plans.ts`.
- Mobile: `apps/mobile/app/visa/[slug].tsx`, `src/api-core.ts`.

## Changes

- **Data model** (`schema.prisma`):
  - `VisaChecklist.visaKind` (default `tourist`), unique `[passport, destination, visaKind]`;
    checklists may also belong to group `SCHENGEN` (`groupCode` nullable, destination nullable,
    one of the two set).
  - `CountryGroup { code, name Json, sourceUrl, lastVerifiedAt, verifiedBy }`,
    `CountryGroupMember { groupCode, countryCode }` (seed: 29 codes above, draft verification).
  - `enum GuideStatus { draft published }`; `enum ReviewReason { stale source_changed
    source_unreachable }`.
  - `VisaFormGuide { id, code unique (schengen_c, us_ds160, uk_visitor), name Json,
    officialFormUrl, ... }`, `VisaFormField { id, formGuideId, order, section Json?, fieldRef,
    officialLabel, meaning Json, whatToWrite Json, sampleValue, tip Json? }`.
  - `VisaGuide { id, passportCountryCode, destinationCode?, groupCode?, visaKind, formGuideId?,
    intro Json?, officialApplyUrl?, ... }` (shared Schengen guide = `groupCode SCHENGEN`; country
    guides hold differences).
  - `VisaGuideStep`, `VisaGuideMistake`, `VisaFee { category Json, amount?, currency?,
    processingText Json }` under a guide.
  - Common columns on every guide record: `status`, `sourceUrl`, `sourceKind`, `lastVerifiedAt`,
    `verifiedBy`, `reviewReason?`, `publishedAt?`, `publishedBy?`, and `published Json` — the last
    published snapshot that users see while a newer edit is unverified.
  - `GuideSourceHost { host unique, sourceKind, addedBy }`, `GuideSourceSnapshot { url unique,
    contentHash, etag?, lastModified?, status, fetchedAt, failCount }`.
  - `VisaApplication { id, userId, passportCountryCode, destinationCode, visaKind, tripId?,
    documentsReadyAt?, appointmentBookedAt?, appointmentDate? (date only), appliedAt?, decision
    default pending, decisionAt?, remindAppointment default true, createdAt, updatedAt }`;
    `VisaApplicationReminderLog`.
- **Core** `packages/core/src/visa-guide/`:
  - zod schemas per admin form with `localizedAllRequired` (az, en, ru, tr all non-empty).
  - `canPublish(record)` → errors for missing language, `DRAFT` marker, `seed-draft` verifier,
    source not allowed, unticked confirmation.
  - `isAllowedGuideSource(url, hosts)`; `validateSampleValue(value)` (emails only `example.com`,
    no passport-number-like values, reserved fictional phone pattern).
  - `mergeGuide(shared, country)` → page content (country extras after shared items; country fee
    overrides shared).
  - `GuideSourceFetcher` interface: `MockGuideSourceFetcher`, `HttpGuideSourceFetcher` (robots,
    UA, conditional GET), `GovUkContentApiFetcher`; `detectSourceChange(prev, next)`.
  - `trackerStep(app)`, `applicationInputSchema`, `dueApplicationReminders(app, today)`;
    `MAX_ACTIVE_VISA_APPLICATIONS = 10` (not in plan entitlements).
  - Assistant context gains published guide content with sources.
- **Worker**: `guide-source-check` (every `GUIDE_SOURCE_CHECK_DAYS`, default 7, locked so one run
  at a time) and `visa-application-reminders` (daily 09:00 Asia/Baku).
- **Web**: visa page sections from `published` snapshots only; if none, "Bələdçi hazırlanır".
  Sample blocks labelled "NÜMUNƏ — uydurma şəxs". Tracker card.
- **Admin**: `/admin/visa-guides` (shared Schengen + per country, US, GB; draft/published;
  queue order source_changed → unreachable → stale), editors with **4 language tabs** and a
  missing-language indicator per tab; `/admin/visa-forms`; `/admin/guide-sources` (allowlisted
  hosts, last check status per URL); Publish / Re-verify actions.
- **API**: `GET /api/v1/visa/[slug]/guide?kind=tourist` (published snapshots only);
  `GET/POST /api/v1/visa-applications`, `PATCH/DELETE /api/v1/visa-applications/[id]`.
- **Mobile**: sections as accordions, tracker card, reminder switches.
- **Env**: `GUIDE_SOURCE_CHECK_DAYS`, `.env.example` updated.
- **i18n** (`visaGuide.*`, `admin.visaGuide.*`): sections, disclaimer, sampleLabel, field labels,
  fees, processing, source, preparing, tracker steps/decisions, reminders, limitReached, admin
  review reasons, language-missing errors.

## Acceptance criteria

1. Existing checklists become `visaKind = tourist`; ticks survive the migration (integration).
2. Seed creates the `SCHENGEN` group with exactly the 29 listed codes, all as drafts (test).
3. `/az/visa/france` with published shared Schengen + France records shows shared steps, form guide
   and mistakes plus France's own visa centre link, extra documents and fees (screenshots
   375 / 1440 px); `/az/visa/united-states` and `/az/visa/united-kingdom` show their own guides.
4. Drafts are not rendered, not in the API, not sent to the AI helper (tests).
5. Publishing fails when any of az/en/ru/tr is empty for any text field; the admin tab shows which
   language is missing (unit + screenshot).
6. `isAllowedGuideSource` accepts gov.uk, travel.state.gov, EU Commission home-affairs and
   allowlisted ministry hosts; rejects VFS, TLScontact, BLS, CEAC and any non-allowlisted host
   (unit).
7. Watcher with a mock fetcher: unchanged hash → no flag; changed hash → every record with that URL
   gets `source_changed`, appears first in the admin queue and one admin notice is sent; 3 failures
   → `source_unreachable` (unit/integration).
8. Watcher makes one request per URL per run, sends `TravelApp-guide-check/1.0` and no personal
   data, skips URLs disallowed by robots.txt (test with fake HTTP).
9. GOV.UK URLs are checked through the Content API and a change in `public_updated_at` flags the
   record (adapter test with recorded response).
10. After a source change and an unverified admin edit, users still see the last published text;
    after re-verify they see the new text (integration).
11. Every sample block shows "NÜMUNƏ — uydurma şəxs"; `validateSampleValue` rejects a
    non-example.com email and a passport-number-like value (unit + screenshot).
12. No "copy", "fill" or "submit" action exists; official links use stored URLs only.
13. Fees section shows category, amount, currency and processing text with source link; no dates
    shown to users (screenshot).
14. Tracker stores only the listed fields (DB assertion); next step shown; 11th active application
    → limit error for free and Premium users alike (tests).
15. Appointment-tomorrow notice sent once at 09:00 Baku (fake clock); weekly reminder creates a
    `Reminder` and respects its limit.
16. Signed-out users see the guide; the tracker shows a sign-in prompt.
17. Export contains applications; account deletion removes them (integration).
18. AI helper with uncovered question returns the fixed "I don't know, check the official site"
    with the source link (mock assistant).
19. Mobile visa screen in az, en, ru, tr (screenshots).
20. Lint, typecheck, i18n parity pass.

## Risks

- **Accuracy / liability**: wrong guidance can cause refusals → drafts hidden, admin verification,
  no auto-publish, disclaimer and source links, 30-day and source-change review.
- **Content effort**: 31 destinations × 4 required languages × three form guides is a large
  editorial job; the shared Schengen set reduces it, but launch waits for all four languages.
- **Change detection noise**: page layout changes alter hashes → false alarms; mitigate by hashing
  extracted main text only; admins dismiss "no real change" with one click (re-verify).
- **Source access**: some ministry sites block bots or disallow paths in robots.txt → marked
  `blocked_by_robots`, falls back to the 30-day manual review.
- **Network**: worker needs outbound access to allowlisted hosts in production.
- **Legal**: field guidance close to "advice"; disclaimer to be lawyer-reviewed.

## Owner decisions

Decided (25 Dec 2026): content from official sites and sources, flagged for admin review when the
source changes, never auto-published; all 29 Schengen states + US + UK; az, en, ru, tr all required
to publish; tracker limit 10 for every plan; appointment date only.

Still open:

1. Who writes and verifies the first texts in four languages (admin team, owner, translator)? —
   **Recommend admins write az + en from the official pages, a translator does ru + tr, an admin
   verifies all four before publishing.**
2. Allow the official hosts in this development environment so an agent can draft texts? —
   **Recommend yes, exact hosts only (gov.uk, travel.state.gov, the EU Commission home-affairs
   host, named ministry hosts); still admin-verified.**
3. Launch per destination as soon as its four languages are verified, or all at once? —
   **Recommend per destination (US, GB and shared Schengen first).**

## Design

### Where it lives

- **Web**: existing `/[locale]/visa/[slug]` (Visa tab in `mobile-nav.tsx` and header). Guide
  sections are added to that page; form guide gets its own sub-route
  `/[locale]/visa/[slug]/form` so the long field list has a clean URL and back button. Links in:
  country page ("Viza bələdçisi"), Səfərlərim `TripVisaWarning`, Visa tab list (a "Bələdçi" chip
  on destinations with a published guide).
- **Mobile**: `app/visa/[slug].tsx` (sections as accordions) + new `app/visa/[slug]/form.tsx`.
- **Admin**: `/admin/visa-guides`, `/admin/visa-forms`, `/admin/guide-sources` in the admin nav.

### Guide page (phone first; desktop = content 2/3 + sticky "Bu səhifədə" index 1/3)

Main action: **work through the documents checklist**. Order:

1. Header: flag + h1 `visaGuide.title` ("Fransa — turist vizası"), `VisaBadge`, visa-kind chip
   (only "Turist" for now), disclaimer note (Info icon, `ink-50`, always visible) with the official
   source link.
2. **Tracker card** "Mənim müraciətim" (signed-in) near the top — progress through
   Sənədlər hazır → Görüş təyin edildi → Müraciət edildi → Qərar, as an ordered list with step
   icons (Check / current dot / empty circle) + text "Addım 2/4"; next-step button; appointment
   date via the existing date field (date only). Signed out: one-line sign-in card.
3. Sections (each h2, anchor id, collapsible on phone with first two open):
   **Sənədlər** — reuse `visa/checklist.tsx` (`Checklist`) with shared Schengen items first, then a
   sub-heading "{country} üçün əlavə" for extras. **Addımlar** — numbered `<ol>`, each step: title,
   text, optional official link (ExternalLink, opens new tab, `aria-label` says so).
   **Formu necə doldurmaq** — summary card (form name, number of fields, "Formu bələdçi ilə aç"
   → `/form`) + official form link. **Tez-tez edilən səhvlər** — list with AlertTriangle icon +
   "Səhv" / "Düzgün" text pairs (never red/green alone). **Rüsum və müddət** — table (phone:
   stacked rows) Kateqoriya / Rüsum / Müddət + "Mənbə" link; no dates. Official appointment link
   and existing slots/reminder sections stay below. AI helper (`assistant.tsx`) at the end.

### Form guide page (`/form`) — must work on a phone

Main action: **find a field and read what to write**.

- **Sticky section index**: phone = horizontal chip row stuck under the header ("1. Şəxsi məlumat",
  "2. Pasport", "3. Səfər"…; scrolls inside its row; current section `aria-current`, updates on
  scroll); desktop = sticky left column list. "Bütün sahələri aç / bağla" text button.
- **Field list**: each field is a disclosure row (`<details>`/button with `aria-expanded`, 44 px+):
  closed = field ref badge ("12") + official label (original language, `lang="en"`) + az meaning
  one line. Open = Mənası → Nə yazmalı → **sample block** → İpucu.
- **Sample block** ("NÜMUNƏ"): dashed border `ink-300`, `ink-50` bg, label chip
  `visaGuide.sampleLabel` "NÜMUNƏ — uydurma şəxs" with UserRound icon, value in mono font, no
  copy button (no copy/fill/submit per spec). Header of the page introduces the fictional person
  once ("Aysel Nümunəova — uydurma şəxs, real məlumat deyil").
- Search-in-page field ("Sahə axtar: məs. soyad") filters the list; empty → `visaGuide.noField`.
- Back to top button after scrolling 2 screens.

### Unverified destinations

No published guide → page shows the existing checklist + official links only, plus a neutral note
`visaGuide.preparing` ("Bu ölkə üçün ətraflı bələdçi hazırlanır"); no "Formu necə doldurmaq",
no empty sections, `/form` returns 404. No dates or staleness wording.

### States

| State | Guide / form | Tracker |
|---|---|---|
| Loading | Section skeletons; index visible. | Card skeleton. |
| Error | `visaGuide.error` + retry; checklist still renders if loaded. | Inline error + retry. |
| Empty section | Section hidden (not "no items"). | No application → `visaGuide.trackerEmpty` + "Müraciəti izləməyə başla". |
| Limit (10) | — | `visaGuide.limitReached` with link to "Müraciətlərim" to close old ones. |
| Signed out | Full guide visible. | Sign-in card, return URL. |
| Long text | ru/tr labels wrap; field refs never wrap; long official labels wrap under the badge. | Step names wrap. |
| Many fields (DS-160 ~100+) | Index + search + collapsed rows; no infinite scroll. | — |

### Admin editor

List: tabs Shared Schengen / countries / US / GB, columns status (Qaralama / Dərc edilib text
pill), review reason pill (`FreshnessPill` extended: "Mənbə dəyişib", "Mənbəyə çatmaq olmur",
"Köhnəlib"), queue sorted as spec. Editor reuses `admin/checklist-form.tsx` language tabs:
4 tabs az/en/ru/tr, each with a "boş sahə var" dot + text count; side panel "Mənbə dəyişib"
with source link and old/new excerpt; footer: "Qaralama kimi saxla", checkbox
"Rəsmi mənbə ilə yoxladım", "Dərc et" (disabled with listed reasons from `canPublish`).

### Accessibility

Accordions keyboard-operable; index chips 44 px; focus moves to the section heading on index
tap; tracker step state in text; sample label is real text (read by screen readers before the
value); contrast ≥ 4.5:1.

### Copy (az → en / ru / tr)

- `visaGuide.disclaimer`: "Bu, hüquqi məsləhət deyil. Rəsmi sayt və konsulluğun qərarı həmişə
  əsasdır." / "This is guidance, not legal advice. The official site and the consulate's decision
  always prevail." / "Это не юридическая консультация. Официальный сайт и решение консульства
  всегда главнее." / "Bu hukuki tavsiye değildir. Resmî site ve konsolosluk kararı her zaman
  esastır."
- `visaGuide.sampleLabel`: "NÜMUNƏ — uydurma şəxs" / "SAMPLE — fictional person" / "ОБРАЗЕЦ —
  вымышленное лицо" / "ÖRNEK — kurgusal kişi"
- `visaGuide.sections.*`: "Sənədlər, Addımlar, Formu necə doldurmaq, Tez-tez edilən səhvlər,
  Rüsum və müddət, Mənim müraciətim" (en "Documents, Steps, How to fill in the form, Common
  mistakes, Fees and processing time, My application"; ru "Документы, Шаги, Как заполнить анкету,
  Частые ошибки, Сбор и сроки, Моя заявка"; tr "Belgeler, Adımlar, Form nasıl doldurulur, Sık
  yapılan hatalar, Ücret ve süre, Başvurum")
- `visaGuide.preparing`: "Bu ölkə üçün ətraflı bələdçi hazırlanır. Hələlik sənəd siyahısı və
  rəsmi keçidlər." / "A detailed guide is being prepared. For now: document list and official
  links." / "Подробный гид готовится. Пока — список документов и официальные ссылки." /
  "Ayrıntılı rehber hazırlanıyor. Şimdilik belge listesi ve resmî bağlantılar."
- `visaGuide.limitReached`: "Ən çox 10 aktiv müraciət izləyə bilərsiniz." (en/ru/tr same meaning)
- `visaGuide.trackerNext`: "Növbəti addım: {step}"
