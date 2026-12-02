# 008: Supervisor dashboard (layout D)

**Status:** Approved <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/008-supervisor-dashboard

## Goal
The supervisor view becomes the dashboard the user chose from the mockups (option D in
`docs/mockups/ui-layouts.html`): a side menu, summary numbers and a request table on the front
page, today's shifts with clear time ranges, a page for every booking, a cleaners page that also
shows zero-hour contracts, and a page with all events. The calendars come in plan 009.

## Scope
- **Shell:** `src/app/tyonjohto/layout.tsx` with a dark side menu on every supervisor page:
  "Työvuorosuunnittelija" title, links Jono (badge with the number of open requests),
  Siivoojat, Tapahtumat; "Palauta demodata" (same confirm as today) and "Kirjaudu ulos" at the
  bottom; the current page is highlighted (`aria-current="page"`). On narrow screens the menu
  sits above the content. The old top header (`AppHeader`) is no longer used on supervisor pages
  (customers keep it).
- **Jono (`/tyonjohto`):**
  - four summary cards: "Avoimet pyynnöt", "Lyhyt varoitusaika" (short notice and in progress),
    "Ei sopivaa siivoojaa" (open `new` requests with zero eligible candidates), "Vuoroja tänään";
  - the request table in queue order: urgency pill with the live countdown, site, customer, what
    is asked, number of suitable cleaners ("Sopivia", red when 0), "Avaa"; the whole row links to
    the request page;
  - "Tänään": today's active shifts (Helsinki day) sorted by start: time range
    "8.00 - 10.30 (2 h 30 min)", cleaner, site, area; each row links to the booking page;
  - the banners for reset done or failed, as today.
  The day timeline with day navigation leaves the front page (the calendar in 009 replaces it);
  the request page keeps its timeline.
- **Request page (`/tyonjohto/pyynnot/[id]`)** in the new layout: title and pills on top, "Nyt"
  and "Pyydetty" cards side by side, then the timeline, candidates, near-matches, reject form
  and events as today. All behaviour from 005 and 006 unchanged.
- **Booking page (`/tyonjohto/varaukset/[id]`), new:** site (name, address, area, required
  qualifications), customer, date and time range with duration, tasks, status (scheduled or
  cancelled), current cleaner (or "Ei siivoojaa"), and the booking's change requests with status
  and a link to each. Unknown or malformed id: "Varausta ei löytynyt" with a link back.
- **Siivoojat (`/tyonjohto/siivoojat`), new:** one row per cleaner: name, skill tags,
  qualification tags (or "ei"), contract ("37,5 h/vko" or "Nollatuntisopimus"), this ISO week's
  hours as a bar and "22/20 h" (orange when over contract; for zero-hour cleaners the bar shows
  hours only), and today's shifts as time ranges linking to the booking page.
- **Zero-hour contracts:**
  - a cleaner with `contract_minutes_per_week = 0` keeps the existing rules (outside a reserve
    slot any work is over contract, so they are a near-match that needs an override with a
    reason; inside a reserve slot they are eligible), but the texts say it clearly: the violation
    reads "Nollatuntisopimus: vaatii suostumuksen (reservi tai ohitus perusteluineen)" and the
    hours line reads "Nollatuntisopimus, tällä viikolla 3 h";
  - the seed gets one zero-hour cleaner, Oona Rinne (perus, ikkunat, no qualifications, available
    every day 07:00 to 21:00, one reserve slot on D+5 08:00 to 16:00), so the label is visible.
- **Tapahtumat (`/tyonjohto/tapahtumat`), new:** all audit events, newest first (latest 100),
  time, the Finnish line from `describeEvent`, and the request's site with a link; filter links
  Kaikki, Määräykset (assigned and override), Ohitukset, Hylkäykset, Pyynnöt (created), via
  `?tyyppi=`. `describeEvent` gets "Demodata palautettu" for `demo_reset`.
- **Time range format:** `formatTimeRange(range)` gives "8.00 - 10.30 (2 h 30 min)"; a range
  ending on another Helsinki day shows that day: "22.00 - ti 1.12. 2.00 (4 h)". Durations "2 h",
  "45 min", "2 h 30 min".

## Out of scope
- Both calendars (week "Kalenteri" with hover cards, month "Testikalenteri"): plan 009. Their
  menu items appear only in 009.
- Profile pages for cleaners, sites and customers, messaging (backlog).
- Customer view changes; matching rule changes beyond the zero-hour texts.
- Editing cleaners, contracts or bookings.

