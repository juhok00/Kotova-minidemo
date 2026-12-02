# 009: Calendars (week and month) and new wording for overrides

**Status:** Done <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/009-calendars

## Goal
The supervisor gets the two calendars chosen from the mockups: "Kalenteri", a week view with
every shift, open request and reserve slot, where hovering a block shows its details and clicking
opens the booking or request; and "Testikalenteri", a month view where clicking a day expands
that week into the same hourly view while the other weeks stay compact. The week calendar is the
fallback if the month view does not work out.

## Scope
- **Side menu:** two new links after Jono: "Kalenteri" and "Testikalenteri".
- **Kalenteri (`/tyonjohto/kalenteri`):**
  - ISO week Monday to Sunday (Helsinki), `?viikko=yyyy-MM-dd` (any day of the week, default
    this week); heading "Viikko 49: ma 30.11. - su 6.12.2026"; links "‹ Edellinen viikko",
    "Tämä viikko", "Seuraava viikko ›";
  - optional cleaner filter `?siivooja=<id>` (a select with "Kaikki siivoojat"; submits with a
    "Näytä" button, so it works without JavaScript);
  - hour rows 07:00 to 22:00; blocks positioned by time; overlapping blocks in a day share the
    width side by side;
  - block types: shift (blue: site, cleaner), open request (orange: "Pyyntö: <kohde>", drawn at
    the requested new time; red when no cleaner fits), reserve slot (green dashed: "Reservissä:
    <nimi>");
  - hovering or focusing a block shows a card: site, time range "8.00 - 10.30 (2 h 30 min)",
    cleaner, tasks (shift) or what is asked and how many cleaners fit (request);
  - clicking a shift opens `/tyonjohto/varaukset/<id>`, a request opens
    `/tyonjohto/pyynnot/<id>`; reserve slots are not links;
  - today's column is highlighted; a legend explains the colours (text, not colour only).
- **Testikalenteri (`/tyonjohto/testikalenteri`):**
  - month grid (`?kuukausi=yyyy-MM`, default this month), weeks Monday to Sunday with the week
    number; each day shows its date and small counts ("3 vuoroa", "1 pyyntö", "ei sopivaa");
    days of other months are faded; today is marked;
  - clicking a day (`?paiva=yyyy-MM-dd`) expands that week under its row into the same hourly
    view as Kalenteri (shared component), with the chosen day highlighted; other weeks stay
    compact; clicking the chosen day again closes it;
  - "‹ Edellinen kuukausi", "Tämä kuukausi", "Seuraava kuukausi ›".

- **Wording: "ohitus" becomes "poikkeus"** (asked by the user, "ohitus" does not sound right).
  Every UI text that uses it changes; behaviour and the audit action names stay the same:
  - form label "Ohituksen perustelu, <nimi> (näkyy vain tapahtumalokissa)" becomes
    "Poikkeuksen perustelu, <nimi> (näkyy vain tapahtumalokissa)";
  - button "Määrää ohituksella: <nimi>" becomes "Määrää poikkeuksena: <nimi>";
  - confirmation "Määrätty ohituksella. ..." and event line "Määrätty ohituksella: <nimi>.
    Perustelu: ..." become "Määrätty poikkeuksena...";
  - events filter "Ohitukset" becomes "Poikkeukset";
  - "Ei ohitettavissa: ..." becomes "Ei voi määrätä poikkeuksena: ...";
  - error "Siivoojaa ei voi enää määrätä ohituksella. ..." becomes "... määrätä poikkeuksena. ...";
  - zero-hour texts: "... (reservi tai ohitus perusteluineen)" becomes "(reservi tai poikkeus
    perusteluineen)", and the Siivoojat page note says "poikkeuksena".
  Existing tests that assert the old texts are updated to the new ones (listed in the handoff).

## Out of scope
- Day view, drag and drop, creating or moving bookings in the calendar.
- Absences in the calendar (they show on the request page timeline already).
- Profile pages (backlog).

