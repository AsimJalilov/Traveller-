# UI simplify: less cognitive load, Apple-style UI (web + app)

Status: plan (ux-designer, review/plan mode). No product code changed in this step.
Owner request: "Cognitive load-u yığışdır, UI inkişaf etdir, apple dizayn stayl skilslər əlavə et."

Sources used: Apple Design skill (`apple-design:apple-design`, main HIG reference; the plugin ships
only its curated `liquid-glass.md`, so HIG citations below are page › heading names in our own
words, not checked against Apple's page text), `expo:expo-native-ui`, `ui-design-review:ui-review`,
`nextjs-website-design:nextjs-review`, `frontend-design:frontend-design`.

Evidence:

- Web, 1440 px: existing captures `/tmp/claude-0/s/000358107493/scratchpad/figma/check-web-*.png`.
- App, 390 px (react-native-web preview): `/tmp/claude-0/s/000358107493/scratchpad/figma/check-app-*.png`.
- Web, 375 px, fresh this session (production build, `scripts/test-server.sh build` on :3320,
  signed in as `demo@travelapp.test`): `/tmp/claude-0/s/000358107493/scratchpad/simplify/m375-*.png`,
  element counts in `/tmp/claude-0/s/000358107493/scratchpad/simplify/counts-375.json`
  (interactive = visible `a[href]`, `button`, `summary` inside `main`; fold = 812 px).
- In this run trips, trip detail and buddy answered "This page couldn't load" and the
  discount-codes list showed its retry state: the test server generated a fresh
  `FIELD_ENCRYPTION_KEY`, so the demo rows encrypted earlier cannot be decrypted
  ("Unsupported state or unable to authenticate data"). Not a UI bug; for those screens the 1440
  captures are the evidence. Holiday detail and airport GYD answered 404 (seed/flag state).
- No sideways scroll found at 375 on any page (`scrollWidth` = 375 everywhere).

---

## Decisions (owner, 30 Dec 2026)

- **Viza stays a top-level section** ("ideya bunun üzərində qurulur") and stays prominent on the
  home page. Navigation on web and app: **Kəşf et · Viza · Axtarış · Səfərlər · Qiymətlər**
  (5 items). Profile is not a tab: web opens it from the header avatar menu (Profil, Premium,
  Admin for staff, Çıxış); the app opens it from a profile button in the large-title header of
  Kəşf et (iOS App Store pattern). No "Viza müraciətləri" segment in Səfərlər; `/visa` stays the
  Viza section.
- Everything else as this plan proposes.
- The discount-code warning text stays fully visible (not collapsed); S10 applies to the other
  disclaimers only.
- Build order: Phase A first (tokens, UI primitives, navigation, footer links, Bələdçilər hub);
  Phase B waits for the owner's OK.

---

## 1. Principles adopted, as tokens for this codebase

The screen's single job comes first (HIG `design-principles` › Simplicity, Purpose). Everything
else on the screen must earn its place; what is still useful moves one tap away (progressive
disclosure, HIG `layout` › Best practices), never deleted.

### 1.1 Rules every screen follows

1. **One primary action per screen** (filled tint button). At most one secondary (tinted/gray
   fill). Everything else is a plain text link, a row in a list, or lives in a "…" menu
   (HIG `buttons` › Style; `menus`). Today country pages have 13 brand-filled controls, search
   results 13, tips 18 above the fold.
2. **Progressive disclosure**: forms show the 2–3 fields that answer the question; the rest sits
   behind "Seçimlər" (`<details>` on web, a sheet with a medium detent in the app; HIG `sheets`).
   Long reference content (document lists, insurance table, airport transfers) is collapsed by
   default but stays in the DOM (SEO, find-in-page: use `<details>`/`hidden="until-found"`).
3. **Say it once.** No info twice on one screen (stats = group counts on home; alert status shown
   twice per card; holiday-reminder description printed twice in app Profile; "Azərbaycan
   pasportu üçün" three times on home).
4. **Grouped inset lists over card grids** for navigation and settings (HIG `lists-and-tables`):
   rows of 44 pt min, chevron, optional value on the right ("8,81 ₼-dan ›").
5. **Large titles, no double titles.** App: the navigation bar large title *is* the H1
   (`headerLargeTitle`); drop the in-page H1 that repeats or competes with it ("Axtarış" bar title
   + "Büdcənizə sığan səyahətlər" H1). Web: one H1 per page in the Large Title style.
6. **Restrained colour: one tint.** Brand blue only for the primary action, links, selection and
   the current tab. Visa colours are the only semantic palette and are always paired with text.
   No gradients or flag photos behind data (alert cards), no emoji as icons (app alerts 🔔 📅).
7. **Materials only on the functional layer** (bars, tab bar, sheets), never on content
   (`liquid-glass.md`, HIG `materials` › Liquid Glass). The web header/tab bar already blur; keep it
   and add `@media (prefers-reduced-transparency: reduce)` → solid white.
8. **Native controls:** segmented control for 2–4 exclusive views (Təqvim | Siyahı already does
   this), toggles for on/off, steppers for counts, menus for overflow, sheets for focused tasks.
9. **Touch & a11y floor:** 44×44 pt targets (HIG `accessibility` › Mobility), text ≥ 4.5:1, body
   17 px, minimum 11 px, visible focus, nothing by colour alone, reduced motion respected.
10. **Copy:** verbs that say what happens, sentence case (az/en/ru/tr), no jargon ("Mock Hostel",
    "Məlumat azdır", "ETA" without explanation), disclaimers one line + "Ətraflı".

### 1.2 Web tokens (`apps/web/src/app/globals.css`, Tailwind v4 `@theme`)

Keep the existing `ink-*`, `brand-*`, `visa-*` names (729 raw palette classes such as
`emerald-600`, `amber-500`, `violet-*` exist in `apps/web/src` today; Phase A maps the common ones,
later phases remove the rest file by file).

Font (HIG `typography` › Using system fonts: on the web use the system stack):

```css
--font-sans: -apple-system, BlinkMacSystemFont, 'SF Pro Text', var(--font-inter), system-ui,
  'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
--font-display: -apple-system, BlinkMacSystemFont, 'SF Pro Display', var(--font-inter), system-ui,
  sans-serif;
```

Inter is named today but never loaded (no `next/font` in the app), so non-Apple devices get
Segoe/Roboto. Load Inter through `next/font/google` (`subsets: ['latin', 'latin-ext',
'cyrillic']`, `display: 'swap'`, variable `--font-inter`) in `[locale]/layout.tsx`: covers ə, ğ,
ı, ş and Russian.

Type scale (Apple text for sizes, `tokens.md`; web uses 1 pt = 1 px):

| Token | Size / leading | Weight | Use |
| --- | --- | --- | --- |
| `--text-large-title` | 34 / 41 | 700 | page H1 (phone); 40/48 at `lg:` |
| `--text-title-1` | 28 / 34 | 700 | hero H1 on home only |
| `--text-title-2` | 22 / 28 | 700 | section H2 |
| `--text-title-3` | 20 / 25 | 600 | card title, sheet title |
| `--text-headline` | 17 / 22 | 600 | row title, button label |
| `--text-body` | 17 / 22 | 400 | body (raise from today's 14–16 px mix) |
| `--text-callout` | 16 / 21 | 400 | form input text |
| `--text-subhead` | 15 / 20 | 400 | row subtitle |
| `--text-footnote` | 13 / 18 | 400 | hints, disclaimers |
| `--text-caption` | 12 / 16 | 500 | badges, tab labels (11 px today in `mobile-nav.tsx` → 11 is the floor, keep 11 for tab labels only) |

Colour roles (light; dark mode is Phase D):

| Token | Value | Contrast | Role |
| --- | --- | --- | --- |
| `--color-bg` (`ink-50`) | `#f5f7fb` | — | grouped background (iOS systemGroupedBackground role) |
| `--color-surface` | `#ffffff` | — | inset group / card |
| `--color-label` (`ink-900`) | `#0b1b33` | 16.9:1 on white | primary text |
| `--color-secondary-label` (`ink-500`) | `#56657f` | 5.89:1 on white, 5.49:1 on bg | secondary text |
| `--color-separator` (`ink-100`) | `#e9eef7` | — | hairlines between rows |
| `--color-tint` (`brand-600`) | `#0866d4` | 5.44:1 white-on-tint | the one accent |
| `--color-tint-soft` (`brand-50`) | `#eef8ff` | `brand-700` text 6.26:1 | secondary (tinted) buttons, selection |
| `--color-destructive` | `#b42318` | 6.5:1 on white | delete only |

Fixes found while computing contrast: `text-ink-400` (`#8a99b5`, 2.87:1 on white) is used 18 times
for text → `ink-500`. White on `brand-500` (`#1f8fff`, 3.27:1; profile avatar gradient) → solid
`brand-600`. `visa-free` `#10b981` is only for dots/bars (2.54:1), never text.

Shape & elevation (skill suggestion, concentric radii):

| Token | Value | Use |
| --- | --- | --- |
| `--radius-group` | 12px → 16px at `sm:` | inset lists, cards (replaces `--radius-card` 20px, `rounded-[1.75rem]`) |
| `--radius-control` | 10px | buttons, inputs, segmented control |
| `--radius-pill` | 999px | badges, chips only |
| `--shadow-soft` | keep | floating things only (menus, sheets). Cards in a grouped list lose their shadow and get `ring-1 ring-ink-100` or nothing |

Spacing: 4-pt grid; page side margin 16 px phone / 24 px `sm:`; 32 px between sections
(`gap-8`), 12 px inside groups. Max content width stays `max-w-6xl`; reading pages (`tips/[id]`,
`privacy`) `max-w-[68ch]`.

Components to add under `apps/web/src/components/ui/` (Phase A, used everywhere later):
`Button` (`variant: filled | tinted | plain | destructive`, `size: md 44px | lg 50px`),
`InsetList` + `InsetRow` (icon, title, subtitle, value, chevron; `href` or `<details>`),
`Segmented` (radio-group semantics), `Sheet` (`<dialog>` with grabber on phone, centered on
desktop, Escape/backdrop close), `OverflowMenu` ("…" button, `aria-haspopup="menu"`; reuses the
Escape/outside-click logic from `header-nav.tsx`), `PageHeader` (large title + one optional
subtitle line + one optional primary action).

### 1.3 App tokens (`apps/mobile/src/theme.ts`, `apps/mobile/src/ui.tsx`)

- `theme.ts`: add semantic colours through `Color` from `expo-router` with `Platform.select`
  hex fallbacks (`label`, `secondaryLabel`, `separator`, `systemGroupedBackground`,
  `secondarySystemGroupedBackground`, `tint` = `#0866d4`), per the expo-native-ui skill. Keep the
  existing `colors.*` names as aliases so screens migrate gradually.
- Add `type` scale object (same values as 1.2, `fontSize`/`lineHeight`/`fontWeight`); do not set
  `fontFamily` on iOS (SF is the default) — Android stays Roboto.
- `radius`: 16 → `{ group: 12, control: 10 }`, `borderCurve: 'continuous'`.
- `ui.tsx`: `Button` gets `kind: 'filled' | 'tinted' | 'plain' | 'destructive'` (today 48 pt,
  primary/secondary/danger); new `ListSection` + `ListRow` (prefer `@expo/ui` `List`/`Section`
  where available; short fixed lists only), `Segmented` (`@expo/ui` SegmentedControl, RN fallback),
  sheets via Expo Router `presentation: 'formSheet'` with `sheetAllowedDetents: [0.5, 1]` and a
  grabber.
- Stack screens: `headerLargeTitle: true`, `headerTransparent` + blur on iOS
  (`headerBlurEffect: 'systemChromeMaterial'`), ScrollView `contentInsetAdjustmentBehavior="automatic"`.
- Icons: Ionicons stay on Android; `expo-symbols` SF Symbols on iOS where a symbol exists (tabs:
  `safari`, `magnifyingglass`, `suitcase`, `bell`, `person.crop.circle`). Replace the emoji in
  alert cards. Haptics: selection feedback on segmented/toggle (iOS only).
- None of `expo-blur`, `expo-symbols`, `expo-haptics`, `@expo/ui` are dependencies today: adding
  them is a lockfile change, done in Phase A as its own commit.

---

## 2. Navigation

### 2.1 Today

Web header (≥ md): `Vizasız ölkələr` (anchor `/#destinations`) · `Büdcə axtarışı` · `Viza
köməkçisi` · `Qiymət xəbərdarlığı` · `Səfərlərim` (signed in) · `Daha çox ▾` (Bayram təqvimi,
Endirim kodları, Səyyah məsləhətləri, Kompensasiya, Səyahət yoldaşı) · language · avatar menu
(Profil, Səfərlərim *again*, Pasport, Xatırlatmalar, İddialar, Bronlar, Premium, Admin, Çıxış).
= 5 + 5 + 9 = 19 destinations in three places; Səfərlərim appears twice; best-time, calendar,
airport, eSIM, insurance, expenses are reachable only from inside pages.

Web phone tab bar (`mobile-nav.tsx`): Kəşf et · Axtarış · Viza · Qiymətlər · Daha çox (7 rows:
Səfərlərim, Bayram, Endirim kodları, Məsləhətlər, Pasport, Kompensasiya, Yoldaş).

App tabs: Kəşf et · Axtarış · Viza · Qiymətlər · Profil. Profil holds Səfərlərim plus a 9-row
"Daha çox" list (Endirim kodları, Səyyah məsləhətləri, Məsləhətlərim, Pasport müddəti, Bayram
təqvimi, Səyahət yoldaşı, Kompensasiya iddialarım, Xatırlatmalarım, Məxfilik siyasəti).

Problems: Trips — the thing people come back for — is in "More" on web phone and inside Profile
in the app, while the header puts it 5th; web and app disagree on where things live; "Daha çox"
is a junk drawer (HIG `tab-bars` › Best practices: avoid a More tab; tabs navigate, they are few).

### 2.2 Proposed IA (5 top-level, same on web and app; owner decision 30 Dec 2026)

| Tab | Route (unchanged) | What lives there (hub sections) |
| --- | --- | --- |
| **Kəşf et** | `/[locale]` | Hero search, visa groups (the home thesis), weekend trips, **Bələdçilər** inset list: Bayram təqvimi `/holidays`, Ən ucuz vaxt `/best-time`, Ucuz tarixlər `/calendar`, Səyyah məsləhətləri `/tips`, Endirim kodları `/discount-codes`, Səyahət yoldaşı `/buddy`, Uçuş gecikdi? `/compensation`, Pasport müddəti `/passport`, Paylaşılan xərclər `/expenses/join` |
| **Viza** | `/visa` | Visa checklists, Müraciətlərim, reminders link (stays as built) |
| **Axtarış** | `/search` | Budget search; segmented **Tarixlər \| Ucuz tarixlər** (`/calendar`, Phase B) |
| **Səfərlər** | `/trips` | Trips list; rows: Paylaşılan xərclər (`/expenses/join`), Bronlarım `/bookings`, Kompensasiya iddiaları `/compensation/claims` (Phase C). Trip detail keeps airport, eSIM, insurance, tours, expenses in context |
| **Qiymətlər** | `/alerts` | Alerts list + "Yeni xəbərdarlıq" |

**Profile (not a tab):** `/profile` (signed out → `/sign-in`) from the avatar (web) or the
profile button in the Kəşf et large-title header (app): Account, Pasport (`/passport`),
Xatırlatmalar (`/reminders`), Bildirişlər, Valyuta, Dil, Premium, Məsləhətlərim (`/tips/mine`),
Kodlarım (`/discount-codes/mine`), Yoldaş profilim (`/buddy/mine`), Məxfilik, Admin (staff), Çıxış,
Hesabı sil.

Country (`/country/[slug]`), airport (`/airport/[iata]`), eSIM, insurance and tours stay
contextual (country page and trip detail), not top-level.

- **Web ≥ md header:** logo (→ Kəşf et) · Kəşf et · Viza · Axtarış · Səfərlər · Qiymətlər ·
  [language] · [avatar → Profil, Premium, Admin (staff), Çıxış — or "Daxil ol"]. The `Daha çox`
  dropdown is removed; its items move to the Kəşf et "Bələdçilər" list and the footer.
- **Web phone tab bar and app tabs:** Kəşf et · Viza · Axtarış · Səfərlər · Qiymətlər. Web phone:
  the profile is the avatar/"Daxil ol" in the top bar. Signed out, Səfərlər opens the sign-in
  with `next=` (same pattern the smoke already checks).
- **Footer (web):** Bələdçilər links (all hub pages) + Məxfilik — keeps crawlable links to every
  feature (SEO) even without the More menu.
- Every feature stays reachable in ≤ 2 taps from a tab or the profile button; nothing is deleted.

New i18n keys (az/en/ru/tr): `nav.tabs.trips` ("Səfərlər"), `nav.hub.guides` ("Bələdçilər"),
`nav.hub.compensationRow` ("Uçuş gecikdi?"), `common.options` ("Seçimlər"),
`common.moreActions` (aria "Daha çox əməliyyat"), `common.learnMore` ("Ətraflı"),
`country.forTrip` ("Səfər üçün"). Reuse existing keys wherever a label already exists
(`nav.holidays`, `nav.tips`, `nav.discountCodes`, …).

---

## 3. Per-screen findings and fixes

Counts: "375" = measured web at 375 px this session; "1440"/"app" = counted on captures.
"Actions" = buttons + links in `main`. "Primary-styled" = filled brand/black buttons.

### 3.1 Summary of before → after (targets are acceptance numbers)

| Screen | Before | After (target) |
| --- | --- | --- |
| Home web 375 | 8 387 px tall, 227 actions, 16 headings, 15 chips, 5 primary-styled | ≤ 3 500 px, ≤ 60 visible actions (country rows inside closed groups), 1 primary |
| Home app | small bar title + H1 + 3 stacked buttons per weekend card | large title, 1 action per weekend card |
| Search results 375 | 97 actions, 49 chips, 13 primary-styled, 7 form fields, 8 actions per card | 3 fields + Seçimlər, 2 actions per card (≤ 30 total for 12 results) |
| Country web 375 | 7 887 px, 47 actions, 13 primary-styled, 20 headings, 7 sections | ≤ 3 000 px, 1 primary + 1 tinted, 4 sections |
| Country app | 2 full-width buttons above entry info, 4 stacked buttons in budget | 1 primary in header area, budget summary row |
| Trip detail web 1440 | 11 cards, 6 toggles, 3 eSIM plans, 3 tours, 6-row insurance table open | summary + checklist (4 rows) + 1 next-step primary; extras collapsed |
| Alerts list 375 | 27 chips, status twice per card, 11 form fields always visible | inset rows, status once, form behind 1 primary (3 fields + Seçimlər) |
| Alert detail 375 | 3 top actions incl. Sil, 5 stat tiles | 1 primary (Təqvimdə bax), "…" menu (Dayandır/Davam, Sil), 3 stats |
| Profile app | ~25 controls on one screen, 9-row Daha çox, description printed twice, DELETE field inline | Settings-style list, 8 rows, edit/delete on sub-screens |
| Profile web 375 | 12 fields, delete inline | grouped sections, delete behind disclosure/sub-page |
| Tips list 375 | 21 actions above fold, 18 primary-styled (selected chips), 2 chip rows + select + search | search + "Filtr" + "Məsləhət yaz"; ≤ 6 actions above fold |
| Best time 375 | 4 control groups (12 actions) before the answer | answer first; controls behind "Dəyiş" |
| Calendar 375 | 21 actions above fold; black "Göstər" vs outline "Tətbiq et" for the same job | one button style; origin in Seçimlər |
| Visa hub 375 | each card has a separate "Siyahını aç →" link, 8 cards | whole row is the link, inset list |
| Discount codes 375 | 5-line disclaimer above content, 2 header buttons | 1-line note + Ətraflı; "Kod paylaş" in header |
| Header/nav | 19 destinations in 3 places, Trips twice | 5 tabs + avatar menu of 3–4 |

### 3.2 Must fix

**M1 — Navigation (web header, web tab bar, app tabs).** See §2. Why: people cannot predict where
Trips lives; More menus hide 7–9 features. Fix: §2.2. Before: 19 destinations / 3 places; after: 5
tabs, avatar menu 3–4.

**M2 — Search results: 8 actions on every card** (`components/search/*`; 1440 and 375). Bileti bax,
Oteli bax, Qiyməti izlə, Bron et, Başqa tarixlər, Ən ucuz ay, Ölkə haqqında, Səfərlərimə əlavə et
— ×10–12 cards. Nobody can tell which one matters. Fix: card = tap target to the country page
(title link); one primary **Bron et**; "…" `OverflowMenu` with Qiyməti izlə, Səfərlərimə əlavə et,
Başqa tarixlər, Ən ucuz ay; ticket/hotel "bax" links stay as small plain links in the price
breakdown rows (they are price sources). Chips: keep visa badge, drop "Ən ucuz" chip (results are
sorted; say "Ən ucuz" once in the list header). Before 8 → after 2 visible per card.

**M3 — Search form: 7 fields always open** (375: the submit button is below the fold).
Fix: visible = Haradan, Tarixlər (one range control: Gediş–Qayıdış), Büdcə + primary **Axtar**;
`Seçimlər` disclosure = Səyahətçilər (stepper), Tarix çevikliyi (segmented), Viza (segmented).
Summary line under the button shows non-default options ("2 nəfər · ±2 gün"). Home hero form
already follows this (3 fields) — reuse.

**M4 — Country page is 7 sections and 13 primary-styled buttons** (`country/[slug]`). Today:
entry, guide, budget calculator (full form), tips, eSIM (3 plans), insurance (filters + 6-row
table), tours (3). Fix, top to bottom:
1. Header: flag, large title, visa badge + "90 günə qədər" in one line, one primary
   **Ucuz tarixləri gör** (→ `/calendar?to=`); "Ən ucuz vaxt" becomes a plain link under it
   (today two equal outline buttons).
2. **Giriş** inset group: Viza növü, Maksimum qalma, Pasport tələbi, Viza sənədləri › , Rəsmi mənbə ›.
3. **Büdcə**: one summary row "5 gün, 1 nəfər · ~630,70 ₼ ›" — the calculator opens in a
   disclosure/sheet; inside it one primary (Dəqiq tarixlərlə axtar), "Səfər kimi saxla" tinted,
   Aviabilet/Otel plain links.
4. **Səyahət bələdçisi** (currency, socket, language, safety, daily budget) as a compact 2-column
   list; TravelApp tips as rows (no yellow boxes).
5. **Səyyah məsləhətləri**: 2 cards + "Hamısına bax (n)" + "Məsləhət yaz" plain link; the
   in-section search field goes (the tips page has search).
6. **Səfər üçün** inset list: Mobil internet "8,81 ₼-dan ›", Sığorta "8,34 ₼-dan ›", Turlar "3 ›",
   each a `<details>` (SEO content stays in DOM) or a sheet in the app.
Disclaimers merge into one footnote at the end ("Demo qiymətlər…" appears 3× today).

**M5 — Home duplication and length** (`[locale]/page.tsx`, 375: 8 387 px, 227 actions).
Remove: the 33/31/46 stats row (same numbers as the group headers below); the "Səyahəti planlamaq
üçün hər şey bir yerdə" 4-card grid (duplicates the nav); the "Azərbaycan pasportu üçün" pill
(the form's Pasportum field already says it). Collapse: all visa groups closed by default
(today Vizasız is open with 33 rows), rendered as an inset list "Vizasız · 33 ölkə ›";
"Hansı sənədlər lazımdır" (three bullet walls) → one `<details>` row or move to `/visa`.
Weekend cards: 3 actions each → whole card opens the deal (Aviabilet axtar primary inside), save
via "…" or a bookmark icon button with label. Add **Bələdçilər** inset list (§2.2).

**M6 — Accessibility floor.** `text-ink-400` text at 2.87:1 (18 uses) → `ink-500` (5.89:1).
White on `brand-500` avatar 3.27:1 → `brand-600`. App alert cards: white text on photo/gradient
cards with no measured contrast (`#7a3b20`→flag image) → solid surface. Tab labels 11 px stay
(floor) but must use `secondary-label` not lighter.

**M7 — Trip detail: 11 equal cards** (web 1440; app capture 2 401 px with airport transfer prose
fully expanded). Fix: header (flag, dates, "82 gün qalıb") → **Hazırlıq** checklist inset group:
Aviabilet (status), Otel (status), Viza sənədləri (0/2), Pasport (expiry) — each row opens its
detail; one primary = the first unfinished step ("Bu tarixlərə aviabilet axtar"). Then
**Planlama**: Büdcə row, Xərclər row, Qeydlər. Then **Səfər üçün** (collapsed): Hava limanları,
eSIM, Sığorta, Turlar. Xatırlatmalar (4 toggles + frequency) → "…" menu → "Xatırlatmalar" sheet.
Buy-advice box shows only when there is data; "Məlumat azdır / Hələ qiymət tapılmayıb / 0
yoxlama" collapses to one line "Qiymət hələ yoxlanılır".

### 3.3 Should fix

**S1 — Alerts list** (`/alerts`, app Qiymətlər). Cards use photo/gradient backgrounds, 27 chips on
the page, status shown twice ("Dayandırılıb" in the header and again after "İndi al"), a ticket
"notch" decoration. Fix: inset list rows: route "GYD → TBS", subtitle "21 fev · 5 gecə ·
Vizasız", right side price + change (−48 %, with arrow + text, not colour only), one status
badge. "Yeni xəbərdarlıq" = primary in the page header → sheet/`<dialog>` with Hara, Tarix
aralığı, Hədəf qiymət (+ Seçimlər: müddət, dəyişmə həddi, qalxanda xəbər ver, kanallar). Keep
`select[name=destination]` and `input[name=maxPrice]` names (smoke).

**S2 — Alert detail.** Top row Təqvimdə bax · Davam etdir · Sil (destructive next to primary).
Fix: primary Təqvimdə bax; "…" menu with Dayandır/Davam etdir and Sil (confirm dialog). Stats
5 tiles → 3 (İndiki, Ən aşağı, Son dəyişiklik); "Son bildiriş" moves to a footnote.

**S3 — Profile, app.** One screen holds Səfərlərim link, e-mail, edit form (name, 6 passport
chips, expiry, airport, 3 currency chips, save), 9-row Daha çox, phone notifications, holiday
toggle with its description printed twice, 4 language chips, sign out, delete with DELETE field.
Fix (iOS Settings pattern): header row (initial, name, e-mail) › Hesab (edit sheet: name,
airport, currency); Pasport › (country + expiry); Bildirişlər › (phone, holiday reminder — text
once); Dil (menu); Premium; Məsləhətlərim, Kodlarım, Yoldaş profilim; Məxfilik; Çıxış (plain,
destructive colour); Hesabı sil on the Hesab sub-screen. Səfərlərim leaves Profile (it is a tab).

**S4 — Profile, web.** 12 fields in one column, six "Tezliklə" passport rows take a full screen.
Fix: same groups as S3 on one page with section headers; passports as a `select`/menu with
"Tezliklə" items disabled inside it; Hesabı sil inside a closed `<details>` at the end. Keep
`input[name=homeAirport]`, `main select[name=currency]` (smoke).

**S5 — Tips list.** Two horizontal chip rows (category, language) + country select + sort select +
search + "Məsləhət yaz" + "Mənim məsləhətlərim": 18 selected-style controls above the fold.
Fix: search field with a "Filtr" button (sheet: Ölkə, Mövzu, Dil, Sırala; badge shows active
count); "Məsləhət yaz" = the page's primary in the header; "Mənim məsləhətlərim" → Profil.

**S6 — Best time and calendar.** Best-time puts duration chips, travellers stepper, style
segmented and origin before the answer. Fix: answer card first ("Ən ucuz ay: Aprel 2027 ·
~844 ₼/nəfər"), primary "Aprel ayını təqvimdə aç", params as a one-line summary
"GYD · 7 gecə · 1 nəfər · Qənaətcil — Dəyiş". Calendar: same summary pattern; one button style
(today "Göstər" is black filled and "Tətbiq et" is outline for the same job); legend stays.

**S7 — App double titles and stacked buttons.** Every tab shows a small bar title plus an in-page
H1 (Axtarış / "Büdcənizə sığan səyahətlər"; Viza / "Viza köməkçisi"). Fix: `headerLargeTitle`
with the H1 text as the title, subtitle one line. Weekend and budget sections stack 3–4
full-width tinted buttons; keep one filled, the rest plain text buttons in a row.

**S8 — Visa hub.** Rows "Almaniya · 10 sənəd" + separate "Siyahını aç →" link per card. Fix: inset
list, whole row a link, value "0/10 hazırdır"; "Müraciətlərim" block stays in Viza (owner);
Xatırlatmalarım/Müraciətlərim buttons (app) → rows.

**S9 — Raw palette and radius drift.** 729 raw palette classes; radii `rounded-xl` (397),
`rounded-2xl` (245), `rounded-[1.75rem]` (55), `--radius-card` (38). Fix: tokens in §1.2; migrate
per screen as it is touched (no big-bang sweep).

**S10 — Disclaimers.** Discount codes opens with a 5-line warning; tips, eSIM, insurance, tours
each add their own. Fix: one-line note + "Ətraflı" `<details>`; on pages with several partner
sections, one combined footnote at the bottom. Legal meaning unchanged (same i18n text, just
collapsed — owner to confirm the discount-code warning may be collapsed).

### 3.4 Nice to have

- **N1 Dark mode** (HIG `dark-mode`): web `prefers-color-scheme` tokens; app via semantic
  `Color`. Phase D.
- **N2 Reduced transparency**: solid header/tab bar under `prefers-reduced-transparency`.
- **N3 Search on Kəşf et**: a country search field at the top of the visa groups (filter as you
  type), app `headerSearchBarOptions`.
- **N4 SF Symbols on iOS** and haptics on selection.
- **N5 Signature element**: keep the route line "GYD ●┈✈┈● TBS" from alert cards as the one
  branded motif (alerts, trip header, weekend cards) — on a plain surface, not a photo.
- **N6 App "Səfərlər" widget-like next-trip row** on Kəşf et when signed in ("Gürcüstan · 82 gün").

What works and must survive: visa badges with text + colour; the price breakdown (bilet + otel)
on deal cards; the calendar's Təqvim | Siyahı segmented control; 44 px targets already enforced
in the admin and on chips; `aria-current` on nav; reduced-motion CSS; no sideways scroll at 375.

---

## 4. Phased implementation plan

Each step is one small PR, web and app in separate commits. Every PR: `pnpm lint`, `pnpm
typecheck`, unit tests, full `apps/web/e2e/smoke.mjs` green at 375 and 1440, screenshots at 375
and 1440 (+ app preview 390) of each changed screen reviewed by ux-designer. New strings in
`packages/i18n` for az, en, ru, tr in the same PR. Never run prettier on `docs/specs`.

### Phase A — tokens and navigation

- **A1 Tokens (web):** font stack + `next/font` Inter (latin-ext, cyrillic), type scale, colour
  roles, radii in `globals.css`; `ink-400`→`ink-500` for text; avatar `brand-600`.
  Accept: no visual regressions except type/contrast; Lighthouse CLS unchanged; contrast script
  shows every text token ≥ 4.5:1.
- **A2 UI primitives (web):** `Button`, `InsetList/InsetRow`, `Segmented`, `Sheet`,
  `OverflowMenu`, `PageHeader` in `components/ui/`. Accept: keyboard (Tab, Escape, arrow keys in
  segmented and menu), 44 px targets, focus ring, used by at least one screen in the PR.
- **A3 Tokens + primitives (app):** semantic colours, type scale, `Button` kinds, `ListSection`,
  `Segmented`; add `expo-symbols`/`expo-haptics`/`@expo/ui` in a dedicated lockfile commit.
  Accept: `pnpm install --frozen-lockfile` passes; Expo Go runs; no screen changes yet.
- **A4 Navigation:** web header 5 links + avatar (§2.2), `mobile-nav.tsx` tabs Kəşf et · Viza ·
  Axtarış · Səfərlər · Qiymətlər, footer Bələdçilər links; app tabs swap Profil → Səfərlər (trips
  stack moves under the tab, profile opens from the Kəşf et header button), `headerLargeTitle`. Accept: every former nav destination reachable
  in ≤ 2 taps (checklist in PR); header one line in Russian at 768/1024/1440 (smoke
  `headerBoxes`); `#mobile-nav` still present; signed-out Səfərlər → sign-in with `next=`.
  Smoke: update any check that opens "Daha çox"; add a check that all hub links resolve 200.

### Phase B — home, country, search

- **B1 Home:** remove stats row and feature grid, groups closed by default as inset list,
  documents in `<details>`, Bələdçilər list, weekend cards 1 action + "…". Accept: 375 height ≤ 3 500
  px; ≤ 60 visible actions; country links still in DOM (SEO); smoke weekend check (line ~731 clicks
  "Səfərlərimə əlavə et" in the tab panel) updated to open the "…" menu first.
- **B2 Search form + cards:** 3 fields + Seçimlər; card 2 actions + overflow. Accept: submit
  visible above the fold at 375; ≤ 2 visible actions per card; "Qiyməti izlə" still exactly once
  per card (smoke ~3671 counts it — inside the menu it must still be one element, or update the
  check); "Daha çox axtar" link unchanged.
- **B3 Country page:** order and collapses per M4. Accept: ≤ 3 000 px at 375 with sections
  closed; 1 filled button above the fold; insurance/eSIM/tours content present in HTML; JSON-LD
  and metadata unchanged.
- **B4 App home/search/country** same structure with `ListSection` and sheets.

### Phase C — trips, alerts, profile

- **C1 Trip detail** checklist + next-step primary + collapsed extras + reminders sheet. Accept:
  ≤ 1 filled button; toggles keep names/labels used by smoke; expenses entry ("Xərcləri bölməyə
  başla") unchanged.
- **C2 Trips list** rows for expenses, bookings, claims (no visa segment: Viza is a tab, owner).
- **C3 Alerts list + form sheet + alert detail menu.** Accept: `select[name=destination]`,
  `input[name=maxPrice]` reachable (smoke opens the form first if it is in a dialog); status shown
  once; no gradient/photo card backgrounds; change shown with sign + text.
- **C4 Profile web and app** settings grouping, delete on sub-screen / closed disclosure.
  Accept: smoke profile flow (`homeAirport`, `currency`, `DELETE`) passes, updated to open the
  section if needed; holiday-reminder copy appears once.

### Phase D — remaining

Tips list filter sheet, best-time and calendar summary bars, visa hub inset list, discount codes
disclaimer collapse, holidays, buddy, compensation, bookings, passport, reminders, airport, tip
detail (reading width 68ch); dark mode (N1), reduced transparency (N2), SF Symbols/haptics (N4),
remaining raw palette classes. Each page its own PR with the same acceptance pattern (one
primary, counts table before/after in the PR description, screenshots).

---

## 5. Risks

- **SEO:** the home country list, country insurance/eSIM/tours copy and the docs lists are
  indexable text and internal links. Collapse with `<details>` or `hidden="until-found"`, never
  client-only rendering or removal. Removing header "Daha çox" removes sitewide links to
  holidays/tips/discount codes/compensation/buddy → the footer must carry them. URLs do not change;
  `/#destinations` anchor stays on the home section.
- **Links and bookmarks:** no route is renamed or removed; Visa tab removal only changes
  navigation. Deep links into the app (`visa` tab) need a redirect from the old tab route to the
  visa stack screen.
- **Smoke tests relying on text/visibility** (`apps/web/e2e/smoke.mjs`, 453 checks):
  `hasText` locators for "Səfərlərimə əlavə et", "Qiyməti izlə" (count === 1), "Daha çox axtar",
  "Bu tarix üçün qiymət izləməsi yarat", "Yadda saxla", "Kodu göstər", "Kopyala"; `page.fill` /
  `selectOption` need visible fields (`select[name=destination]`, `input[name=maxPrice]`,
  `input[name=homeAirport]`, `select[name=currency]`, the DELETE field). Anything moved into a
  menu, sheet or `<details>` must be opened by the test first, in the same PR. `#mobile-nav` id and
  the header structure (`header nav` + sibling controls) must stay.
- **i18n length:** Russian labels are longest; the one-line header check at 768 px must pass with
  "Путешествия"/"Цены". Tab labels must fit 5 tabs at 320 px (use short `nav.tabs.*` keys).
- **Legal/partner disclosures:** "Partnyor linki", demo-price and insurance "biz sığortaçı
  deyilik" notes must stay visible near prices; only the long versions collapse. Owner/legal
  confirmation needed before collapsing the discount-code warning.
- **App dependencies:** `@expo/ui`, `expo-symbols`, `expo-haptics` add native modules; confirm Expo
  Go support for the SDK in use before relying on them; keep RN fallbacks.
- **Behaviour change perception:** moving actions into "…" can hide "Qiyməti izlə" (alerts are
  a growth lever). Watch analytics for alert creation after B2; if it drops, promote "Qiyməti izlə"
  to the visible secondary action instead of "Ölkə haqqında".
- **Test-server key:** screenshots of signed-in pages need a stable `FIELD_ENCRYPTION_KEY` in
  `.env`, or the demo data fails to decrypt (seen in this run).
