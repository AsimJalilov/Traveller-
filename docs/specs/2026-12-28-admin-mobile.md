# Admin panel on phones

Owner pick (28 Dec 2026): make the whole admin panel (`apps/web/src/app/[locale]/admin/**`,
`apps/web/src/components/admin/**`) comfortable on a phone. Layout and touch only: no
behaviour, data or permission changes.

## Problem

- The shared admin layout puts all 16 sections plus "Sayta qayıt" in one horizontal row on
  phones and tablets (`overflow-x-auto`, 2,538 px wide at 375 px). Most sections are off screen
  with no hint, links are 36 px tall and there is no "you are here" state on any width.
- Some rows do not shrink: `/admin/guide-sources` scrolls sideways at 375 px (the "Sil" button
  of a host row is pushed out by the unbreakable host + "added by" text).
- The visa rules table is 56 rem wide; on a phone it scrolls inside its card and the actions
  column (verify, edit, delete) is off screen.
- Many controls are 28–40 px tall (filter pills, row actions, inputs, primary links).
- The airport bulk bar sits `bottom-20` above a phone tab bar the admin panel does not have.

## Acceptance criteria

1. At 375, 768 and 1440 px every admin page has `document.documentElement.scrollWidth` ≤ the
   viewport width (smoke test checks every admin list, new and edit page as an admin).
2. Below `lg` (1024 px) the admin nav is one "Bölmələr" button (shows the current section,
   `aria-expanded`, `aria-controls`) that opens the section list in place; the list closes on
   navigation and on Escape. From `lg` it is the existing sidebar. The current section has
   `aria-current="page"` and a highlighted pill on every width. Badge counts stay.
3. Tables: visa rules become stacked cards below `md` (destination first, then passport, type,
   max stay, verification, actions as 44 px buttons); from `md` the table scrolls inside its own
   card with a sticky first column. Claims, reports and airports keep their existing responsive
   layouts.
4. Forms are full width on phones; buttons, links styled as buttons, selects, text inputs and
   checkbox / radio labels are at least 44 px tall below `lg` (one scoped rule on the admin
   shell plus explicit fixes for inline icon links).
5. Sticky bars and dialogs fit the screen: the airport bulk bar sits at the bottom edge above
   the safe area on phones; the delete dialog stays `min(32rem, 100% − 2rem)` wide.
6. Long unbroken text (hosts, URLs, e-mails, ids) wraps instead of widening the page.
7. New strings in az/en/ru/tr via i18n only.

## Design

- Phone / tablet header: logo + "Admin panel" on the left, e-mail truncated below the title;
  under it a full-width "Bölmələr · <current section>" button (white, ring, chevron, total badge
  count when closed). Open: the sections as a one-column list (two columns from `sm`), 44 px rows,
  icon + label + count, "Sayta qayıt" last. Same tokens as the sidebar (`ink`, `brand-50` /
  `brand-700` for the current pill).
- Desktop: unchanged sidebar, plus the current-section pill; the sidebar scrolls on its own on
  short screens.
- Strings: `admin.nav.sections` (Bölmələr / Sections / Разделы / Bölümler).

## Out of scope

No new admin features, no change to what each page shows or does.