## Approach
- **Data:** one query `getCalendarItems(range, workerId?)` in `features/calendar`: active shifts
  overlapping the range (with booking id, tasks, site name and area, worker), reserve slots
  overlapping the range (with worker), and open requests whose new range overlaps it. Eligible
  counts for requests come from `buildDashboard` (already ranks every open request).
- **Pure layout (`features/calendar/layout.ts`):** `weekDays(day)` (seven Helsinki days of the
  ISO week), `monthWeeks(month)` (weeks covering the month), `layoutDay(items, day)` (clips to
  07:00 to 22:00, assigns side-by-side lanes to overlapping items, returns top, height, left and
  width in percent), `dayCounts(items, day)`. All built with the Helsinki helpers, so DST weeks
  are right.
- **Components:** `WeekGrid` (server component, shared by both pages), `CalendarBlock` (a link,
  or a span for reserve, with the hover card as a CSS `group-hover`/`group-focus` bubble, same
  technique as `HintTag`), `MonthGrid`. No client JavaScript needed: navigation, filter and
  expansion are links and a GET form. Rejected: a calendar library (new dependency for two
  static views).
- **Performance:** a week or month of demo data is small; one query per page.

## Files to touch
- `src/app/tyonjohto/kalenteri/page.tsx`, `src/app/tyonjohto/testikalenteri/page.tsx` (new).
- `src/features/calendar/` (new): `layout.ts`, `queries.ts`, `components/WeekGrid.tsx`,
  `components/CalendarBlock.tsx`, `components/MonthGrid.tsx`, `index.ts`.
- `src/features/supervisor/components/SupervisorNav.tsx` (two links).
- `src/shared/time/helsinki.ts` (ISO week number, month start helpers if missing).
- `CLAUDE.md` (domain `calendar`), `CHANGELOG.md`.

## Acceptance criteria
1. AC1: The side menu shows Kalenteri and Testikalenteri, highlighted on their pages.
2. AC2: `weekDays` returns the seven Helsinki days Monday to Sunday of the ISO week of any day,
   including a DST-change week; `monthWeeks` returns every week touching the month, Monday first.
3. AC3: `layoutDay` places an item from 8.00 to 10.30 at the right top and height in the
   07:00 to 22:00 window, clips items crossing the edges, drops items outside, and gives two
   overlapping items half width each (three overlapping: a third each); non-overlapping items
   keep full width.
4. AC4: Kalenteri shows the current ISO week by default and the right week for `?viikko=`; the
   week links move one week; an invalid value means this week.
5. AC5: Blocks: every active shift of the week (cancelled ones never), every open request at its
   requested new time (red when no cleaner fits), every reserve slot; the cleaner filter keeps
   only that cleaner's shifts and reserve slots (requests stay).
6. AC6: Hovering or focusing a block shows its card with site, time range, cleaner and tasks (or
   what is asked and how many fit); clicking a shift opens its booking page, a request its
   request page.
7. AC7: Testikalenteri shows the month grid with counts per day; `?paiva=` expands that day's
   week into the hourly view with the day highlighted; other weeks stay compact; month links move
   one month; invalid values fall back to this month and no expanded week.
8. AC8: Fresh seed, this week: the Thursday column shows Timo's two shifts and the two
   short-notice requests; Laura's reserve slot shows as "Reservissä: Laura Salo".
9. AC9: All text Finnish, no emojis; blocks are keyboard reachable; the legend names the colours
   in text; the smoke test still passes.
