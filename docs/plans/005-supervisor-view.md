# 005: Supervisor view

**Status:** Approved <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/005-supervisor-view


## Goal
The supervisor sees open change requests in urgency order, a per-cleaner day timeline, and for
each request the cleaners ranked with Finnish explanations (plus read-only near-matches when
nobody fits). They assign a cleaner in one click through `assign_shift`, get a friendly message
on a conflict, and can restore the demo data.

## Scope
- `/tyonjohto`:
  - **Queue** of open requests (`new`, `awaiting_customer`), urgency computed at read time
    (`computeUrgency`), ordered by `compareQueueItems`. Each item: urgency label, status label,
    customer, site, current booking time, what was asked (`describeRequest`), filed time, link
    "Avaa" to the detail page.
  - **Day timeline** for `?paiva=yyyy-MM-dd` (default today, Helsinki), links "Edellinen päivä",
    "Tänään", "Seuraava päivä". One row per cleaner: active shifts (site, start, duration),
    reserve slots ("Reservissä") and absences ("Poissa: <syy>").
  - **"Palauta demodata"** button with a browser confirm, calls `reset_demo()`.
  - Banners from query params: assigned, reset done, reset failed.
- `/tyonjohto/pyynnot/[id]`:
  - Request details: customer, site, address, required qualifications, current booking (time,
    tasks, current cleaner), what was asked, customer note, urgency, status.
  - The timeline for the day of the new start, with the requested range highlighted and the
    booking's current shift marked.
  - **Ranked candidates** (`rankCandidates`): rank, name, score, week hours, explanation lines,
    and a "Valitse" button per candidate.
  - **Near-matches, read-only:** name, violation texts and explanation lines, no buttons.
    When there are no eligible candidates the page says "Kukaan siivooja ei täytä kaikkia
    ehtoja."
  - Buttons only when the request is `new` and the booking has not started. Otherwise a
    read-only note (already handled, awaiting the customer, or started).
- Server Action `assignWorker`: re-checks role, reloads data and re-ranks, refuses a cleaner who
  is no longer eligible, then calls `assign_shift(request, worker)`; maps every outcome to a
  Finnish message.
- Server Action `resetDemo`: calls `reset_demo()`.

## Out of scope
- Override with a reason, proposing 3 slots, rejecting, and the customer's slot pick (006).
  `assign_shift` is called without `p_override_reason` here.
- Audit log display (006 lists it with the exception actions).
- Handling started bookings (in-progress split is a stretch goal): shown, never assignable.
- A history list of decided requests; editing workers, availability or bookings.
- Any DB migration or new dependency: the tables, RLS (supervisor reads everything) and RPCs
  from 002 are enough.

## Approach
**Data loading** (as the logged-in supervisor, RLS applies, no service role):
- `change-requests/queries.ts` `getSupervisorQueue()`: open requests with
  `booking:bookings(during, site:sites(name, customer:customers(name)))`. A pure
  `buildQueue(rows, now)` computes urgency and the affected start
  (`min(original start, requested start)`) and sorts with `compareQueueItems`.
- `change-requests/queries.ts` `getRequestDetail(id)`: one request with its booking, site
  (id, name, address, area, required_qualifications, customer name) and the booking's active
  shift with the worker name. Null for an unknown or malformed id.