## Approach
- **Layout:** a server `layout.tsx` checks the role once and loads the open-request count for the
  badge; `SupervisorNav` is a small client component (`usePathname`) for the active link. Pages
  keep their own `requireRole` (defence in depth, as today).
- **Front page data:** one query for all open requests as `RequestDetail` (the same shape the
  request page uses), plus `getMatchingWorkers()` once; each request is ranked in memory. A pure
  `buildDashboard(details, workers, now)` returns the queue rows (with eligible counts) and the
  summary numbers, so the numbers are unit-testable. At demo scale (4 requests, 10 cleaners) this
  is cheap; rejected: storing counts in the database (stale as soon as anything changes).
- **Today and cleaners:** reuse `getMatchingWorkers()` (it already has every active shift); pure
  `shiftsOn(workers, day)` and `cleanerOverview(worker, now)` (week minutes in the ISO week of
  `now`, over-contract flag, zero-hour flag, today's shifts). Site names for shifts come from a
  small extension of the worker query (`booking:bookings(id, site_id, site:sites(area, name))`).
- **Booking page:** new `getBookingDetail(id)` in `bookings` (booking, site, customer, active
  shift with worker, change requests).
- **Events page:** `getAllEvents(type)` in `assignment` with a pure `EVENT_FILTERS` map
  (filter key to audit actions).
- **Zero-hour texts:** in `matching/explain.ts`, `violationText` for `over_contract` and
  `candidateLines` check `contractMinutes === 0`. No rule changes.
- **Seed:** new migration `20261202000005_zero_hour_cleaner.sql` replaces `seed_demo` with the
  extra cleaner (fixed id `e0000000-...-000000000010`). Hosted: `npx supabase db push --remote`
  then "Palauta demodata" after the merge.
- **Visual style:** follows mockup D: slate side menu, white cards with thin borders, tables with
  hover rows, pills as today. Tailwind classes only, no new dependency.

## Files to touch
- `src/app/tyonjohto/layout.tsx` (new), `page.tsx` (rewritten), `pyynnot/[id]/page.tsx`
  (layout), `varaukset/[id]/page.tsx`, `siivoojat/page.tsx`, `tapahtumat/page.tsx` (new).
- `src/features/supervisor/` (new domain for the shell and dashboard): `components/SupervisorNav.tsx`,
  `components/SummaryCards.tsx`, `components/QueueTable.tsx`, `components/TodayTable.tsx`,
  `dashboard.ts` (`buildDashboard`), `queries.ts` (`getOpenRequestDetails`), `index.ts`.
- `src/features/bookings/`: `format.ts` (`formatTimeRange`, `formatDurationLong`),
  `queries.ts` (`getBookingDetail`), `components/BookingDetails.tsx`, `index.ts`.
- `src/features/cleaners/` (new): `overview.ts` (`cleanerOverview`, `shiftsOn`),
  `components/CleanerTable.tsx`, `index.ts`.
- `src/features/assignment/`: `queries.ts` (worker query adds site name and booking id;
  `getAllEvents`), `events.ts` (`demo_reset` line, `EVENT_FILTERS`), components
  `AllEventsTable.tsx`.
- `src/features/matching/explain.ts` (zero-hour texts).
- `src/features/demo/components/ResetDemoButton.tsx` (styled for the dark menu).
- `supabase/migrations/20261202000005_zero_hour_cleaner.sql`.
- `CLAUDE.md` (domains list: `supervisor`, `cleaners`), `CHANGELOG.md`.

## Acceptance criteria
1. AC1: Every `/tyonjohto/*` page shows the side menu with Jono (badge = number of open
   requests), Siivoojat, Tapahtumat, "Palauta demodata" and "Kirjaudu ulos"; the current
   section has `aria-current="page"` (the request and booking pages count as Jono). Customers
   still cannot reach any of these pages.
2. AC2: `buildDashboard` returns queue rows in `compareQueueItems` order with each request's
   eligible count, and summary numbers: open = rows; short notice = rows with urgency
   `short_notice` or `in_progress`; no fit = `new` rows with 0 eligible; shifts today = active
   shifts starting on the Helsinki day of `now`. Fresh seed: 4, 2, 1, and the seeded count.
3. AC3: The front page shows the four cards and the table (urgency pill with countdown, site,
   customer, what is asked, "Sopivia", "Avaa"); a row with 0 shows it in red; clicking a row
   opens the request page.
4. AC4: `formatTimeRange` gives "8.00 - 10.30 (2 h 30 min)", "13.00 - 16.00 (3 h)",
   "8.00 - 8.45 (45 min)", and for a range ending the next Helsinki day
   "22.00 - ti 1.12. 2.00 (4 h)"; correct across a DST change.
5. AC5: "Tänään" lists today's active shifts sorted by start with the time range, cleaner, site
   and area; cancelled shifts and other days are left out; each row opens the booking page;
   none today shows "Ei vuoroja tänään."
6. AC6: The booking page shows site, address, area, required qualifications, customer, date
   and time range, tasks, status, current cleaner, and every change request on the booking with
   its status label and a link; unknown or malformed id shows "Varausta ei löytynyt".
7. AC7: `cleanerOverview` gives week minutes in the ISO week of `now` (shifts clipped to the
   week, cancelled ones excluded), `overContract` when above a non-zero contract,
   `zeroHour` when the contract is 0, and today's shifts sorted by start.
8. AC8: The Siivoojat page lists all 10 seeded cleaners by name with skill and qualification
   tags, contract ("37,5 h/vko" or "Nollatuntisopimus"), the hours bar and text, orange when over
   contract, and today's shifts linking to booking pages.
9. AC9: For a zero-hour cleaner outside a reserve slot the near-match violation text is
   "Nollatuntisopimus: vaatii suostumuksen (reservi tai ohitus perusteluineen)" (still
   overridable) and the hours line is "Nollatuntisopimus, tällä viikolla N h"; inside a reserve
   slot they are eligible as before. Texts for other cleaners are unchanged.
10. AC10: After a reset the seed has 10 cleaners including Oona Rinne (contract 0, reserve slot
    D+5 08:00 to 16:00); the four scenarios behave exactly as before (existing pgTAP scenario
    tests still pass).
11. AC11: The Tapahtumat page lists events newest first with time, Finnish line and request link;
    each filter shows only its actions; `demo_reset` reads "Demodata palautettu".
12. AC12: The request page keeps all 005 and 006 behaviour (candidates, "i", assign,
    override, reject, confirmations, events) in the new layout.
13. AC13: All new text Finnish, no emojis; links and buttons keyboard usable; tables use
    `<th>` headers; the Playwright smoke test still passes (updated only where the layout moved
    things, listed in the handoff).

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC2 | unit (`buildDashboard`) | in-progress counts as short notice, awaiting_customer not in "no fit", empty queue |
| AC4 | unit (`formatTimeRange`) | over midnight, DST days, exact hours, under an hour |
| AC7 | unit (`cleanerOverview`, `shiftsOn`) | shift across Sunday midnight, cancelled shift, zero contract, no shifts |
| AC9 | unit (`rankCandidates` texts) | zero-hour in and out of reserve, non-zero unchanged |
| AC11 | unit (`EVENT_FILTERS`, `describeEvent`) | unknown filter falls back to all |
| AC10 | pgTAP: existing 05 scenario tests; one new check for the zero-hour cleaner | |
| AC1, AC3, AC5, AC6, AC8, AC12 | manual at the checkpoint + E2E smoke test | customer opening `/tyonjohto/siivoojat`, unknown booking id |
| AC13 | review + E2E | |

## Risks & open questions
- The smoke test clicks through the old front page; it needs small updates for the new layout
  (done by the test session, listed in the handoff).
- The new seed migration must be pushed to the hosted project after the merge
  (`npx supabase db push --remote`, then "Palauta demodata").
- Ranking every open request on each front page load is fine at demo scale; noted for KUVAUS.
- Removing the day timeline from the front page leaves no day navigation until 009; the
  booking and Siivoojat pages cover "who works today" meanwhile.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- `WorkerShift` got an optional `siteName` (display only, matching never reads it); `toWorkerData` sets it only when the row has a site name, so existing mapping tests are unchanged.
- `getRequestDetail`'s row mapping became `toRequestDetail`, shared with the new `getOpenRequestDetails()`; `countOpenRequests()` feeds the menu badge. `getDashboard(now)` lives in `features/supervisor/queries.ts`.
- `RequestDetails` no longer shows the urgency and status badges (the page header shows them now) and takes only `detail`.
- `ResetDemoButton` takes `appearance: 'button' | 'menu'` for the dark side menu. `StatusBadge` and `UrgencyBadge` are exported from `change-requests`.
- The queue table keeps the link name "Avaa pyyntö: <kohde>" on the "Avaa" link, so the smoke test passes without changes. Rows are not whole-row links (a nested link inside a clickable row is awkward for keyboard users); the site's "Avaa" link opens the request.
- The new dev routes needed a dev server restart to appear (Turbopack did not pick up new route folders); no code change.
- Checkpoint tweak (user): qualification tags show short names ("rokotussuoja", "hygieniapassi"); the extra text ("asiakkaan vaatimus", "tartuntatautilaki 48 §") appears on hover or keyboard focus and is read by screen readers. New `QUALIFICATION_SHORT_LABELS` and `QUALIFICATION_HINTS` in `matching/qualifications.ts` and a generic `HintTag` in `shared/ui`, used on the Siivoojat, booking and request pages. The matching explanations (near-match texts) keep the full `QUALIFICATION_LABELS`, so their tests are unchanged.
- Checkpoint tweak (user): the hint tags have no underline; the hint still shows on hover and focus.
- Checkpoint tweak (user): the shift list on Jono has day navigation ("‹ Edellinen päivä", "Tänään", "Seuraava päivä ›", `?paiva=yyyy-MM-dd`, invalid value means today). The heading reads "Tänään, ke 2.12.2026" or "Vuorot, to 3.12.2026". The summary card "Vuoroja tänään" always counts today. `getDashboard(now, day)` returns `dayShifts`; `TodayTable` takes `isToday` for the empty text ("Ei vuoroja tänä päivänä."). AC5 now covers any chosen day.
- The CLAUDE.md writing rule was changed with the user (2026-12-02): dashes are allowed again; time ranges use "8.00 - 10.30".

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->
**Lighter process (deadline):** unit tests for the pure functions below and one pgTAP check for
the zero-hour cleaner; mutation checks only for `buildDashboard`, `formatTimeRange`,
`cleanerOverview` and the zero-hour texts. Pages were checked by hand; the existing smoke test
passes unchanged. Extending the smoke test with one look at the Siivoojat page is welcome but
optional.

**How to run:** `npm run db:start`, `npm run db:reset`, `npm run dev`, log in with the
"Työvuorosuunnittelija" button. `npm run db:test`, `npm run test:e2e` (app running).

**Pure functions**
- `@/features/supervisor`: `buildDashboard(details: RequestDetail[], workers: WorkerData[], now)`
  returns `{ rows: DashboardRow[] (queue order, each with eligibleCount), summary: { open,
  shortNotice, noFit, shiftsToday } }`. shortNotice = urgency not `advance`; noFit = status
  `new` and 0 eligible; shiftsToday = active shifts starting on the Helsinki day of `now`.
- `@/features/cleaners`: `cleanerOverview(worker, now)` returns `{ id, name, skills,
  qualifications, contractMinutesPerWeek, weekMinutes (clipped to the ISO week of now),
  overContract (contract > 0 and over it), zeroHour (contract 0), today (shifts starting today,
  sorted) }`; `shiftsOn(workers, day)` returns shifts starting on that Helsinki day with
  `workerId` and `workerName`, sorted by start then name.
- `@/features/bookings`: `formatTimeRange(range)` ('8.00 - 10.30 (2 h 30 min)', other end day:
  '22.00 - ti 1.12. 2.00 (4 h)'), `formatDurationLong(minutes)` ('2 h 30 min', '2 h',
  '45 min'), `formatHelsinkiDate(date)` ('ke 2.12.2026').
- `@/features/assignment`: `EVENT_FILTERS` (kaikki, maaraykset, ohitukset, hylkaykset, pyynnot,
  each `{ label, actions }`), `eventFilterKey(value)` (unknown means 'kaikki'),
  `describeEvent` now also maps `demo_reset` to 'Demodata palautettu'.
- `@/features/matching` (through `rankCandidates`): a cleaner with contract 0 outside a reserve
  slot gets the violation text 'Nollatuntisopimus: vaatii suostumuksen (reservi tai ohitus
  perusteluineen)' (overridable) and the line 'Nollatuntisopimus, tällä viikolla N h'; non-zero
  contracts unchanged. `QUALIFICATION_SHORT_LABELS`, `QUALIFICATION_HINTS`.

**Database:** migration `20261202000005_zero_hour_cleaner.sql` replaces `seed_demo`: 10 cleaners,
Oona Rinne (`e0000000-0000-4000-8000-000000000010`, skills perus and ikkunat, no
qualifications, contract 0, available 07:00 to 21:00 every day, reserve slot D+5 08:00 to 16:00).

**Routes (checked by hand):** `/tyonjohto` (summary, queue table with links named "Avaa pyyntö:
<kohde>", shift list with `?paiva=`), `/tyonjohto/pyynnot/[id]`, `/tyonjohto/varaukset/[id]`
("Varausta ei löytynyt" for unknown ids), `/tyonjohto/siivoojat`, `/tyonjohto/tapahtumat`
(`?tyyppi=`). Side menu with `aria-current="page"`.

**Existing tests changed:** none.

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->

## Fix log
<!-- /fix: each finding and how it was resolved. -->