10. AC10: No UI text contains "ohitus", "ohituksella", "ohitukset" or "ohitettavissa"; the new
   texts listed in Scope are shown in the same places; overriding still works exactly as before
   (reason required, only overridable near-matches, logged as `override_assigned`).

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC2 | unit (`weekDays`, `monthWeeks`) | DST weeks, month starting on Monday, month spanning 6 weeks |
| AC3 | unit (`layoutDay`) | edges, 2 and 3 overlaps, touching (not overlapping) items |
| AC4, AC7 | unit for param parsing; manual for links | invalid dates |
| AC5, AC6, AC8 | manual at the checkpoint; E2E optional (open Kalenteri, hover, click a shift) | cancelled shift, filter |
| AC1, AC9 | manual + review | |
| AC10 | unit (updated assertions in existing tests for `describeEvent`, `assignErrorMessage`, `EVENT_FILTERS`, zero-hour texts); `grep -ri ohitu src` finds no UI text | |

## Risks & open questions
- Hover cards inside a scrolled grid can be clipped at the edges; the card opens to the side with
  more room where simple, otherwise accepted for the demo.
- Requests drawn at the requested time can overlap the original shift; they share the width.
- Time: if the deadline comes first, 008 is already live and Kalenteri alone (without
  Testikalenteri) is a valid stopping point.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- Reserve slots are drawn as a full-width background band behind the shifts instead of taking a lane; with a lane each, Thursday's shifts became too narrow to read (found at the browser check). AC3 holds for shifts and requests; reserve items always get left 0 and width 100.
- The URL parameter after an override assignment is now `&poikkeus=1` (was `&ohitus=1`) to match the wording; `assignedPath` and the request page read the new name.
- Review nits from 008: the queue table colours "Sopivia" red only for `new` requests; the request page no longer repeats "Nykyinen aika" in the details card (the "Nyt" card shows it). The third nit (booking page using its own status labels instead of `StatusBadge`) is left as is: `bookings` importing `change-requests` would make the two features import each other.
- BUG-005 fixed with `Object.hasOwn` in `eventFilterKey`; its skipped test is enabled again.
- Existing tests changed for the new wording (deliberate, AC10): `src/features/assignment/rules.test.ts` (`not_overridable` message, `poikkeus=1`), `src/features/assignment/events.test.ts` ("Määrätty poikkeuksena", filter key `poikkeukset`, BUG-005 test unskipped), `src/features/matching/zero-hour.test.ts` ("reservi tai poikkeus perusteluineen").
- `isoWeekNumberInHelsinki` added to `shared/time`; `CalendarLegend` component added.
- Checkpoint tweak (user): "reservi" is now "varalla" in all UI texts: calendar blocks "Varalla: <nimi>", legend "Varalla", timeline "Varalla, klo ...", explanations "Ilmoittautunut varalle" / "Lisätyö, ilmoittautunut varalle, 25/20 h", score parts "Varalla tähän aikaan" / "Ei varalla", weights line "varalla 30", fairness "ei lasketa varalla oleville", unavailable "Ei työaikaa tähän aikaan eikä varalla", zero-hour "(varalla tai poikkeus perusteluineen)", Siivoojat note. Code names (`reserve_slots`, `inReserve`) stay. Existing tests updated to the new texts only (constraints, scoring, rank, zero-hour, scenarios and timeline tests).
- Checkpoint request outside this plan: regular customers' recurring visits ("Vakiokäynti", viikoittain, joka toinen viikko, kuukausittain) with the regular cleaner always first: plan 010.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->
**Lighter process (deadline):** unit tests for the pure calendar functions below; mutation
checks only for `layoutDay`, `weekDays`, `monthWeeks` and `eventFilterKey`. Pages were checked by
hand; the smoke test passes. A short E2E step (open Kalenteri, see a "Varalla" block and a
request block, click a shift and land on its booking page) is welcome but optional.

**How to run:** `npm run db:start`, `npm run db:reset`, `npm run dev`, log in with
"Työvuorosuunnittelija", open Kalenteri or Testikalenteri in the side menu.