- `assignment/queries.ts` `getMatchingWorkers()`: all workers with `worker_availability`,
  `reserve_slots`, `absences` and active `shifts` (with the booking's site id and area) in one
  nested select. A pure `toWorkerData(row)` maps rows to `WorkerData`. Loading all shifts is
  fine at demo scale (9 cleaners) and keeps past shifts for "kohde tuttu"; a real system would
  filter by date (noted in KUVAUS later).
- `assignment/context.ts` pure `buildMatchRequest(detail, now)`: uses `resolveRequestedRange`,
  `resolveRequestedTasks` and `computeUrgency` from matching, so the page, the action and the
  RPC use the same rule for the new range.
- `bookings/queries.ts` `getDayTimeline(day)`: workers plus shifts, reserve slots and absences
  overlapping the Helsinki day (`.overlaps('during', range)`).

**Timeline.** Pure `timelineLayout(items, day)` in `bookings/timeline.ts`: window 06:00 to
23:00 Helsinki (covers seeded shifts that start up to 17:00 and run 5 h), each item clipped to
the window and given `leftPercent`/`widthPercent`; items outside the window are dropped. Window
bounds come from `helsinkiLocal`, so DST days are correct. The component renders a list per
cleaner; blocks are absolutely positioned but carry their text ("Ravintola Esimerkki,
klo 9.00, 3 h"), so screen readers and narrow screens still get the content. Shifts, reserve
slots and absences have distinct styles plus a text label (not colour only). Rejected: a
calendar library (new dependency for one static view).

**Assigning.** `AssignButton` (client) is a form with a hidden worker id, `useFormStatus` to
disable it while pending (no double submit). `assignWorker(requestId, formData)`:
1. `requireRole('supervisor')`; validate both ids as uuids (zod).
2. Load the detail and workers, `rankCandidates`; if the worker is not in `eligible`, stop with
   `not_eligible` (the RPC trusts the caller on hard constraints, so the server must re-check,
   not the browser).
3. `supabase.rpc('assign_shift', { p_request_id, p_worker_id })`.
4. Success: `redirect('/tyonjohto?maaratty=1')`. Failure: `redirect` back to the detail page with
   `?virhe=<code>`; the page renders fresh candidates and the message.
Pure `assignErrorMessage(code)`:
- `conflict`: "Siivooja ehdittiin varata toiseen työhön. Ehdokkaat on päivitetty."
- `not_eligible`: "Siivooja ei enää täytä kaikkia ehtoja. Ehdokkaat on päivitetty."
- `request_not_open`: "Pyyntö on jo käsitelty."
- `booking_not_open`: "Siivous on jo alkanut tai varaus on peruttu."
- `request_not_found`, `worker_not_found`: "Pyyntöä tai siivoojaa ei löytynyt."
- anything else: "Määräys epäonnistui. Yritä uudelleen."
Pure `assignBlockReason(detail, now)` decides whether buttons show: not `new` (status text),
booking cancelled, or started.

**Reset.** `features/demo/`: `resetDemo` action (`requireRole`, `rpc('reset_demo')`, redirect
`/tyonjohto?palautettu=1`, on error `?virhe=palautus`). `ResetDemoButton` (client) asks
`window.confirm('Palautetaanko demodata? Kaikki tehdyt muutokset poistetaan.')` before submitting.

**Pages** stay thin: read params, call queries, render feature components. `main` is widened to
`max-w-6xl` on supervisor pages for the timeline. Before writing Next code, read
`node_modules/next/dist/docs/` for dynamic route `params` (a Promise in Next 16), `searchParams`,
`redirect` from Server Actions and `useFormStatus`.

## Files to touch
- `src/app/tyonjohto/page.tsx`: queue, timeline, reset button, banners (replaces placeholder).
- `src/app/tyonjohto/pyynnot/[id]/page.tsx`: new detail page.
- `src/features/change-requests/`: `queries.ts` (`getSupervisorQueue`, `getRequestDetail`),
  `queue.ts` (`buildQueue`), `types.ts` (`SupervisorQueueItem`, `RequestDetail`),
  `components/RequestQueue.tsx`, `components/RequestDetails.tsx`, `index.ts`.
- `src/features/assignment/` (new): `queries.ts` (`getMatchingWorkers`), `context.ts`
  (`toWorkerData`, `buildMatchRequest`), `rules.ts` (`assignErrorMessage`,
  `assignBlockReason`), `actions.ts` (`assignWorker`), `components/CandidateList.tsx`,
  `components/NearMatchList.tsx`, `components/AssignButton.tsx`, `index.ts`.
- `src/features/bookings/`: `queries.ts` (`getDayTimeline`), `timeline.ts`
  (`timelineLayout`, window constants), `components/DayTimeline.tsx`, `index.ts`.
- `src/features/demo/` (new): `actions.ts`, `components/ResetDemoButton.tsx`, `index.ts`.
- `src/shared/time/helsinki.ts` + `index.ts`: `parseHelsinkiDateParam('yyyy-MM-dd')` (invalid
  falls back to today) if not covered by `helsinkiDateTimeFromInput`.
- `CHANGELOG.md`.

## Acceptance criteria
1. AC1: After a fresh `db:reset`, `/tyonjohto` lists the 4 seeded open requests in this order:
   short notice first (scenarios 2 and 3, earliest affected start first; when the seed moves
   both to 08:00 the next morning they tie and either order is fine), then advance
   (scenario 4 at D+2, then scenario 1 at D+3). Each shows its urgency label
   ("Lyhyt varoitusaika" / "Ennakkoon"), status label, customer, site, current booking time,
   what was asked, and a link to `/tyonjohto/pyynnot/<id>`. Next to the urgency label a live
   countdown to the affected start, for example "Lyhyt varoitusaika, alkaa 17 h 30 min
   kuluttua" (updates every 30 s; after the start "alkoi ... sitten").
2. AC2: `buildQueue` keeps only `new` and `awaiting_customer`, computes urgency from
   `min(original start, requested start) - now` at call time (a request filed as advance shows
   as short notice once under 24 h remain; started shows "Käynnissä" first), and orders with
   `compareQueueItems`. An empty queue shows "Ei avoimia muutospyyntöjä."
3. AC3: The timeline on `/tyonjohto` shows every cleaner as a row for the selected Helsinki day
   (default today); `?paiva=` with a valid date shows that day, an invalid value shows today; the
   day links move one day back or forward. Shifts show site name, start clock and duration;
   reserve slots show "Reservissä"; absences show "Poissa: <syy>".
4. AC4: `timelineLayout` returns positions inside the 06:00 to 23:00 Helsinki window, clips items
   that cross a window edge, drops items fully outside, and is correct on both DST change days
   (the window is 17 h of wall clock either way).
5. AC5: The detail page shows customer, site, address, required qualifications (Finnish labels),
   current time, tasks and cleaner, what was asked, the note, urgency and status. An unknown or
   malformed id shows "Pyyntöä ei löytynyt" with a link back to `/tyonjohto`.
6. AC6: The detail page timeline shows the day of the new start with the requested range
   highlighted and labelled "Pyydetty aika", and the booking's current shift marked.
7. AC7: Ranked candidates match `rankCandidates` for the request: scenario 1 lists Aino first;
   scenario 2 lists Sanna (current cleaner) first; scenario 3 lists Laura first with the reserve
   and extra-work explanation and Timo as a near-match with the travel buffer text; scenario 4
   has no candidates, shows "Kukaan siivooja ei täytä kaikkia ehtoja." and lists Elina and Pekka
   among the near-matches with their violation texts. Near-matches never have buttons.
8. AC8: `toWorkerData` maps rows to `WorkerData`: drops cancelled shifts, keeps past shifts,
   carries site id and area per shift, parses ranges, keeps only known skills and
   qualifications. `buildMatchRequest` gives the same new range as `assign_shift` (requested
   start or old start, requested or old duration), requested or old tasks, current worker id
   from the active shift (null if none) and read-time urgency.
9. AC9: Clicking "Valitse" for an eligible cleaner approves the request: the booking moves to
   the new range/tasks, the cleaner has the new active shift, the old shift is cancelled, and the
   app lands on the request's own page (`?maaratty=1&aiempi=<previous worker id>`) with a
   confirmation panel "Pyyntö hyväksytty ja siivooja määrätty": assigned cleaner, site and
   customer, new time, tasks, "Aiemman siivoojan (<nimi>) vuoro peruttiin." or "Sama siivooja
   jatkaa, vuoro päivitettiin uuteen aikaan.", that the customer sees "Hyväksytty", and a link
   back to the queue. The request is gone from the queue and the customer view shows
   "Hyväksytty".
10. AC10: `assignWorker` refuses a non-supervisor (requireRole), invalid ids, and a worker who is
    not eligible after re-ranking (no RPC call), returning to the detail page with the
    `not_eligible` message.
11. AC11: `assignErrorMessage` maps each code listed in Approach to its message and unknown or
    missing codes to the generic message; the detail page shows it in an error banner above
    freshly ranked candidates.
12. AC12: `assignBlockReason` returns null only for a `new` request on a scheduled booking that
    has not started; otherwise a Finnish reason ("Pyyntö on jo käsitelty", "Odottaa asiakkaan
    valintaa", "Siivous on jo alkanut", "Varaus on peruttu"), and the page shows it instead of
    buttons.
13. AC13: "Palauta demodata" asks for confirmation; on OK it calls `reset_demo()`, lands on
    `/tyonjohto` with "Demodata palautettu.", and the 4 seeded requests are back; on Cancel
    nothing happens. A failure shows "Demodatan palautus epäonnistui."
14. AC14: A customer cannot reach `/tyonjohto/pyynnot/<id>` (redirected by the proxy and by
    `requireRole`), and no customer page shows any cleaner data.
15. AC15: All UI text Finnish, no emojis or em/en dashes; buttons and links keyboard usable with
    accessible names (for example "Valitse Aino Laine"); timeline content readable as text.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1, AC3, AC5, AC6, AC9, AC13, AC14 | manual at the checkpoint on a fresh `db:reset`; Playwright stays optional in 007 | scenario times move with `now()` |
| AC2 | unit (`buildQueue`) | exactly 24 h left, requested start earlier than original, started booking, closed statuses filtered out, ties on affected start |
| AC4 | unit (`timelineLayout`) | item crossing 06:00 and 23:00, item fully before or after, zero items, DST spring and autumn days |
| AC7 | unit: `rankCandidates` on `toWorkerData` output built from seed-shaped rows; manual for the rendered lists | scenario 3 reserve explanation, scenario 4 empty eligible |
| AC8 | unit (`toWorkerData`, `buildMatchRequest`) | no active shift, cancelled shift ignored, unknown skill value, scope request with only tasks, move with only start |
| AC10 | unit where possible (id validation, eligibility gate as a pure helper); manual for the role guard | worker id not in the list, malformed uuid |
| AC11, AC12 | unit | every code, null code, `awaiting_customer`, cancelled booking, start exactly now |
| AC15 | review | |
| DB side | existing pgTAP tests already cover `assign_shift` conflict, `reset_demo` role check and RLS; no new pgTAP needed | |

## Risks & open questions
- A true double-booking race (two supervisors in the same second) is hard to reproduce by hand:
  the re-rank usually catches it first with `not_eligible`. The `conflict` path is covered by
  the pgTAP test and the unit-tested message mapping; at the checkpoint it can be shown with two
  tabs on requests that would put one cleaner on overlapping times.
- `reset_demo()` re-creates the demo users and passwords. The supervisor's session should
  survive (same user id), but this must be checked at the checkpoint; if the session drops, the
  action redirects to `/kirjaudu` and this is noted under Deviations.
- Embedded selects with filters on nested tables (`shifts.status = active`) and the `overlaps`
  range filter in PostgREST: verify the generated types accept them; fall back to filtering
  in TypeScript if not.
- Seeded scenario order in AC1 depends on `now()`; AC1 refers to a fresh reset.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- `AppHeader` got an optional `wide` prop so the header lines up with the wider (`max-w-6xl`) supervisor pages. Customer pages are unchanged.
- The status pill was moved from `ChangeRequestList` into `change-requests/components/StatusBadge.tsx` (reused by the queue and detail page), plus a new `UrgencyBadge.tsx`. Same classes and labels as before.
- Small pure helpers not named in "Files to touch", all in `assignment/rules.ts`: `parseAssignInput` (zod uuid check), `isEligibleWorker` (the server-side gate), `parseAssignResult` (RPC JSON to a typed result), `requestDetailPath`, `ASSIGNED_PATH`, `ASSIGN_MESSAGES`, `ASSIGN_BLOCK_REASONS`. Constants live there because a `'use server'` file may only export async functions.
- `assignErrorMessage` also maps `invalid` (malformed ids from the action) to "Pyyntöä tai siivoojaa ei löytynyt.".
- `shared/time` got `helsinkiDayFromParam(value, fallback)` (the plan named it `parseHelsinkiDateParam`); it reuses `helsinkiDateTimeFromInput` with noon as the anchor.
- Timeline helpers exported from `bookings/timeline.ts`: `timelineWindow`, `positionInWindow` (used for the highlight band), `timelineItemLabel`, `formatClockAndLength`.
- The detail page loads and ranks cleaners only while the request is open (`new` or `awaiting_customer`); for a decided request it shows the details, the timeline and the block reason only.
- Risk check: after "Palauta demodata" the supervisor stays logged in (verified in the browser).
- Checkpoint tweak (user): a live countdown next to the urgency label in the queue and on the detail page ("alkaa 17 h 30 min kuluttua"). New `formatTimeUntil(target, now)` in `shared/time`, `Countdown` client component in `shared/ui` (ticks every 30 s), `affectedStartOf` exported from `change-requests/queue.ts`. AC1 updated.
- Checkpoint tweak (user): after "Valitse" the app shows a confirmation view on the request page instead of a banner on the queue. `assignedPath(requestId, previousWorkerId)` replaces `ASSIGNED_PATH`; new `getWorkerName(id)` query and `AssignmentConfirmation` component in `assignment`. AC9 updated. The queue no longer reads `?maaratty`.
- Checkpoint requests outside this plan (home cleaning customers, invites to cleaners, timeline block details) are recorded in `docs/BACKLOG.md`.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->
**Lighter process agreed with the user (deadline tomorrow):** unit tests for the pure functions
below, mutation checks only for the core logic (`buildQueue`, `timelineLayout`/`positionInWindow`,
`assignBlockReason`, `isEligibleWorker`, `toWorkerData`, `buildMatchRequest`). Pages and actions are
checked by hand (done at the checkpoint); a Playwright smoke test comes in a later plan.

**How to run:** `npm run db:start` (Docker), `npm run db:reset`, `npm run dev`, log in at
`/kirjaudu` with the "Työnjohtaja" demo button.

**Routes**
- `/tyonjohto`: queue, day timeline (`?paiva=yyyy-MM-dd`), "Palauta demodata". Query params:
  `palautettu=1` (success banner "Demodata palautettu."), `virhe=palautus` (error banner).
- `/tyonjohto/pyynnot/[id]`: request detail, timeline of the new day, candidates, near-matches.
  Query params: `virhe=<code>` (error banner from `assignErrorMessage`), `maaratty=1&aiempi=<worker
  id>` (confirmation panel, shown only when the request is `approved`).

**Pure functions (unit-testable)**
- `@/features/change-requests`: `buildQueue(requests: QueueRequest[], now)`,
  `affectedStartOf(bookingStart, requestedStart)`.
- `@/features/assignment`: `toWorkerData(row: WorkerRow)`, `buildMatchRequest(detail: RequestDetail,
  now)`, `assignErrorMessage(code)`, `assignBlockReason(detail, now)`, `parseAssignInput(requestId,
  workerId)`, `isEligibleWorker(ranking, workerId)`, `parseAssignResult(data)`,
  `requestDetailPath(id)`, `assignedPath(requestId, previousWorkerId)`; constants
  `ASSIGN_MESSAGES`, `ASSIGN_BLOCK_REASONS`.
- `@/features/bookings`: `timelineWindow(day)`, `positionInWindow(range, window)`,
  `timelineLayout(items, day)`, `timelineItemLabel(item)`, `formatClockAndLength(range)`;
  constants `TIMELINE_START` ('06:00'), `TIMELINE_END` ('23:00'); types `TimelineItem`,
  `TimelineRow`, `PositionedItem`.
- `@/shared/time`: `helsinkiDayFromParam(value, fallback)`, `formatTimeUntil(target, now)`.

**Server code (not unit-tested; checked by hand)**
- Queries: `getSupervisorQueue(now)`, `getRequestDetail(id)` (change-requests),
  `getMatchingWorkers()`, `getWorkerName(id)` (assignment), `getDayTimeline(day)` (bookings).
- Actions: `assignWorker(requestId, formData)` (assignment), `resetDemo()` (demo).
- Components: `RequestQueue`, `RequestDetails`, `StatusBadge`, `UrgencyBadge` (change-requests);
  `CandidateList`, `NearMatchList`, `AssignButton`, `AssignmentConfirmation` (assignment);
  `DayTimeline` (bookings); `ResetDemoButton` (demo); `Countdown` (shared/ui).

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
