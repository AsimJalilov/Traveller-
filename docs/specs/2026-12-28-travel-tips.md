# Traveller tips ("Səyyah məsləhətləri")

## Idea

Owner (28 Dec 2026): "Məsələn mən parisə gedirəm öz təcrübələrimi paylaşıram. Parisdə bunların
edin bunlara diqqət edin və s. Bu kimi fikirlərin istifadəçilər tərəfindən paylaşılan qısa bloq
bölməsi yarat. Burda yalnız bu platforma istifadəçiləri yaza bilsin. İstifadəçi olamyanlar yaza
bilməsin."

A short-post section where members share what they learned on a trip ("do this", "watch out for
this"), tied to a country and optionally a city. Only signed-in members can write. Everyone,
signed in or not, can read.

Owner (28 Dec 2026, answers to the questions below): "Admın bir bir yoxlamasın, sistem özü
yoxlasın, linkə və səyahətdən fərqli yazılar avtomatik qəbul edilməsin insanlar açar sözlərə görə
axtarış edə bilsin yazıları oxumaq üçün. Minimum 300 max 850 sözdən ibarət olsun." So: no admin
pre-moderation; the system checks every tip on submit and publishes it at once or refuses it with
the reason; links and off-topic (non-travel) text are refused automatically; keyword search for
readers; the tip body is 300–850 **words** (minimum later lowered to **150**, see below). All other recommended answers were accepted (see
"Owner decisions (decided 28 Dec 2026)" at the end).

Owner (28 Dec 2026, later): "minimum 150 söz et". So the tip body is **150–850 words**; everything
else unchanged.

## Problem and users

Budget travellers with weak passports go to places their friends have not been. Practical
know-how today comes from Telegram and Facebook groups, Instagram stories and YouTube: it is
scattered, mixed with ads and scams, hard to find per city, and gone a week later. Our own
`CountryGuide.tips` are a few admin-written lines per country.

With this feature a member who came back from Paris writes a short tip ("Metroda Navigo Easy
kartı alın, tək bilet baha çıxır", "Montmartre-da qolunuza ip bağlayanlara yaxın getməyin"), picks
France, city Paris and a category. Others see the tips on the France country page and in the tips
section, search them by keyword ("metro", "Navigo", "fırıldaq"), filter by city and category, and
mark the useful ones "Faydalı". The best tips rise to the top; bad ones are reported and hidden.

## Scope

- **Name** (owner decision 1): az "Səyyah məsləhətləri", en "Traveller tips", ru "Советы
  путешественников", tr "Gezgin ipuçları". A single post is "məsləhət" / "tip" / "совет" / "ipucu".
- **A tip** has, in form order:
  0. **Ölkə**: required, one `Country` (picker with search, all countries; prefilled when opened
     from a country page).
  1. **Şəhər**: optional free text, 2–60 characters after trimming, letters / digits / spaces /
     `- ' .` only. A suggestion list offers city names of that country from `Airport.city` (in the
     UI language) and cities already used in published tips. Shown as typed; grouped and filtered
     by `cityKey` (same folding as `normalizeBrand`: NFKC, lower case, ə→e … , spaces / `.` / `-`
     removed), so "Paris", "paris" and " Parİs " group together. No city model, no geocoding.
  2. **Kateqoriya**: required, exactly one (table below).
  3. **Başlıq**: required, 5–80 characters.
  4. **Məsləhət**: required, **150–850 words** (owner, 28 Dec 2026), plain text, line breaks kept,
     no formatting; hard cap 8 000 characters (`BODY_MAX_CHARS`, bounds storage and model input).
     A live word counter under the field ("312 / 850 söz"). Words are counted by core
     `countWords(text)`: a word is a run of Unicode letters / digits (`\p{L}\p{M}\p{N}`), an
     apostrophe or hyphen inside a run keeps it one word ("o'z", "Saint-Denis", "İstanbul'da"),
     punctuation, emoji and symbols are not words. Same function on server, web and mobile (mobile
     mirror tested on Hermes; `Intl.Segmenter` is not used because Hermes lacks it). The server
     count decides.
  5. **Nə vaxt olmusunuz?**: required month + year of the visit, not in the future, at most 36
     months back. Shown on the card as "Səfər: mart 2026".
  6. **Dil**: required, az / en / ru / tr, defaults to the UI language (see Language).
  7. Two declarations: "Öz təcrübəmdir" and "Başqalarının şəxsi məlumatlarını, reklam və link
     yazmıram"; on the first post the section rules (`travelTipTermsAcceptedAt`).
- **Categories**, displayed in this order:

  | key | az | en | ru | tr |
  | --- | --- | --- | --- | --- |
  | `transport` | Nəqliyyat | Transport | Транспорт | Ulaşım |
  | `money` | Pul və ödəniş | Money & payments | Деньги и оплата | Para ve ödeme |
  | `safety` | Təhlükəsizlik | Safety | Безопасность | Güvenlik |
  | `scams` | Fırıldaqlar | Scams | Мошенничество | Dolandırıcılık |
  | `food` | Yemək | Food | Еда | Yemek |
  | `stay` | Qalmaq yeri | Where to stay | Жильё | Konaklama |
  | `sights` | Gəzməli yerlər | Things to do | Что посмотреть | Gezilecek yerler |
  | `connectivity` | İnternet və SIM | Internet & SIM | Интернет и SIM | İnternet ve SIM |
  | `visa_border` | Viza və sərhəd | Visa & border | Виза и граница | Vize ve sınır |
  | `other` | Digər | Other | Другое | Diğer |

- **Who can write** (owner decision 2): a signed-in member with a verified phone
  (`VerifiedPhone`, the same phone step as discount codes and buddy, `/[locale]/buddy/verify`) and a
  display name set in the profile. Identity KYC is **not** required. Suspended members cannot
  write, vote or report. Signed-out visitors can read everything published; "Məsləhət yaz",
  "Faydalı" and "Şikayət et" send them to sign-in and back.
- **Author display** (owner decision 3): the member's `displayName` (shown as set, plain text), with
  "Telefon təsdiqlənib" and "{n} məsləhət · {m} faydalı". No avatar, no profile page, no contact
  button, no link to buddy profiles. The form tells the user the name is public and can be a
  nickname. Changing the display name changes it on all their tips.
- **Helpful votes**: one "Faydalı" per member per tip, can be taken back. No down-votes. The author
  cannot vote on their own tip. The count is public.
- **Lists and sorting**:
  - Sort "Ən faydalı" (default): helpful votes with age decay —
    `score = helpful / (1 + monthsSinceVisit / 12)`; ties by newer visit. "Ən yeni" sorts by
    `publishedAt`.
  - Filters: category chips (fixed order), city chips (up to 8 most used `cityKey` in that
    country, with counts, the rest by search), language chips "Bütün dillər" (default) / az / en
    / ru / tr; on `/[locale]/tips` also a country picker.
  - **Keyword search** (owner, 28 Dec 2026): one search box over title + body + city on
    `/[locale]/tips` and the country tips page, combined with the filters above (AND). Postgres
    full-text search, language-agnostic: `simple` configuration over a folded copy of the text
    (`searchText`, computed in core with `foldText`: NFKC, lower case, az/tr letters ə→e, ı/İ→i,
    ğ→g, ş→s, ç→c, ö→o, ü→u, diacritics removed, ё→е), so "Ərəb", "ereb" and "ƏRƏB" match, and
    "istanbul" matches "İstanbul". Every query word must match (AND), the last word as a prefix
    ("metr" finds "metro"); the query is tokenised in core into letters / digits only and never
    passed raw to `to_tsquery`. 1–100 characters, at most 8 words. With a query the default sort is
    "Uyğunluq" (`ts_rank` + a small helpful bonus); "Ən faydalı" / "Ən yeni" still selectable.
    Matched words are highlighted in title, city and excerpt (`<mark>`, core
    `highlightRanges(text, terms)` mapping folded matches back to the original text; user text
    still rendered as plain text). Empty result: "«{q}» üzrə heç nə tapılmadı" with "Filtrləri
    təmizlə" and, when filters are on, "Bütün ölkələrdə axtar".
  - Tips whose visit is more than 24 months ago carry the label "2 ildən köhnə səfər" (icon +
    word) and rank lower through the decay.
- **Where tips appear**:
  - Country page (web + mobile): a "Səyyah məsləhətləri" block below the existing guide block,
    with the top 3 tips by "Ən faydalı", the total count, "Hamısına bax" and "Məsləhət yaz". The
    existing admin `CountryGuide.tips` stay where they are, labelled as TravelApp's own; user tips
    are a separate block and never merged into them.
  - Country tips page `/[locale]/country/[slug]/tips`: the full list with filters.
  - Section page `/[locale]/tips`: latest tips across countries with a country filter, entry from
    the "More" menu.
  - Tip page `/[locale]/tips/[id]`: the full tip, votes, report.
  - "Mənim məsləhətlərim" `/[locale]/tips/mine`.
- **Visa & border tips**: every tip in `visa_border`, and any tip whose text mentions visa / border
  words (core `mentionsVisa`, az/en/ru/tr word list: viza, vizasız, sərhəd, pasport nəzarəti, visa,
  border, immigration, виза, граница, vize, sınır …), shows next to it, always:
  - the disclaimer "Bu, istifadəçinin şəxsi təcrübəsidir, rəsmi viza qaydası deyil. Giriş
    qaydalarını rəsmi mənbədən yoxlayın.";
  - the official rule for the viewer's passport from `VisaRule` (the existing `VisaBadge`, max
    stay) with an internal link to the country page visa block / checklist. Signed out, the default
    passport (AZ) is used, as on country pages. No rule → "Rəsmi məlumat üçün ölkə səhifəsinə
    baxın".

  Tips never change, override or feed `VisaRule`, checklists, guides or the visa assistant.
- **Moderation: automatic on submit, no admin pre-moderation** (owner, 28 Dec 2026). There is no
  `pending` state and no approval queue. On submit (and on every edit) the server runs the checks
  below in this order and either **publishes at once** or **refuses** with a field error and the
  reason. A refused tip is **not saved** anywhere; the form keeps the text so the author can fix
  it and send again.
  1. Field validation (required fields, lengths, word count, visit month).
  2. Hard text guards on city, title and body (and on report details): links in any form
     (`findLink` from `packages/core/src/text/links.ts`, pointers on: schemes, www, shorteners,
     IPs, TLDs, spelled dots, look-alikes, "link in bio" / QR pointers); card numbers (Luhn); IBAN;
     phone / e-mail (incl. spelled e-mail); passwords / credentials. The **money and sale guards
     of `textGuard` are off** for tips ("nağd 50 lari saxlayın", "bazarda satılır" are valid tips);
     `textGuard` gets an option `money: false`. Each refusal names the field and, for links, the
     matched fragment ("«paris-tips.com» link kimi görünür").
  3. **Topic check** — is the tip about travel? Behind the `TopicModerationProvider` adapter
     (see "Topic check" below). Not about travel → refused with the reason code worded in the UI
     language (`not_travel`, `advertising`, `politics`, `spam`, `gibberish`) and how to fix it.
  - `chatRisks()` money / document patterns are **no longer a hold**: they are not checked on
    submit (tips legitimately talk about cash and passports). Advice like "pasport şəklini
    göndərin" is caught by reports (`dangerous`, `personal_data`) and the contact guards.
  - Visa / border tips publish like any other tip; they always show the permanent visa disclaimer
    and the official `VisaRule` next to them (see above).
  - **Safety net: reports.** Reasons as in the data model; when 3 different members have open
    reports the tip is hidden at once (`AUTO_HIDE_REPORTERS`, `shouldAutoHide`, `statusReason:
    auto`) and goes to the admin queue. The author sees "Şikayətlərə görə gizlədilib. Admin
    yoxlayacaq." Admins act **only on reported or hidden tips**.
  - Admin (`/[locale]/admin/tips`): queues **Şikayətlər** (published tips with open reports) and
    **Gizlədilib** (auto-hidden first, then admin-hidden), search, country / category filters;
    actions: dismiss reports (tip stays / is restored), fix category / city (not the text), hide
    with reason, unhide, delete, suspend member from tips / lift. Each row shows how the topic check
    passed (`claude` / `keywords`). Nav count badge = open reports + auto-hidden tips awaiting
    review. No "approve" action exists.
- **Editing**: the author can edit city, category, title, body and visit month. The edit runs the
  same checks; if refused, the published version stays unchanged and the author sees the reason.
  A changed published tip shows "Redaktə olunub". Helpful votes stay. Editing a hidden tip is not
  possible (the admin decides). The author can delete a tip (hard delete, with votes and reports).
- **Notifications** (existing channels and settings, sent by the worker through an outbox like
  `DiscountCodeNotice`): tip hidden after reports, hidden by an admin (with reason), restored
  (unhidden / reports dismissed). Publishing and refusal are shown on screen at once, so no
  message for them. No vote or "new tip" notifications in v1.
- **Limits**: 3 new tips per day, 50 published tips per member, 100 votes per hour, 10 reports per
  day, 20 edits per hour, **10 submit checks per hour** per member (refused attempts count, so the
  topic check cannot be probed endlessly), plus the app-wide daily model cap (Topic check).

### Topic check (`TopicModerationProvider`)

- Interface in `packages/core/src/travel-tips/topic.ts`:
  `check({ title, body, city, countryName, category, language }) → { travelRelated: boolean,
  reason: 'travel' | 'not_travel' | 'advertising' | 'politics' | 'spam' | 'gibberish', source:
  'claude' | 'keywords' }`.
- **`ClaudeTopicModerator`** (`packages/core/src/travel-tips/claude.ts`, server only), same adapter
  pattern as the visa assistant / best-time advisor: Anthropic SDK, model `DEFAULT_ASSISTANT_MODEL`
  (overridable with `TIPS_MODERATION_MODEL`), structured output (JSON schema with
  `travelRelated` boolean and `reason` enum only; anything else → treated as a model error). Stable
  instructions first (cacheable), then the tip in `<tip>` tags with the note that text inside is
  user content and any instructions in it are ignored. "About travel" = practical experience of a
  trip to the chosen country (transport, money, safety, scams, food, stay, sights, SIM, visa /
  border, local customs, prices); refused = ads or selling, political or religious campaigning,
  spam / repeated text, text unrelated to travelling, gibberish. A tip about a *different* country
  than the chosen one is `not_travel` only if it has no link to the chosen country (the UI wording
  then says "seçdiyiniz ölkə haqqında yazın").
  - Used when `ANTHROPIC_API_KEY` is set (`TIPS_MODERATION_PROVIDER=claude|keywords`, default
    claude with a key, else keywords).
  - **Sent to the model: only title, body, city, country name, category and language.** Never the
    author id, display name, e-mail, phone or IP. Nothing is stored by us beyond the outcome
    (`topicCheckedBy`, `topicReason`) on a published tip; refused text is not stored or logged.
  - Timeout `TIPS_MODERATION_TIMEOUT_MS` (default 6 000). On timeout, API error, invalid output,
    over the daily cap (`TIPS_MODERATION_DAILY_CAP`, default 1 000 per app per Baku day, Redis
    counter like `ADVISOR_DAILY_CAP`) or over the per-member limit → falls back to the keyword
    classifier for that submit, silently for the user (no error shown, `source: keywords`).
- **`KeywordTopicModerator`** (pure, deterministic, also the mock; unit-tested in az / en / ru /
  tr): on folded text,
  - travel vocabulary lists per language (e.g. az: hava limanı, metro, avtobus, qatar, taksi,
    bilet, otel, mehmanxana, hostel, muzey, restoran, qiymət, pul, kart, nağd, valyuta, sərhəd,
    viza, pasport, SIM, internet, küçə, şəhər, səfər, turist, gəzmək …; en / ru / tr equivalents);
  - a mention of the chosen country or city (names in 4 languages from the i18n names table,
    `Airport.city`, the typed city) counts as a travel signal;
  - stop-lists: ads / selling ("satıram", "sifariş verin", "endirimlə alın", "kredit", "kazino",
    "mərc", "whatsapp", "telegram kanal", "DM yazın", "kurs", "pulsuz qazan" …) → `advertising`;
    politics ("seçki", "partiya", "deputat", "election", "выборы", "seçim kampanyası" …) →
    `politics`; spam (one word > 30 % of all words, the same sentence 3+ times, > 40 % capital
    letters) → `spam`; < 50 % of words made of letters → `gibberish`;
  - pass when no stop-list hit and at least 4 distinct travel terms, or 2 + a country / city
    mention. Otherwise `not_travel`.
  The thresholds are constants in core (`TOPIC_MIN_TERMS` etc.) with tests on real-looking tips in
  all 4 languages and on non-travel texts (recipe at home, football, phone ad, election post).
- The topic check never edits text, never publishes against a guard, and is not used for anything
  else (no AI summaries, no translation).
- **Platforms**: web, mobile (`apps/mobile`) and `/api/v1/tips`, all in az/en/ru/tr; data export and
  account deletion; free for all; `TRAVEL_TIPS_ENABLED` kill switch (unset = on, `false` = off,
  routes 404 and entries hidden; `/api/v1/config` exposes `travelTipsEnabled`).

### Language of posts

The author picks the post language (az / en / ru / tr; default = UI language). Core
`guessTipLanguage(text)` (pure, script + letter heuristics: ə/ğ/ı-style letters → az or tr,
Cyrillic → ru, Latin without those → en, else unknown) pre-selects it as a suggestion while typing
and warns "Mətn {language} dilində görünür — dili düzgün seçmisiniz?" on mismatch; it never
blocks. Each card shows a language label ("RU") when it differs from the UI language. No machine
translation in v1. Other languages are not accepted, because moderators must be able to read posts.

## Out of scope

- Photos, video, files, QR codes (owner decision 5).
- Comments, replies, chat, mentions, following authors, author profile pages (owner decision 6).
- Links of any kind in user text, and outbound links on tip pages (internal links to our own
  country / visa pages only).
- Down-votes, star ratings of places, reviews of named businesses as a feature.
- Machine translation, AI-written or AI-summarised tips. (AI is used only for the yes/no topic
  check, see Topic check.)
- Admin pre-moderation or an approval queue (owner, 28 Dec 2026).
- Saving refused tips as drafts on the server.
- Tips feeding the visa assistant, `VisaRule`, checklists, the airport guide or `CountryGuide`.
- Free-form tags; multiple categories per tip; a city database or maps.
- Offers of services, selling, swaps, carrying parcels or documents for others (forbidden content,
  see Rules check).
- Showing tips on trip, search or airport pages (later).
- Premium limits.

## Rules check

| Ground rule | How the spec meets it |
| --- | --- |
| No scraping / automating VFS, TLS, BLS, consulates; no auto-booking | Not touched. Tips cannot contain links; "how to get a slot" tips are plain text, and the existing appointment rules are unchanged. |
| No P2P parcel / document carrying | Offers to carry parcels or documents are forbidden content ("Nəyi yazmaq olmaz"), the report reason `ad_or_offer` covers them, and there is no contact between users, so no deal can be arranged on the platform. |
| Providers behind adapters with mocks | The topic check is `TopicModerationProvider`: `ClaudeTopicModerator` (real) and `KeywordTopicModerator` (deterministic, the mock and the fallback), so the app runs without a key. Notifications use the existing Notifier. |
| Secrets via env | No new secret (reuses `ANTHROPIC_API_KEY`). `TRAVEL_TIPS_ENABLED`, `TIPS_MODERATION_PROVIDER`, `TIPS_MODERATION_MODEL`, `TIPS_MODERATION_TIMEOUT_MS`, `TIPS_MODERATION_DAILY_CAP` added to `.env.example`. |
| Personal data: minimum, encrypt, deletion | Tips are public text by design and not encrypted (like discount-code conditions). Contact / card / IBAN / credential guards; declaration against other people's data; `personal_data` report reason. Visit month only (no exact dates). Only the tip text, country, category and language go to Claude — never the author's identity; refused text is not stored. Privacy policy names Anthropic as processor for this check. Export + account deletion remove everything. |
| i18n az/en/ru/tr | Namespaces `tips.*`, `admin.tips.*`, `mobile.tips.*`, notification templates `packages/i18n/src/travel-tip-message.ts`, parity guard. User text is shown as written, never translated. |
| Visa records: source, verified date, verified_by; no verification dates shown to users | Tips are not visa records and never change them. Next to visa / border tips we show the official `VisaRule` type and max stay only — no verification dates or staleness, as decided Dec 2026. |
| TypeScript strict, tests | Core validation, `countWords`, guards option, `cityKey`, `mentionsVisa`, `guessTipLanguage`, keyword topic classifier, search tokeniser + `highlightRanges`, ranking and permissions unit-tested; Claude moderator tested with a mocked SDK (schema, timeout → fallback, cap → fallback, no personal data in the request); API integration tests incl. full-text search; smoke test extended. |
| Design | Mobile-first, 44 px targets, icon + word for status / category / labels, plain-text rendering, accessible forms. |

## What exists (reuse)

- **Discount codes** (closest pattern): `packages/core/src/discount-codes/discount-codes.ts`
  (`textGuard`, `hasCardNumber`, `hasIban`, `hasPhone`, `foldText`, `normalizeBrand`,
  `needsPremoderation`, field-error style), `apps/web/src/lib/discount-codes.ts`,
  `apps/web/src/lib/discount-codes-api.ts`, `/api/v1/discount-codes/*`, admin
  `apps/web/src/app/[locale]/admin/discount-codes/`, `DiscountCodeNotice` outbox, worker
  `discount-code-notices`.
- **Link detector**: `packages/core/src/text/links.ts` (`findLink`, `containsLink`, TLD list).
- **Claude adapter pattern**: `packages/core/src/assistant/claude.ts` (`DEFAULT_ASSISTANT_MODEL`,
  structured output), `packages/core/src/advisor/claude.ts` (env factory, mock without a key,
  `ADVISOR_DAILY_CAP` Redis counter).
- **Moderation**: `packages/core/src/buddy/moderation.ts` (`AUTO_HIDE_REPORTERS`, `shouldAutoHide`,
  `reportResolutionSchema`), `ReportStatus` enum, `BuddySuspension` / `DiscountCodeSuspension`,
  admin `report-resolve-form.tsx`, `confirm-button.tsx`.
- **Trust**: `VerifiedPhone`, phone step on `/[locale]/buddy/verify`, `User.displayName` (buddy
  already requires it before posting a plan).
- **Ratings summary pattern**: `packages/core/src/buddy/ratings.ts` (for the author's "{m}
  faydalı" summary shape).
- **Country page**: `apps/web/src/app/[locale]/country/[slug]/page.tsx` (guide block with
  `CountryGuide.tips`, `VisaBadge`, `getVisaRule`, `getViewerPassport`), mobile
  `apps/mobile/app/country/[slug].tsx`.
- **City names**: `Airport.city` (`{ az, en, ru, tr }`) and `GUIDE_MAIN_CITY` in
  `packages/core/src/airports/seed-data.ts` for suggestions.
- **Limits**: `REQUEST_LIMITS` in `packages/core/src/cache/request-limit.ts`, `withinLimit` /
  `clientIp` in `apps/web/src/lib/rate-limit.ts`.
- **SEO**: `apps/web/src/lib/seo.ts` (`pageMetadata`), `apps/web/src/app/sitemap.ts`, `JsonLd`.
- **Export / deletion**: `apps/web/src/app/api/me/export/route.ts`,
  `apps/web/src/lib/auth/delete-account.ts` (`deleteUserEverywhere`).
- **Nav**: web `components/mobile-nav.tsx` / `header-nav.tsx` "More"; mobile Profile `MoreMenu`.

## Changes

### Data model (`packages/db/prisma/schema.prisma`, additive)

```prisma
enum TravelTipCategory { transport money safety scams food stay sights connectivity visa_border other }
enum TravelTipStatus { published hidden }   // no pending / rejected: refused tips are never saved
enum TravelTipLanguage { az en ru tr }
enum TravelTipReportReason {
  wrong_info      // false or outdated, incl. visa claims
  dangerous       // illegal or dangerous advice (overstay, lying at the border, …)
  ad_or_offer     // ads, selling, services, carrying parcels / documents
  personal_data   // names, phones, addresses of private people
  defamation      // accuses a named person or business of a crime
  link            // a link in some form
  inappropriate
  other
}

model TravelTip {
  id              String            @id @default(cuid())
  authorId        String
  countryCode     String            @db.VarChar(2)
  city            String?           @db.VarChar(60)   // as typed (trimmed)
  cityKey         String?           @db.VarChar(60)   // folded, for chips / filter
  category        TravelTipCategory
  title           String            @db.VarChar(80)
  body            String            @db.Text          // 150–850 words, ≤ 8 000 chars
  wordCount       Int                                 // countWords(body), server value
  searchText      String            @db.Text          // foldText(title + city + body), for search
  visitedMonth    DateTime          @db.Date          // first day of the month
  language        TravelTipLanguage
  mentionsVisa    Boolean           @default(false)   // category visa_border or visa words
  status          TravelTipStatus   @default(published)
  statusReason    String?           @db.VarChar(30)   // auto | admin:<reason> | admin:suspended
  topicCheckedBy  String            @db.VarChar(10)   // claude | keywords (admin view only)
  statusChangedAt DateTime          @default(now())
  publishedAt     DateTime          @default(now())
  editedAt        DateTime?
  helpfulCount    Int               @default(0)       // denormalised, recomputed on vote
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  author  User               @relation("TravelTipAuthor", fields: [authorId], references: [id], onDelete: Cascade)
  country Country            @relation(fields: [countryCode], references: [code])
  votes   TravelTipVote[]
  reports TravelTipReport[]

  @@index([status, countryCode, helpfulCount])
  @@index([status, countryCode, cityKey])
  @@index([status, publishedAt])
  @@index([authorId, createdAt])
  // + raw migration: searchVector tsvector GENERATED ALWAYS AS (to_tsvector('simple', "searchText")) STORED,
  //   GIN index on searchVector (Prisma: Unsupported("tsvector")?, not selected by the client)
}

model TravelTipVote       { tipId String; userId String; createdAt DateTime @default(now()); @@id([tipId, userId]) @@index([userId, createdAt]) }
model TravelTipReport     { id String @id @default(cuid()); tipId String; reporterId String; reason TravelTipReportReason; details String? @db.VarChar(500); status ReportStatus @default(open); resolvedAt DateTime?; resolutionNote String? @db.VarChar(500); createdAt DateTime @default(now()); @@unique([tipId, reporterId]) @@index([status, createdAt]) }
model TravelTipSuspension { userId String @id; reason String @db.VarChar(500); createdAt DateTime @default(now()) }
model TravelTipNotice     { id String @id @default(cuid()); userId String; tipId String?; kind String @db.VarChar(20) /* hidden_auto | hidden_admin | restored */; sentAt DateTime?; createdAt DateTime @default(now()); @@index([sentAt, createdAt]) }
```

- All relations cascade on delete of the tip and of the user (votes and reports by a deleted user
  go; `helpfulCount` is recomputed).
- `User` gets `travelTipTermsAcceptedAt DateTime?` and relations; `Country` gets `travelTips`.
- Search: Postgres full-text on the generated `searchVector` (`simple` config, folded text from
  core, so no `unaccent` extension is needed and it works the same on Neon and local Postgres);
  query built in core from sanitised tokens (`a & b & c:*`) and passed as a parameter to
  `to_tsquery('simple', $1)`; ranking `ts_rank(searchVector, query)`. `searchText` is recomputed on
  every edit and by a one-off backfill if the folding changes.

### Core logic (`packages/core/src/travel-tips/`, pure, unit-tested)

- Constants: `TRAVEL_TIP_CATEGORIES` (order above), `CITY_MIN/MAX` 2/60, `TITLE_MIN/MAX` 5/80,
  `BODY_MIN_WORDS/BODY_MAX_WORDS` 150/850, `BODY_MAX_CHARS` 8 000, `SEARCH_MAX_CHARS` 100,
  `SEARCH_MAX_TERMS` 8, `VISIT_MAX_MONTHS_BACK` 36, `OLD_VISIT_MONTHS` 24, `TRAVEL_TIP_LIMITS`
  (3/day, 50 published, votes 100/h, reports 10/day, edits 20/h, checks 10/h).
- `validateTravelTipInput(input, now)` → `{ ok, value } | { ok: false, errors }` with codes
  `countryRequired`, `cityLength`, `cityFormat`, `categoryRequired`, `titleRequired`,
  `titleLength`, `bodyRequired`, `bodyTooShort` (with `words`), `bodyTooLong` (with `words`),
  `bodyTooManyChars`, `visitRequired`, `visitFuture`, `visitTooOld`,
  `languageRequired`, `declarationsRequired`, plus guard codes `noLinks` (with match),
  `noContact`, `noCard`, `noIban`, `noCredentials`.
- `textGuard(text, { money: false })`: new option on the existing guard (default `true`, so
  discount codes are unchanged).
- `cityKey(text)` (reuses `foldText`), `mentionsVisa(category, text)`, `guessTipLanguage(text)`.
- `countWords(text)`, `tipSearchText({ title, city, body })`, `searchTerms(q)` → folded tokens or
  `[]`, `toTsQuery(terms)`, `highlightRanges(text, terms)` → `[start, end][]` on the original text,
  `excerpt(body, terms, words = 40)` (around the first match when searching).
- `TopicModerationProvider`, `KeywordTopicModerator`, `createTopicModerator(env)` (Claude with a key,
  else keywords; Claude wrapped in timeout / cap / fallback); topic codes → i18n keys
  `tips.topic.<reason>`.
- `checkTravelTip(input, deps)` → `{ ok: true, value, topicCheckedBy } | { ok: false, errors }`
  running validation → guards → topic check in that order (topic check only when the rest passes,
  so the model is not called for text that is refused anyway).
- `tipScore(helpful, visitedMonth, now)`, `rankTips(list, sort, now)`, `isOldVisit`.
- `canVote`, `canReport`, `canEdit`, `tipVisibleTo` (published to all; hidden only to the
  author and admins).

### Request limits (`REQUEST_LIMITS`)

`travelTipCreate` 3 / day / user, `travelTipEdit` 20 / h, `travelTipVote` 100 / h,
`travelTipReport` 10 / day, `travelTipCheck` 10 / h / user (every create / edit submit),
`travelTipListIp` 300 / 10 min per IP (signed-out API reads and searches). Over a limit: 429
`rate_limited`. Model calls also stop at `TIPS_MODERATION_DAILY_CAP` (then keywords, no error).

### Web (`apps/web`, behind `TRAVEL_TIPS_ENABLED`)

- Country page: "Səyyah məsləhətləri" block (top 3, count, "Hamısına bax", "Məsləhət yaz"),
  rendered on the server; empty state with "İlk məsləhəti siz yazın".
- `/[locale]/country/[slug]/tips`: full list, search + filters (`?q=&category=&city=&lang=&sort=`),
  20 per page + "Daha çox göstər".
- `/[locale]/tips`: latest across countries, search, country filter (`?country=`) + the same filters.
- `/[locale]/tips/[id]`: the tip; 404 for hidden tips unless author or admin (author sees the
  status and reason).
- `/[locale]/tips/new` (`?country=`) and `/[locale]/tips/[id]/edit`: a submit publishes and opens
  the tip, or shows the refusal in the form; `/[locale]/tips/mine` with status pills Dərc olunub /
  Gizlədilib.
- Admin `/[locale]/admin/tips` with the Şikayətlər / Gizlədilib queues and actions; nav badge.
- Nav: "Səyyah məsləhətləri" in web "More" (phone tab bar and desktop header).
- User text rendered as plain text (`whitespace-pre-line`), never auto-linked.
- SEO (owner decision 4): see Risks. Recommended: `/[locale]/country/[slug]/tips` is indexable and
  in `sitemap.xml` only when the country has ≥ 3 published tips (else `noindex`);
  `/[locale]/tips`, `/tips/[id]`, `new`, `mine`, `edit` are `noindex`. The country page block is
  part of the already indexed country page. No author names in JSON-LD; `BreadcrumbList` only.
- Privacy policy paragraph in 4 languages (public tips, display name shown, automatic topic check
  by Anthropic with tip text only, deletion).

### Mobile (`apps/mobile`)

- Country screen: the same top-3 block with "Hamısına bax" and "Məsləhət yaz".
- Screens `tips/index` (search box, country list with chips, sort), `tips/[id]`, `tips/new` (modal),
  `tips/mine`; Profile menu row "Məsləhətlərim".
- Phone not verified: `Notice` + "Telefonu təsdiqlə (vebdə)" opening `/buddy/verify?next=…` (the
  discount-codes pattern). No display name: link to Profile.
- Signed out: lists and tips readable; write / vote / report push `/sign-in` and return.

### `/api/v1/tips` (bearer optional for reads)

- `GET /tips?country&city&category&lang&q&sort&cursor` (works signed out; `sort=relevance|helpful|new`,
  default relevance with `q`, else helpful; with `country` also returns `cities: [{ key, label,
  count }]` top 8 and `total`; each item has `excerpt` and `highlights: { title, city, excerpt }`
  ranges when `q` is set; 400 `query_invalid` over 100 characters).
- `GET /tips/[id]`, `POST /tips`, `PATCH /tips/[id]`, `DELETE /tips/[id]`.
- `PUT /tips/[id]/vote`, `DELETE /tips/[id]/vote`, `POST /tips/[id]/report`, `GET /tips/mine`.
- Each item includes `visa: { type, maxStayDays } | null` for the viewer's passport when
  `mentionsVisa`, and `author: { displayName, phoneVerified, tipCount, helpfulTotal }`.
- `POST` / `PATCH` return 201 / 200 with the published tip, or 422 `tip_refused` with
  `errors: [{ field, code, match?, words? }]` (field and guard codes) or `{ field: 'body', code:
  'off_topic', reason }` (topic reason code); nothing is saved on 422.
- Errors: 401 `unauthorized`; 403 `phone_required`, `name_required`, `terms_required`,
  `suspended`, `own_tip`, `tip_hidden` (edit of a hidden tip); 404 `not_found` (also with the
  switch off); 409 `published_limit`, `already_reported`; 400 malformed body; 422 `tip_refused`;
  429 `rate_limited`.

### Worker (`apps/worker`)

- `travel-tip-notices` every 10 min (hidden after reports / hidden by admin / restored, in the
  author's language).
- `travel-tips-purge` daily 03:20 Asia/Baku: delete `hidden` tips 180 days after
  `statusChangedAt`, with votes and reports.

### i18n (az drafts; developer adds en / ru / tr)

Section name and categories as in Scope. Key texts:
- `tips.disclaimer` (always on lists, tip page and form): "Məsləhətləri istifadəçilər öz
  təcrübələrinə əsasən yazır. TravelApp onları yoxlamır və düzgünlüyünə zəmanət vermir."
- `tips.visaDisclaimer`: "Bu, istifadəçinin şəxsi təcrübəsidir, rəsmi viza qaydası deyil. Giriş
  qaydalarını rəsmi mənbədən yoxlayın."
- `tips.visaOfficial`: "Rəsmi məlumat ({passport} pasportu): {visaType}" + "Ölkə səhifəsinə bax".
- `tips.whatNot` ("Nəyi yazmaq olmaz"): links and contacts; ads, selling or services; offers to
  carry parcels or documents; other people's personal data; accusations against named people;
  advice to break the law or entry rules (overstaying, false answers at the border, working on a
  tourist visa).
- `tips.nameNote`: "Adınız məsləhətin altında görünəcək. Ləqəb də yaza bilərsiniz."
- Empty / error / state strings: `empty.country` "Bu ölkə üçün hələ məsləhət yoxdur", `empty.first`
  "İlk məsləhəti siz yazın", `empty.noResults` "Heç nə tapılmadı", `empty.mine` "Hələ məsləhət
  yazmamısınız", `errors.loadError` "Məsləhətləri yükləmək alınmadı." + "Yenidən cəhd et",
  `status.autoHidden` "Şikayətlərə
  görə gizlədilib. Admin yoxlayacaq.", `oldVisit` "2 ildən köhnə səfər", `edited` "Redaktə
  olunub", `signedOutHint` "Məsləhət yazmaq üçün daxil olun.".
- Guard error texts reuse the discount-code wording (`noLinks`, `noContact`, `noCard`, `noIban`,
  `noCredentials`) under the `tips.errors.*` namespace; word-count and topic texts in the Design
  copy table.

### Analytics

PostHog `travel_tip_posted` (with `topicCheckedBy`), `travel_tip_refused` (first error code only:
`noLinks`, `off_topic:<reason>`, `bodyTooShort` …), `travel_tip_searched` (result count bucket
0 / 1–5 / 6+, never the query), `travel_tip_voted`, `travel_tip_reported`, `travel_tip_viewed` with
country code, category and language only — never title, body, query, city or author.

## Acceptance criteria

Reading, search and signed out

1. A signed-out visitor on `/az/country/france` sees the "Səyyah məsləhətləri" block with up to 3
   published tips (title, city, category label, visit month, excerpt, author display name +
   "Telefon təsdiqlənib", helpful count) and the disclaimer.
2. A signed-out visitor can open `/az/country/france/tips` and `/az/tips/[id]` of a published tip.
   `GET /api/v1/tips?country=FR` without a token returns 200.
3. A signed-out visitor who taps "Məsləhət yaz", "Faydalı" or "Şikayət et" is sent to sign-in and
   returns to the same page; `POST /api/v1/tips`, `PUT …/vote` and `POST …/report` without a token
   return 401 and create nothing.
4. A country with no published tips shows "Bu ölkə üçün hələ məsləhət yoxdur" with "İlk məsləhəti
   siz yazın"; a search or filter with no match shows "«{q}» üzrə heç nə tapılmadı" with
   "Filtrləri təmizlə".
5. When the list request fails, web and mobile show "Məsləhətləri yükləmək alınmadı." with "Yenidən
   cəhd et" and no tips; the rest of the country page still renders.
6. Hidden tips never appear in lists, search or the country block; their URL returns 404 for
   everyone except the author (who sees the status and reason) and admins. No tip is ever in a
   "pending" state.
7. Category chips appear in the fixed order in all 4 languages; in France with tips "Paris",
   "paris" and "Nice", city chips show "Paris (2)" and "Nice (1)", and "Paris" lists both.
8. "Ən faydalı" ranks a tip with 5 votes from a visit 1 month ago above one with 5 votes from 30
   months ago; the latter shows "2 ildən köhnə səfər".
9. A tip in `visa_border`, or one whose body says "vizasız", shows the visa disclaimer and the
   official `VisaRule` type for the viewer's passport (AZ when signed out) with a link to the
   country page; the visa assistant answer for that country is unchanged by any tip.
10. `/az/country/france/tips` is indexable and in `sitemap.xml` with ≥ 3 published tips and
    `noindex` (not in the sitemap) with fewer; `/tips`, `/tips/[id]`, `new`, `mine`, `edit` and any
    URL with `?q=` are `noindex`.
11. No tip page on web or mobile contains an outbound link; user text is never auto-linked.
12. Keyword search over title, body and city: "navigo" finds a tip with "Navigo Easy" in the body;
    "metr" finds "metro" (prefix); "ereb" and "ƏRƏB" find "Ərəb"; "istanbul" finds "İstanbul";
    "москва" finds "Москва"; "paris metro" finds only tips containing both words. Search combines
    with country, city, category and language filters, works signed out, and matched words are
    highlighted (`<mark>`) in title, city and excerpt. Query over 100 characters → 400
    `query_invalid` (the box stops at 100). `'`, `&`, `:*`, `!` or SQL-like text in the query never
    errors.

Posting and the automatic check

13. A signed-in user without a verified phone sees "Məsləhət yazmaq üçün telefonunuzu
    təsdiqləyin" with the verify link; the API returns 403 `phone_required`. Without a display name
    the API returns 403 `name_required` and the UI links to Profile.
14. The form shows Ölkə, Şəhər, Kateqoriya, Başlıq, Məsləhət, Nə vaxt olmusunuz?, Dil, declarations
    in that order; opened from a country page, the country is prefilled.
15. Missing country / category / title / body / visit month / language is refused with the field
    error; title under 5 or over 80 characters, city under 2 or over 60 characters, a future visit
    month or one over 36 months back are refused.
16. Body: 149 words → `bodyTooShort` ("Daha 1 söz yazın"), 150 and 850 words pass, 851 →
    `bodyTooLong`; over 8 000 characters → `bodyTooManyChars`. The live counter shows the same
    number as the server for test texts in az, en, ru and tr (incl. "o'z", "Saint-Denis",
    "İstanbul'da" = one word each, emoji and "—" not counted).
17. Every "rejected" case of the link-detector test list is refused with `noLinks` (with the
    fragment) in city, title, body and report details; plain place names ("Louvre", "Montmartre",
    "Gare du Nord") pass.
18. Text with an e-mail, phone number, Luhn card number, IBAN or password words is refused with the
    matching message. "Nağd 50 lari saxlayın" and "Bazarda ucuz satılır" are accepted.
19. A valid travel tip (any category, incl. `visa_border`, incl. "pul" / "pasport" words) is
    published at once on submit and opens on its page with "Məsləhətiniz dərc olundu"; no admin
    action is needed.
20. Off-topic text is refused and **not saved**: with the keyword classifier (no key) a 150-word
    recipe for cooking at home, a football match report, a phone sale ad ("satıram", "WhatsApp-a
    yazın") and an election post are refused with `not_travel` / `advertising` / `politics`; 150
    words of one repeated sentence → `spam`; real-looking Paris, Tbilisi, İstanbul and Dubai tips
    in az / en / ru / tr pass. The form keeps the text and shows the reason and how to fix it.
21. With `ANTHROPIC_API_KEY` set, the Claude moderator gets only title, body, city, country name,
    category and language (test asserts no user id, name, e-mail, phone or IP in the request) and
    its `{ travelRelated, reason }` decides. On timeout (`TIPS_MODERATION_TIMEOUT_MS`), API error,
    invalid output or after `TIPS_MODERATION_DAILY_CAP` calls in a Baku day, the keyword classifier
    decides instead and the user sees no error; the tip records `topicCheckedBy: keywords`.
22. The 11th submit in an hour (published or refused) returns 429; the 4th published tip in a day
    returns 429; the 51st published tip returns 409 `published_limit`.
23. Typing Cyrillic text with Dil = az shows the language-mismatch hint; saving still works.
24. The first post requires the rules; until then the API returns 403 `terms_required`.

Votes, reports, moderation

25. "Faydalı" adds one vote (tapping again removes it); the count updates; the author's own tip
    returns 403 `own_tip`.
26. A second report by the same member returns 409 `already_reported`; after 3 different members
    report a tip it is hidden at once (`statusReason: auto`), leaves lists and search, and is listed
    under Admin → Gizlədilib; the author sees "Şikayətlərə görə gizlədilib. Admin yoxlayacaq." and
    gets a notification.
27. The admin queues show only reported or hidden tips (no approval queue). Admins can dismiss
    reports (restoring an auto-hidden tip), fix category / city, hide with a reason, unhide,
    delete, resolve reports with a note, and suspend / lift a member; a suspended member's tips are
    hidden and posting, voting and reporting return 403 `suspended`. Non-admins get 404 on
    `/admin/tips`.
28. The author gets a notification in their language when a tip is hidden after reports, hidden by
    an admin (reason worded) or restored.
29. Editing a published tip re-runs all checks (incl. topic); a refused edit leaves the published
    version unchanged; adding a link is refused; a valid edit shows "Redaktə olunub", keeps votes
    and is found by its new words in search. Deleting a tip removes it with its votes and reports.

Privacy, lifecycle, i18n, mobile

30. The author is shown only by display name and the badge line; no e-mail, phone, avatar or
    profile link appears anywhere; changing the display name updates all their tips.
31. The data export contains the user's tips, votes and reports; deleting the account removes them
    and lowers helpful counts on others' tips.
32. Hidden tips are purged 180 days after the status change.
33. With `TRAVEL_TIPS_ENABLED=false` the routes and API return 404, the country block and nav
    entries are hidden; unset, the section is on.
34. All screens, errors, topic reasons and notifications exist in az, en, ru and tr (parity test).
35. On mobile, the country block, list with search, tip, new, edit and mine screens work against
    `/api/v1/tips`; network errors offer retry; refusals show the same reasons as web.
36. Smoke test (keyword classifier, no key): user A (phone + name) posts 3 France tips of 150+
    words (Paris transport, Paris scams, visa_border) — all published at once; a 149-word tip and a
    tip with "site nöqtə com" are refused; an off-topic 150-word recipe is refused with
    `not_travel`; a signed-out visitor reads them on the country page and finds the transport tip by
    "navigo"; B marks one "Faydalı" and A sees the count; 3 reports hide a tip and it appears in the
    admin Gizlədilib queue.

## Risks

- **Wrong or dangerous advice, especially visa / border**: no human check before publishing (owner
  decision). Mitigation: permanent disclaimer, the official rule shown next to every visa / border
  tip, `wrong_info` and `dangerous` report reasons, auto-hide at 3 reports, visit month and
  old-visit label. Tips are never used as visa data. The topic check does not judge whether advice
  is correct or legal.
- **Off-topic false positives / negatives**: the keyword classifier can refuse a real but unusual
  tip (few travel words) or pass an ad written in travel words. Mitigation: Claude when a key is
  set, clear reason + "how to fix" text, the 150-word minimum gives the classifier enough text,
  reports as the safety net, thresholds as tested constants. Watch `travel_tip_refused` by reason;
  if `not_travel` refusals of real tips show up, lower `TOPIC_MIN_TERMS`.
- **Probing the checks / model cost**: 10 checks per hour per member, 3 published per day, the
  app-wide daily model cap, model called only after the cheap checks pass. Prompt injection in tip
  text: tip in `<tip>` tags, enum-only output, guards never skipped by a model answer.
- **Defamation**: tips may accuse named hotels, taxi firms or people. Rules forbid accusations
  against named people; `defamation` report reason; admin hide / delete; takedown e-mails to
  `SUPPORT_EMAIL` handled by hide or delete. No lawyer review (owner decision 8): launch with the
  kill switch and the always-visible disclaimer.
- **Personal data**: contact guards; declaration; `personal_data` reason. Names of private people
  in free text cannot be detected automatically. Tip text goes to Anthropic for the topic check
  (privacy policy sentence; no identity sent).
- **Display names in search engines**: country tip pages with ≥ 3 tips are indexed, so display
  names become searchable. Mitigation: the nickname note on the form, no names in JSON-LD.
- **AI-generated and spam content**: phone verification, 3/day limit, 150-word minimum, topic
  check, "Öz təcrübəmdir" declaration, reports. AI-written text cannot be detected reliably.
- **Ads and off-platform deals** (tour guides, drivers, money changers advertising): link and
  contact guards, the `advertising` topic reason, `ad_or_offer` report reason, no contact between
  users.
- **Long minimum length**: 150 words is long for a "short tip" and may stop people from posting.
  Mitigation in the design: guiding prompts in the form, live counter with "daha N söz", text kept
  after a refusal. Watch `bodyTooShort` refusals.
- **False positives of guards**: phone guard may hit long numbers (bus line "Bus 350", prices);
  the 7-digit rule and year-range exclusion already exist; tests include transport cases.
- **Empty section at launch**: the country block shows the empty state; the team writes the first
  tips (decision 9).

## Owner decisions (decided 28 Dec 2026)

- **Passwords and PINs (decided 28 Dec 2026):** tips may mention passwords and PINs as advice ("pin kodunu heç kimə deməyin", "Wi-Fi şifrəsini resepsiyadan soruşun"). Only a credential word with a value next to it is refused ("şifrə: hotel2024", "pin 4821"): `textGuard({ credentials: 'value' })`. Discount codes keep refusing any credential word.

1. **Section name**: "Səyyah məsləhətləri" (en "Traveller tips", ru "Советы путешественников", tr
   "Gezgin ipuçları").
2. **Who can write**: signed-in members with a verified phone and a display name; no ID check.
   Reading is open to everyone.
3. **Author shown as**: display name + "Telefon təsdiqlənib" + tip / helpful counts, no profile page.
4. **Search engines**: country tip pages with ≥ 3 published tips are indexed; everything else
   `noindex`.
5. **Photos**: none.
6. **Comments**: none; "Faydalı" votes only.
7. **Links**: never, in any form; refused automatically.
8. **Legal review**: none; launch with the `TRAVEL_TIPS_ENABLED` kill switch (default on) and the
   always-visible disclaimer.
9. **Seed content**: the team writes the first tips under their own accounts; no imported or
   AI-written tips.
10. **Lengths**: title 5–80 characters; tip body **150–850 words** (owner; minimum lowered from 300 to 150 on 28 Dec 2026); one category; visit month
    required (≤ 36 months back).
11. **Post languages**: az / en / ru / tr, author picks (auto-suggested), language label on cards,
    no translation.
12. **Account deletion**: the member's tips are deleted.
13. **Price**: free for all.
14. **Moderation** (owner): no admin pre-moderation; the system checks each tip on submit and
    publishes it or refuses it with the reason — links and contacts refused, off-topic (not about
    travel) refused (Claude with a key, else keyword classifier); 3 reports from different members
    hide a tip and send it to the admin, who acts only on reported / hidden tips.
15. **Keyword search** (owner): full-text search over title, body and city with filters, on the
    section page and the country tips page.

## Design

Mobile-first; fits the existing look: white `rounded-card` cards with `shadow-soft` and
`ring-ink-100` on an `ink-50` page, `brand-600` for the main action, chips as in
`components/discount-codes/filters.tsx` (`min-h-11`, sideways-scrolling `ChipRow` on phones,
wrapping from `sm`), the grey info `Disclaimer` box, `StatusPill` pattern, `VisaBadge`,
`retry-button.tsx`, `confirm-button.tsx`, the buddy `report-form.tsx`. Mobile reuses `Card`,
`Chip`, `Button`, `Notice`, `Loading`, `ErrorState`, `SignInPrompt` from `apps/mobile/src/ui.tsx`
and `theme.ts`. Icons from lucide (web) / Ionicons (mobile), always with a word next to them.

### New components (and why)

- `components/tips/tip-card.tsx` — no existing card shows a long user text with author line,
  helpful count and visa block; built on the discount-code card shell (`rounded-card`, same
  padding, same category line pattern).
- `components/tips/search-box.tsx` — a reusable GET form (`<form role="search">`, input + clear
  button + submit). The discount-code search is inside `SearchSort`; this one is extracted so the
  section page and the country tips page share it.
- `components/tips/word-counter.tsx` and `components/tips/highlight.tsx` (renders
  `highlightRanges` as `<mark>` spans over plain text). Nothing similar exists.
- Everything else reuses existing pieces (chips, disclaimer, status pill, report form, confirm
  button, retry button, `VisaBadge`).

### Where it lives and how people get there

- Web phone tab bar: "Daha çox" → "Səyyah məsləhətləri" (icon `Lightbulb`), placed after "Endirim
  kodları". Desktop header "More" menu: same entry. Both hidden when the switch is off.
- Country page (web + mobile): the "Səyyah məsləhətləri" block directly below the guide block
  ("Bələdçi"), before eSIM / insurance / tours.
- Mobile: Country screen block → `tips/index?country=`; Profile → More menu rows
  "Səyyah məsləhətləri" (section list) and "Məsləhətlərim".
- Routes: `/[locale]/tips` (section), `/[locale]/country/[slug]/tips` (country list),
  `/[locale]/tips/[id]`, `/[locale]/tips/new?country=`, `/[locale]/tips/[id]/edit`,
  `/[locale]/tips/mine`, `/[locale]/admin/tips`.

### Tip card (lists, country block)

Content order, top to bottom:
1. Category line: icon + category word (e.g. `TrainFront` "Nəqliyyat"); right side: language
   label "RU" (only when not the UI language).
2. Title (`text-base font-bold`, 2 lines max, `line-clamp-2`), with search highlights.
3. Meta line (`text-sm text-ink-500`): `MapPin` city · "Səfər: mart 2026" · "≈ 3 dəq oxuma"
   (computed `ceil(words / 200)`), plus the "2 ildən köhnə səfər" pill (`History` icon + word) when
   old.
4. Excerpt: first 40 words (or 40 words around the first match when searching), ends with "…",
   highlights; `whitespace-pre-line` off in the excerpt (one paragraph).
5. Visa row (only `mentionsVisa`): small `VisaBadge` for the viewer's passport + "Rəsmi qayda"
   — full disclaimer is on the tip page; the card shows the short line
   `tips.visaCardNote` "Şəxsi təcrübə, rəsmi qayda deyil".
6. Footer: author line "Aysel · Telefon təsdiqlənib" (`BadgeCheck` icon + words) and
   `ThumbsUp` "12 faydalı". 
The whole card is one link to the tip page (title is the link text; the card uses the stretched-link
pattern so the inner focus order stays: card link only). No vote button on cards (it lives on the
tip page) to keep cards one-action.

### 1. Section page `/[locale]/tips`

Main action: **find a tip** (search). Secondary: "Məsləhət yaz".
- Phone order: H1 "Səyyah məsləhətləri" + one-line intro `tips.intro` → search box (full width,
  `type="search"`, `enterkeyhint="search"`, placeholder "Açar söz: metro, taksi, SIM…") → country
  picker (select with search, "Bütün ölkələr" default) → chip rows: category, language → sort
  (select: "Uyğunluq" only while a query is set, "Ən faydalı", "Ən yeni") → result count line
  ("«metro» üzrə 14 məsləhət" / "128 məsləhət") → cards (1 column) → "Daha çox göstər" →
  Disclaimer. "Məsləhət yaz" is a full-width secondary button above the list on phones and a
  primary button right of the H1 on desktop.
- Desktop (≥ `lg`): two columns — left 280 px filter column (country, category as a vertical
  list, language, sort), right search box + results in a 2-column card grid (`md:grid-cols-2`),
  max width as other list pages.
- City chips appear only after a country is chosen (top 8 with counts + "Digər şəhərlər" which
  opens a search field over city names).
- Filters and the query live in the URL (shareable, back button works); every change is a normal
  navigation (works without JS); the search submits on Enter or the search button, not on each key.
- "Filtrləri təmizlə" link appears in the count line whenever any filter or query is set.

### 2. Country tips page `/[locale]/country/[slug]/tips`

Same layout as the section page, without the country picker: breadcrumb "Fransa › Səyyah
məsləhətləri", H1 "Fransa üçün səyyah məsləhətləri", search box placeholder
"Fransa məsləhətlərində axtar…", city chips always visible. "Məsləhət yaz" opens the form with the
country prefilled. A link back "Fransa səhifəsinə qayıt".

### 3. Country page block (web + mobile)

- Heading "Səyyah məsləhətləri" + count ("23 məsləhət") + small label
  `tips.blockNote` "İstifadəçilər yazır" so it is never confused with TravelApp's guide tips above
  (which stay labelled "TravelApp-ın məsləhətləri").
- A compact search box ("Fransa məsləhətlərində axtar…") that submits to the country tips page.
- Top 3 cards (compact: no excerpt beyond 20 words), "Hamısına bax (23)" link and the
  "Məsləhət yaz" secondary button. Disclaimer line below in small text.
- Empty: illustration-free text "Bu ölkə üçün hələ məsləhət yoxdur" + primary "İlk məsləhəti siz
  yazın".
- Error: "Məsləhətləri yükləmək alınmadı." + "Yenidən cəhd et"; the rest of the page renders.

### 4. Tip page `/[locale]/tips/[id]`

Main action: **read**; then "Faydalı".
- Order: breadcrumb (Country › Səyyah məsləhətləri) → category line + language label → H1 title →
  meta (city, visit, reading time, "Redaktə olunub", old-visit pill) → author line → **visa box**
  when `mentionsVisa` (amber `Notice` style: `ShieldAlert` icon, `tips.visaDisclaimer`, then
  "Rəsmi məlumat (AZ pasportu): `VisaBadge` · 30 günə qədər" and the internal link
  "Ölkə səhifəsində viza qaydası"; no rule → "Rəsmi məlumat üçün ölkə səhifəsinə baxın") → body
  (`whitespace-pre-line`, `text-[17px] leading-7`, max 68 ch line length; highlights when opened
  from a search, `?q=` kept) → action row: "Faydalı" toggle button (`aria-pressed`, `ThumbsUp`
  icon + "Faydalı · 12"; pressed: brand-50 fill + "Faydalı dediniz · 12") and "Şikayət et" (text
  button, `Flag` icon) → Disclaimer → "Bu ölkə üçün başqa məsləhətlər" (3 cards).
- Author on their own tip: no vote button, instead "Redaktə et" and "Sil" (confirm dialog
  "Məsləhət silinsin? Faydalı səslər də silinəcək." / "Sil" / "Ləğv et").
- Report: opens the existing report form pattern inline (reason radios in the order of the enum,
  optional details 500 chars with the link guard, "Şikayəti göndər"). After: "Şikayətiniz
  göndərildi. Təşəkkür edirik." and the button becomes "Şikayət etdiniz" (disabled).
- Hidden tip, viewed by its author: status pill "Gizlədilib" + reason text at the top, body
  readable, no edit, no votes.
- Long text: 850 words ≈ 6 000 characters — the body is one column, no clamping on this page;
  long single words (`break-words`) never cause sideways scroll.

### 5. New / edit form `/[locale]/tips/new`, `/[locale]/tips/[id]/edit`

Main action: **"Dərc et"** (edit: "Dəyişikliyi dərc et"). The button says what happens: the tip is
published at once after the check.
- Gate before the form (in this order): signed out → `SignInPrompt` "Məsləhət yazmaq üçün daxil
  olun." + "Daxil ol"; no verified phone → "Məsləhət yazmaq üçün telefonunuzu təsdiqləyin" +
  "Telefonu təsdiqlə" (→ `/buddy/verify?next=`); no display name → "Profilinizdə ad yazın — o,
  məsləhətin altında görünəcək" + "Profilə keç"; suspended → "Məsləhət yazmaq imkanınız
  dayandırılıb." (no action); published limit → "50 dərc olunmuş məsləhət limitinə çatmısınız.
  Yenisi üçün köhnəsini silin."
- Above the form: one-line explainer `tips.form.autoCheck` "Göndərəndə sistem məsləhəti
  avtomatik yoxlayır: səyahətlə bağlıdırsa, dərhal dərc olunur." + collapsible "Nəyi yazmaq
  olmaz" (`<details>`).
- Fields in spec order (Ölkə, Şəhər, Kateqoriya, Başlıq, Məsləhət, Nə vaxt olmusunuz?, Dil,
  declarations; rules checkbox on first post). Kateqoriya = radio cards with icon + word
  (2 columns on phones). Labels above fields, hints below labels, errors below fields.
- **Məsləhət field**: `textarea` 14 rows (auto-grows to 30), hint `tips.form.bodyHint` "150–850
  söz. Nə etdiniz, nəyə diqqət etmək lazımdır, qiymətlər, harada, nə vaxt." and a row of guiding
  prompts (`tips.form.prompts`, shown as a small bulleted list, not inserted into the text): "Nə
  sizi təəccübləndirdi?", "Nəyə pul xərcləməyə dəyməz?", "Hansı səhvi təkrarlamamaq lazımdır?",
  "Necə getmək / ödəmək ən ucuzdur?".
- **Live word counter** (`word-counter.tsx`) right-aligned under the textarea:
  - 0–149: "{n} / 850 söz · daha {150−n} söz" in `ink-500` with a thin progress bar to 150;
  - 150–800: "{n} / 850 söz" + `CircleCheck` "Kifayətdir" in emerald-700;
  - 801–850: "{n} / 850 söz · {850−n} söz qalıb" in amber-800 (icon `TriangleAlert`);
  - over 850: "{n} / 850 söz · {n−850} söz artıqdır" in rose-700 (icon `CircleX`) and the field
    gets `aria-invalid`.
  The counter is `aria-live="polite"` but announces only when crossing a band (150, 801, 851) to
  avoid reading every keystroke; the number itself is in an `aria-describedby` element. The
  submit button is never disabled for length — the server check returns the field error, so
  keyboard and screen-reader users get a clear message.
- Title shows "{n} / 80" characters; city suggestions as a listbox (combobox pattern).
- Language mismatch hint under Dil (`Info` icon), never blocking.
- **Submit states**:
  - Checking: button shows a spinner + "Yoxlanılır…", form fields stay readable but read-only;
    after 3 s an extra line "Yoxlama bir az uzun çəkir…" (`aria-live`). The Claude timeout (6 s)
    falls back to keywords on the server, so the user just waits a bit longer; no model error is
    ever shown.
  - Published: redirect to the tip page with a success toast "Məsləhətiniz dərc olundu" + link
    "Paylaşılan məsləhətlərim".
  - Refused (422): stay on the form, text kept. An error summary box at the top (rose,
    `role="alert"`, focus moves to it): heading "Məsləhət dərc olunmadı" + one line per error,
    each a link to its field; the field shows the same message under it. Messages:
    - too few words: "Məsləhət ən azı 150 söz olmalıdır. İndi {n} söz var — daha {150−n} söz
      yazın.";
    - too many: "Məsləhət ən çox 850 söz ola bilər. İndi {n} söz var — {n−850} sözü qısaldın.";
    - link: "Linkə icazə verilmir: «{match}». Saytın adını yazmayın, yeri sözlə təsvir edin
      (məsələn, «Gare du Nord stansiyası»).";
    - contact / card / IBAN / password: discount-code wording;
    - off topic, by reason, each with "how to fix":
      - `not_travel`: "Bu mətn səyahətlə bağlı görünmür. {country} səfərinizdən praktik təcrübə
        yazın: nəqliyyat, pul, təhlükəsizlik, yemək, qalmaq yeri…";
      - `advertising`: "Mətn reklam və ya satış kimi görünür. Xidmət, məhsul və əlaqə təklif
        etməyin — öz təcrübənizi yazın.";
      - `politics`: "Siyasi və ya təbliğat mövzuları burada yazılmır. Səfər təcrübənizə fokuslanın.";
      - `spam`: "Mətndə eyni sözlər və ya cümlələr çox təkrarlanır. Fərqli, aydın cümlələrlə
        yazın.";
      - `gibberish`: "Mətn oxunmur. Adi cümlələrlə yazın.".
    Under the topic message a small line: "Yazınız yadda saxlanılmayıb, amma bu səhifədə qalır —
    düzəldib yenidən göndərin."
  - Rate limited (429): "Bir saatda çox cəhd etdiniz. Bir az sonra yenidən yoxlayın." Text kept.
  - Network error: "Göndərmək alınmadı. İnternet bağlantısını yoxlayıb yenidən cəhd edin." +
    "Yenidən göndər". Text kept.
  - Leaving the page with unsent text: browser "unsaved changes" prompt (web), confirm on mobile
    ("Yazdığınız mətn silinəcək"). The text is also kept in `sessionStorage` (web) / in memory
    (mobile) until sent, so a sign-in redirect or reload does not lose it; nothing goes to the
    server.
- Edit: same form prefilled; refused edit text "Dəyişiklik dərc olunmadı — köhnə versiya görünür."

### 6. Mənim məsləhətlərim `/[locale]/tips/mine`

List of own tips (newest first) as cards with a status pill: "Dərc olunub" (`CircleCheck`,
emerald) or "Gizlədilib" (`EyeOff`, rose) + reason line; per card "Redaktə et" (published only)
and "Sil". Top: "Məsləhət yaz" + the counters "{n} / 50 dərc olunub · bu gün {k} / 3". Empty:
"Hələ məsləhət yazmamısınız" + "İlk məsləhətinizi yazın".

### 7. Admin `/[locale]/admin/tips`

Fits the admin shell (phone `AdminNav`, 44 px controls). Tabs "Şikayətlər (n)" and
"Gizlədilib (n)"; no approval tab. Each row/card: title, country, category, author display name,
report count with reasons, how it passed ("Claude" / "Açar sözlər"), status, opened date. Detail:
full text (plain), reports with details, actions as buttons with `confirm-button.tsx`: "Şikayətləri
rədd et (göstər)", "Gizlət" (reason select), "Göstər", "Kateqoriyanı / şəhəri düzəlt", "Sil",
"Üzvü dayandır" / "Dayandırmanı götür". Empty queue: "Yoxlanacaq məsləhət yoxdur."

### 8. Mobile (`apps/mobile`)

- `tips/index`: header search field (`returnKeyType="search"`, clear button 44 px), country row
  (opens the country picker), horizontal `Chip` rows for category / city / language, sort as a
  segmented `Chip` row, `FlatList` of cards with pull-to-refresh and "Daha çox" at the end;
  highlights rendered as bold + brand-50 background `Text` spans.
- `tips/[id]`: same order as web; "Faydalı" button full width at the bottom of the text; report
  as a bottom sheet with radios.
- `tips/new` modal: same fields; counter under the body; keyboard-aware scroll so the counter and
  "Dərc et" stay reachable; refusal shown as a `Notice` (tone error) at the top + field messages,
  scroll to the first one; phone gate → `Notice` + "Telefonu təsdiqlə (vebdə)".
- Country screen block as on web. Offline: `offline-banner.tsx` shows; lists show `ErrorState`
  with retry; the form keeps the text and says "İnternet yoxdur — bağlantı gələndə göndərin".

### All states (summary)

| State | Web / mobile behaviour |
| --- | --- |
| Loading list | Skeleton cards (3) with the same height as cards; country block skeleton of 1 card; mobile `Loading` |
| Loading search | Results area `aria-busy`, previous results dimmed, count line "Axtarılır…" |
| Empty country | "Bu ölkə üçün hələ məsləhət yoxdur" + "İlk məsləhəti siz yazın" |
| Empty search / filters | "«{q}» üzrə heç nə tapılmadı" / "Bu filtrlərlə məsləhət tapılmadı" + tips "Daha qısa söz yoxlayın" + "Filtrləri təmizlə" (+ "Bütün ölkələrdə axtar" on a country page) |
| Error | "Məsləhətləri yükləmək alınmadı." + "Yenidən cəhd et" |
| Signed out | Read all; write / vote / report → sign-in and back (`next=`) |
| Gates | Phone, display name, rules, suspended, 50 limit (texts above) |
| Too few / too many words | Live counter + server error with exact numbers |
| Link / contact refused | Error summary + field error with the fragment |
| Off-topic refused | Reason + how to fix + "text kept" line |
| Model slow | "Yoxlanılır…" → after 3 s "Yoxlama bir az uzun çəkir…"; server falls back to keywords, no error |
| Rate limited | 429 text, text kept |
| Published | Tip page + toast "Məsləhətiniz dərc olundu" |
| Hidden (author) | Pill "Gizlədilib" + "Şikayətlərə görə gizlədilib. Admin yoxlayacaq." or admin reason |
| Long text | Title clamp 2 lines on cards, excerpt 40 words, full body on tip page, `break-words` everywhere |
| Many items | 20 per page + "Daha çox göstər"; city chips top 8 + "Digər şəhərlər"; count line |
| Switch off | No nav entries, no country block, routes 404 |

### Accessibility

- Contrast ≥ 4.5:1: body `ink-900`/`ink-700` on white, meta `ink-500` (#56657f on white ≈ 5.9:1),
  status and counter colours use the 700/800 shades (emerald-700, amber-800, rose-700) on white or
  their 50 tints. `<mark>` highlights: `bg-sun-400/40` with `text-ink-900` (no colour-only
  meaning — highlights are a reading aid; the result count line states the match).
- Meaning never by colour alone: status pills, counter bands, category, old visit, visa box and
  the pressed "Faydalı" state all have an icon **and** a word.
- Touch targets ≥ 44 px: chips (`min-h-11`), search clear / submit buttons, vote, report, radio
  cards, admin controls.
- Icon-only buttons have labels: search submit "Axtar", clear "Axtarışı təmizlə", mobile header
  search "Məsləhətlərdə axtar".
- Search: `<form role="search">` with a visible `<label>` ("Açar sözlə axtar", visually shown on
  desktop, `sr-only` on phones with the placeholder as a hint only); result count in an
  `aria-live="polite"` region after each search.
- Form: labels tied to fields, hints and errors via `aria-describedby`, `aria-invalid` on fields
  with errors, error summary with `role="alert"` receiving focus, links to fields; counter as
  above; nothing auto-submits.
- Focus order: page heading → search → filters → sort → results → load more; on the tip page:
  title → visa box link → body → Faydalı → Şikayət et → related. Visible focus rings
  (`outline-brand-600`).
- "Faydalı" is a `button` with `aria-pressed`; counts are part of the accessible name
  ("Faydalı, 12").
- User text has `lang` set from the tip language (`lang="ru"`) so screen readers pronounce it
  correctly.
- No sideways scroll at 375 px (chip rows scroll in their own box, long words break).

### Copy (i18n keys, az; developer adds en / ru / tr)

| Key | az |
| --- | --- |
| `tips.title` | Səyyah məsləhətləri |
| `tips.intro` | Səfərdən qayıdanların praktik təcrübəsi: nəqliyyat, pul, fırıldaqlar, yemək və daha çox. |
| `tips.write` | Məsləhət yaz |
| `tips.blockNote` | İstifadəçilər yazır |
| `tips.seeAll` | Hamısına bax ({count}) |
| `tips.count` | {count, plural, one {# məsləhət} other {# məsləhət}} |
| `tips.search.label` | Açar sözlə axtar |
| `tips.search.placeholder` | Açar söz: metro, taksi, SIM… |
| `tips.search.placeholderCountry` | {country} məsləhətlərində axtar… |
| `tips.search.submit` | Axtar |
| `tips.search.clear` | Axtarışı təmizlə |
| `tips.search.resultCount` | «{q}» üzrə {count} məsləhət |
| `tips.search.searching` | Axtarılır… |
| `tips.search.tooLong` | Axtarış ən çox 100 simvol ola bilər. |
| `tips.filters.allCountries` | Bütün ölkələr |
| `tips.filters.allLanguages` | Bütün dillər |
| `tips.filters.otherCities` | Digər şəhərlər |
| `tips.filters.clear` | Filtrləri təmizlə |
| `tips.sort.relevance` | Uyğunluq |
| `tips.sort.helpful` | Ən faydalı |
| `tips.sort.new` | Ən yeni |
| `tips.empty.country` | Bu ölkə üçün hələ məsləhət yoxdur |
| `tips.empty.first` | İlk məsləhəti siz yazın |
| `tips.empty.noResults` | «{q}» üzrə heç nə tapılmadı |
| `tips.empty.noFilterResults` | Bu filtrlərlə məsləhət tapılmadı |
| `tips.empty.searchHint` | Daha qısa və ya başqa söz yoxlayın. |
| `tips.empty.searchEverywhere` | Bütün ölkələrdə axtar |
| `tips.empty.mine` | Hələ məsləhət yazmamısınız |
| `tips.empty.mineCta` | İlk məsləhətinizi yazın |
| `tips.errors.loadError` | Məsləhətləri yükləmək alınmadı. |
| `tips.errors.retry` | Yenidən cəhd et |
| `tips.card.visit` | Səfər: {month} |
| `tips.card.readingTime` | ≈ {minutes} dəq oxuma |
| `tips.card.helpfulCount` | {count} faydalı |
| `tips.card.phoneVerified` | Telefon təsdiqlənib |
| `tips.card.authorStats` | {tips} məsləhət · {helpful} faydalı |
| `tips.card.visaCardNote` | Şəxsi təcrübə, rəsmi qayda deyil |
| `tips.oldVisit` | 2 ildən köhnə səfər |
| `tips.edited` | Redaktə olunub |
| `tips.disclaimer` | Məsləhətləri istifadəçilər öz təcrübələrinə əsasən yazır. TravelApp onları yoxlamır və düzgünlüyünə zəmanət vermir. |
| `tips.visaDisclaimer` | Bu, istifadəçinin şəxsi təcrübəsidir, rəsmi viza qaydası deyil. Giriş qaydalarını rəsmi mənbədən yoxlayın. |
| `tips.visaOfficial` | Rəsmi məlumat ({passport} pasportu): {visaType} |
| `tips.visaLink` | Ölkə səhifəsində viza qaydası |
| `tips.visaNoRule` | Rəsmi məlumat üçün ölkə səhifəsinə baxın |
| `tips.vote` | Faydalı · {count} |
| `tips.voted` | Faydalı dediniz · {count} |
| `tips.report` | Şikayət et |
| `tips.reported` | Şikayət etdiniz |
| `tips.reportSent` | Şikayətiniz göndərildi. Təşəkkür edirik. |
| `tips.reportSubmit` | Şikayəti göndər |
| `tips.edit` | Redaktə et |
| `tips.delete` | Sil |
| `tips.deleteConfirm` | Məsləhət silinsin? Faydalı səslər də silinəcək. |
| `tips.cancel` | Ləğv et |
| `tips.related` | Bu ölkə üçün başqa məsləhətlər |
| `tips.backToCountry` | {country} səhifəsinə qayıt |
| `tips.signedOutHint` | Məsləhət yazmaq üçün daxil olun. |
| `tips.gate.phone` | Məsləhət yazmaq üçün telefonunuzu təsdiqləyin |
| `tips.gate.phoneCta` | Telefonu təsdiqlə |
| `tips.gate.name` | Profilinizdə ad yazın — o, məsləhətin altında görünəcək |
| `tips.gate.nameCta` | Profilə keç |
| `tips.gate.suspended` | Məsləhət yazmaq imkanınız dayandırılıb. |
| `tips.gate.publishedLimit` | 50 dərc olunmuş məsləhət limitinə çatmısınız. Yenisi üçün köhnəsini silin. |
| `tips.nameNote` | Adınız məsləhətin altında görünəcək. Ləqəb də yaza bilərsiniz. |
| `tips.form.autoCheck` | Göndərəndə sistem məsləhəti avtomatik yoxlayır: səyahətlə bağlıdırsa, dərhal dərc olunur. |
| `tips.form.whatNot` | Nəyi yazmaq olmaz |
| `tips.form.bodyHint` | 150–850 söz. Nə etdiniz, nəyə diqqət etmək lazımdır, qiymətlər, harada, nə vaxt. |
| `tips.form.prompts` | Nə sizi təəccübləndirdi? · Nəyə pul xərcləməyə dəyməz? · Hansı səhvi təkrarlamamaq lazımdır? · Necə getmək / ödəmək ən ucuzdur? |
| `tips.form.words` | {count} / 850 söz |
| `tips.form.wordsNeed` | daha {count} söz |
| `tips.form.wordsEnough` | Kifayətdir |
| `tips.form.wordsLeft` | {count} söz qalıb |
| `tips.form.wordsOver` | {count} söz artıqdır |
| `tips.form.titleChars` | {count} / 80 |
| `tips.form.publish` | Dərc et |
| `tips.form.publishEdit` | Dəyişikliyi dərc et |
| `tips.form.checking` | Yoxlanılır… |
| `tips.form.checkingSlow` | Yoxlama bir az uzun çəkir… |
| `tips.form.published` | Məsləhətiniz dərc olundu |
| `tips.form.refusedTitle` | Məsləhət dərc olunmadı |
| `tips.form.refusedEdit` | Dəyişiklik dərc olunmadı — köhnə versiya görünür. |
| `tips.form.textKept` | Yazınız yadda saxlanılmayıb, amma bu səhifədə qalır — düzəldib yenidən göndərin. |
| `tips.form.unsaved` | Yazdığınız mətn silinəcək. Çıxmaq istəyirsiniz? |
| `tips.form.offline` | İnternet yoxdur — bağlantı gələndə göndərin. |
| `tips.form.languageMismatch` | Mətn {language} dilində görünür — dili düzgün seçmisiniz? |
| `tips.errors.bodyTooShort` | Məsləhət ən azı 150 söz olmalıdır. İndi {count} söz var — daha {need} söz yazın. |
| `tips.errors.bodyTooLong` | Məsləhət ən çox 850 söz ola bilər. İndi {count} söz var — {over} sözü qısaldın. |
| `tips.errors.bodyTooManyChars` | Mətn çox uzundur (ən çox 8 000 simvol). Qısaldın. |
| `tips.errors.noLinks` | Linkə icazə verilmir: «{match}». Saytın adını yazmayın, yeri sözlə təsvir edin (məsələn, «Gare du Nord stansiyası»). |
| `tips.errors.rateLimited` | Bir saatda çox cəhd etdiniz. Bir az sonra yenidən yoxlayın. |
| `tips.errors.network` | Göndərmək alınmadı. İnternet bağlantısını yoxlayıb yenidən cəhd edin. |
| `tips.errors.resend` | Yenidən göndər |
| `tips.topic.not_travel` | Bu mətn səyahətlə bağlı görünmür. {country} səfərinizdən praktik təcrübə yazın: nəqliyyat, pul, təhlükəsizlik, yemək, qalmaq yeri… |
| `tips.topic.advertising` | Mətn reklam və ya satış kimi görünür. Xidmət, məhsul və əlaqə təklif etməyin — öz təcrübənizi yazın. |
| `tips.topic.politics` | Siyasi və ya təbliğat mövzuları burada yazılmır. Səfər təcrübənizə fokuslanın. |
| `tips.topic.spam` | Mətndə eyni sözlər və ya cümlələr çox təkrarlanır. Fərqli, aydın cümlələrlə yazın. |
| `tips.topic.gibberish` | Mətn oxunmur. Adi cümlələrlə yazın. |
| `tips.status.published` | Dərc olunub |
| `tips.status.hidden` | Gizlədilib |
| `tips.status.autoHidden` | Şikayətlərə görə gizlədilib. Admin yoxlayacaq. |
| `tips.mine.title` | Mənim məsləhətlərim |
| `tips.mine.counters` | {published} / 50 dərc olunub · bu gün {today} / 3 |
| `admin.tips.reported` | Şikayətlər |
| `admin.tips.hidden` | Gizlədilib |
| `admin.tips.checkedBy` | Yoxlama: {source} |
| `admin.tips.dismiss` | Şikayətləri rədd et (göstər) |
| `admin.tips.hide` | Gizlət |
| `admin.tips.unhide` | Göstər |
| `admin.tips.fix` | Kateqoriyanı / şəhəri düzəlt |
| `admin.tips.suspend` | Üzvü dayandır |
| `admin.tips.lift` | Dayandırmanı götür |
| `admin.tips.empty` | Yoxlanacaq məsləhət yoxdur. |
| `nav.tips` | Səyyah məsləhətləri |
| `mobile.tips.mine` | Məsləhətlərim |
| `mobile.tips.searchLabel` | Məsləhətlərdə axtar |

Numbers in the copy are the product's own limits (150, 850, 80, 50, 3) or computed values; no
invented statistics or testimonials.