**Pure functions (`@/features/calendar`)**
- `weekDays(day): Date[]`: the seven Helsinki midnights Monday to Sunday of the ISO week.
- `monthStart(value, fallback)`: first day (Helsinki midnight) of a 'yyyy-MM' value, else of
  fallback's month; `monthParam(date)` 'yyyy-MM'; `shiftMonth(first, 1 | -1)`;
  `monthWeeks(first)`: Mondays of every week with a day in that month.
- `layoutDay(items: CalendarItem[], day)`: `PlacedItem[]` with `topPercent`, `heightPercent`,
  `leftPercent`, `widthPercent` in the 07:00 to 22:00 Helsinki window (`CALENDAR_START`,
  `CALENDAR_END`, `CALENDAR_HOURS` 15). Clipped to the window, items outside dropped;
  overlapping non-reserve items share width in lanes (touching items do not overlap); items with
  `tone: 'reserve'` are always full width (left 0, width 100) and come first in the result.
- `isOnDay(item, day)`, `dayCounts(items, day)` → `{ shifts, requests (request + nofit), noFit }`.
- `CalendarItem = { id, tone: 'shift' | 'request' | 'nofit' | 'reserve', range, title,
  subtitle, details: string[], href: string | null, workerId: string | null }`.
- `@/shared/time`: `isoWeekNumberInHelsinki(date)`.
- `@/features/assignment`: `eventFilterKey` now uses own keys only (BUG-005); filter key
  `poikkeukset` (was `ohitukset`); `assignedPath(..., { override: true })` adds `&poikkeus=1`.

**Server code (checked by hand):** `getCalendarItems(range, now, workerId?)`; pages
`/tyonjohto/kalenteri` (`?viikko=yyyy-MM-dd`, `?siivooja=<id>`) and `/tyonjohto/testikalenteri`
(`?kuukausi=yyyy-MM`, `?paiva=yyyy-MM-dd`); components `WeekGrid`, `MonthGrid`,
`CalendarBlock` (hover or focus card with `role="tooltip"`), `CalendarLegend`.

**Existing tests changed:** wording only, no logic: "ohitus" to "poikkeus" in
`assignment/rules.test.ts`, `assignment/events.test.ts` (and the BUG-005 test un-skipped),
`matching/zero-hour.test.ts`; "reservi" to "varalla" in `matching/constraints.test.ts`,
`scoring.test.ts`, `rank.test.ts`, `zero-hour.test.ts`, `scenarios.test.ts` and
`bookings/timeline.test.ts`.

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
Lighter process agreed with the user (deadline): unit tests for the pure functions only.
- AC2 `weekDays`: a Wednesday gives Monday to Sunday of its ISO week, each a Helsinki midnight;
  a Monday and a Sunday give the same week (Sunday belongs to the week before the next Monday).
- AC2 `weekDays` DST: the spring week (Mon 23.3. - Sun 29.3.2026) and the autumn week
  (Mon 19.10. - Sun 25.10.2026) give seven distinct days, each at Helsinki midnight.
- AC2 `monthWeeks`: a month starting on Monday (June 2026) starts on its first day; a month
  spanning six weeks (August 2026: Sat 1.8. to Mon 31.8.) gives six Mondays; a month ending on
  Sunday has no extra week; all are Mondays a week apart.
- AC7 `monthStart`/`monthParam`/`shiftMonth`: valid 'yyyy-MM' gives the first day at Helsinki
  midnight; invalid values ('2026-13', 'abc', undefined) fall back to the fallback's month;
  shift across the year edge (December to January and back); `monthParam` round-trips.
- AC3 `layoutDay`: 8.00 - 10.30 gives top 1/15, height 2.5/15 at full width; an item crossing
  07:00 or 22:00 is clipped; an item fully outside or on another day is dropped; two overlapping
  items get half width in different lanes; three overlapping get a third each; touching items keep
  full width; an item touching the end of an overlap is not squeezed into it; a reserve item
  stays full width and comes first.
- AC3 `layoutDay` DST: on the DST spring day the 8.00 - 10.30 item still gets the same placement.
- AC7/AC5 `dayCounts`: shifts, requests (request + nofit) and noFit counted only for that day.
- AC4/AC2 `isoWeekNumberInHelsinki`: 30.11.2026 is week 49; Sunday 23.55 Helsinki stays in
  the same week while UTC is still Sunday; 1.1.2027 (Friday) is week 53 of 2026.
- AC4 `isoWeekNumberInHelsinki` is tested in `shared/time/helsinki.test.ts`.
- Optional E2E calendar step not written (deadline); the existing smoke test passes locally
  (gate test skipped without `E2E_ACCESS_CODE`).
- No real bugs found.
- AC10 wording: no UI text under `src` contains "ohitus", "ohituksella", "ohitukset",
  "ohitettavissa" or "reservi" (grep of string literals outside test files), and the
  `poikkeukset` event filter (`eventFilterKey`) picks `override_assigned` (existing test).

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| layoutDay: two/three overlapping items | `widthPercent: 100 / lanes` → `100` | Yes (2 tests) | Yes |
| layoutDay: touching the end of an overlap | flush on `start > clusterEnd` instead of `>=` | Yes (first try survived with the plain touching case; added this test) | Yes |
| layoutDay: clips at 07:00 and 22:00 | dropped `Math.max` on the start | Yes | Yes |
| layoutDay: drops items outside | `isOnDay` uses `end >= window.start` | Yes | Yes |
| layoutDay: reserve full width and first | reserve items treated like shifts | Yes | Yes |
| weekDays (3 tests) | week from `isoWeekRangeInHelsinki(day).end` | Yes (3 tests) | Yes |
| monthWeeks (3 tests) | `.some` → `.every` | Yes (3 tests) | Yes |
| monthWeeks: DST month | next Monday by `+ 7 * 24 h` instead of `addHelsinkiDays` | Yes | Yes |
| dayCounts | requests count only `request`, not `nofit` | Yes | Yes |
| isoWeekNumberInHelsinki: Helsinki day around midnight | week from the UTC date | Yes | Yes |
| eventFilterKey: inherited keys (BUG-005) | `Object.hasOwn` → `value in EVENT_FILTERS` | Yes | Yes |
| AC10 wording guard | added "ohitus" to a `SupervisorNav` label | Yes | Yes |

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->
Lighter process (deadline): blockers, real bugs and should-fix items; nits kept to a minimum.

Checked: full diff `7627cb9..a53b495`; lint, typecheck, `npm test` (29 files, 339 tests) and
`npm run build` all pass. Re-ran the mutation "flush on `start > clusterEnd`" in `layoutDay`:
the "touching the end of an overlap" test failed as recorded; restored, `git diff --exit-code`
clean. `grep -rniE "ohitu|ohitet|reservi" src` outside test files finds nothing, and the new
`supervisor/wording.test.ts` guards it. Both pages call `requireRole('supervisor')`, queries run
as the logged-in user (RLS), `?siivooja` is validated as a uuid, invalid `?viikko`, `?kuukausi`
and `?paiva` fall back as planned, and only `status = 'active'` shifts are loaded. Deviations
(reserve as a background band, `poikkeus=1`, "varalla" wording, BUG-005 fix, 008 nits) are
justified and recorded; the changelog entries match. Not checked by me: the browser pages and the
E2E smoke test (needs the running app); the implementer checked the pages by hand.

- [nit] src/features/calendar/components/CalendarBlock.tsx:38: hover card lines use the text as the React `key`, so two identical lines (for example the same task text from `describeRequest`) give a duplicate-key warning → use `key={index}` or `${index}-${line}`.
- [nit] src/features/calendar/components/WeekGrid.tsx:71: a column that is both today and the selected day gets two conflicting background classes (`bg-sky-50/60` and `bg-sky-50/40`) → pick one with a ternary like the header row does.

**Verdict: Approved**

## Fix log
<!-- /fix: each finding and how it was resolved. -->
