# 013: Propose times, the regular cleaner's free times, skipping a visit, changing the regular cleaner

**Status:** Done <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/013-regular-visit-requests

## Goal
When the regular cleaner (vakiosiivooja) cannot do the requested time, the supervisor sees the
regular cleaner's nearest free times and proposes up to 3 times to the customer, who picks one
and is assigned at once. Households see their own regular cleaner's first name, can ask to skip
one regular visit, and the supervisor can hand a regular visit to another cleaner from a given
date. Backlog "Regular cleaner per site", point 3, skipping single dates and the open questions.
Point 4 (Lisäsiivous) is plan 014 and point 5 (travel-aware suggestions) plan 015.

## Decisions taken with the user (2026-12-03)
- **Privacy:** a customer sees **only the first name** of **their own** regular cleaner. The
  rule "customers never see cleaner data" otherwise stays: no table with cleaner data becomes
  readable to customers; they get the first name through a `security definer` function.
- **Per site:** the regular cleaner is per site, as built in 012 (a household has one home).
- **Cleaner leaves or goes on long leave:** the supervisor reassigns the regular visit to a new
  cleaner **from a date**; the future visits move in one transaction.
- **Skipping a date:** the **customer requests** it, the **supervisor approves** or rejects with
  a reason.
- **Split:** this plan (point 3 + skip + reassign), then 014 Lisäsiivous, then 015
  travel-aware suggestions.

## Scope
### A. Propose times (the flow left out of 006), with the regular cleaner's free times
- On the supervisor request page, for a move or scope request with status `new` that can be
  assigned (no block reason), a section **"Ehdota asiakkaalle aikoja"**:
  - when the site has a regular cleaner: **"Vakiosiivoojan <name> vapaat ajat"**, the 3 nearest
    slots (same rules as `findAlternativeSlots`: 30 min grid, 7.00 - 21.00, 3 days either side,
    at least 2 h from now, same duration) where **the regular cleaner** passes every hard
    constraint; "Ei vapaita aikoja lähipäivinä" when none;
  - **"Muut vapaat ajat"**: today's `findAlternativeSlots` result (slot and its best cleaner by
    name), leaving out starts already in the first list;
  - each slot is a checkbox; the supervisor ticks 1 to 3 and presses **"Ehdota asiakkaalle"**.
- The server action recomputes both lists on fresh data and accepts only ticked slots that are
  still in them, each with the cleaner it was computed for (the regular cleaner for the first
  list, the best cleaner for the second). Then the request is `awaiting_customer`, the slots are
  stored, and the audit log gets `proposed` with the times and cleaners.
- The customer's request list shows, for an `awaiting_customer` request, **"Valitse uusi aika"**
  with one button per slot (for example "ti 15.12. klo 9.00 - 12.00"), and next to a regular
  cleaner's slot "Vakiosiivoojasi Maija". A button **"Mikään ajoista ei sovi"** sends the request
  back to the supervisor.
- **Picking a slot** assigns the slot's cleaner in one transaction (booking moved to the slot,
  old shift cancelled, new shift, request `approved`, audit `slot_chosen`) and shows
  "Uusi aika vahvistettu". If the cleaner was taken meanwhile (overlap) or is now absent, the
  request goes back to `new`, the audit log gets `assign_conflict` with the note "asiakkaan
  valitsema aika ei enää vapaa", and the customer sees "Valitsemasi aika ehdittiin varata.
  Työnjohto ehdottaa uusia aikoja."
- **"Mikään ajoista ei sovi"** sets the request back to `new`, removes the offers and logs
  `slots_declined`; the supervisor sees it in the queue again.
- The supervisor's request page shows the offered times while the request is
  `awaiting_customer`; the reject form stays available as today.

### B. The customer sees their regular cleaner's first name
- Kohteet (customer page): a home with a regular visit shows "Vakiosiivooja: Maija".
- The slot offers say "Vakiosiivoojasi Maija" next to the regular cleaner's slots (A).
- Nowhere else: the booking list does not name anyone, because a single visit may have been
  given to another cleaner, and the customer must not learn who.

### C. Skipping one regular visit (customer request, supervisor decision)
- The customer change form offers a third choice **"Jätä tämä käynti väliin"** only for a
  booking generated from a regular visit (`regular_visit_id` set). It has no other fields (the
  note is optional).
- New request kind `skip`. The database accepts it only for a regular-visit booking (the
  insert trigger); the usual RLS rules still apply (own booking, scheduled, not started, one open
  request).
- Supervisor queue and request page show it as **"Jätä käynti väliin"**. The request page has no
  candidate ranking for it, only **"Hyväksy väliin jättäminen"** and the reject form.
- Approving cancels the booking and its active shift, sets the request `approved` and logs
  `skip_approved`. The customer sees the request "Hyväksytty"; the booking leaves "Tulevat
  siivoukset" (cancelled bookings are already hidden there).

### D. Changing a regular visit's cleaner from a date
- Supervisor booking page, for a booking generated from a regular visit: a form
  **"Vaihda vakiosiivooja"** with the new cleaner (select, every cleaner except the current
  regular cleaner) and **"Alkaen"** (date, default today, not in the past).
- The server action checks every scheduled, not started booking of that visit on or after the
  date with the matching logic: the new cleaner must pass every hard constraint for it. In one
  RPC call the regular visit's cleaner changes, and those bookings move to the new cleaner (old
  shift cancelled, new shift). Bookings the new cleaner cannot take keep their current shift.
  If no booking can move, the change is refused and nothing changes: "Uusi siivooja ei sovi
  yhteenkään tulevaan käyntiin, joten vakiosiivooja pysyy ennallaan." (decided at the
  checkpoint, so the agreement never names a cleaner who does none of the visits).
- The page then shows "Vakiosiivooja vaihdettu: <name>. Siirretty <n> käyntiä." and, if any
  were kept, "Ennallaan: <date> (<reason>)" for each, for example "Ennallaan: ti 22.12.
  (Poissa: loma)". The audit log gets `regular_visit_reassigned` (visit, old and new cleaner,
  date, moved and kept bookings), shown on Tapahtumat.
- 012's rule then automatically ranks the new cleaner first, and the customer sees the new
  first name.

## Out of scope
- Lisäsiivous requests (014), travel-aware suggestions (015).
- A skip table and regenerating future visits: bookings are only generated by `seed_demo`, so
  the cancelled booking is the record of the skip (see Approach).
- Assigning a booking with no request (for the visits left "Ennallaan" in D): they keep their
  shift; the supervisor can handle them later. Recorded in the backlog.
- Creating, editing (time, weekday, recurrence) or ending regular visits.
- Cancellation requests for one-off bookings (own backlog entry), customer-side notice periods.
- Re-checking availability and hours when the customer picks a slot (only overlap and
  absence are re-checked in the database; see Risks).
- Notifications (email, SMS).

## Approach
**One migration** `supabase/migrations/20261203000003_regular_visit_requests.sql`:
- `change_requests.kind` allows `skip`; `change_requests_kind_fields` gets
  `or (kind = 'skip' and requested_start is null and requested_duration_minutes is null and
  requested_tasks is null)`. `change_requests_before_insert()` rejects `skip` when the booking has
  no `regular_visit_id` (errcode `23514`, only for the booking's own customer, as the task check).
- `audit_log.action` also allows `slots_declined`, `skip_approved`, `regular_visit_reassigned`.
- New table `slot_offers(id, request_id references change_requests on delete cascade, during
  tstzrange, worker_id references workers, is_regular boolean)`: RLS select supervisor only,
  writes only through the RPCs. The worker never reaches the customer.
- `change_requests.proposed_slots` (from 002, never used) is dropped: `slot_offers` is the one
  place the offers live.
- RPCs (`security definer`, `search_path = ''`, `{ok, error}` results like `assign_shift`,
  execute revoked from `public, anon`, granted to `authenticated`):
  - `propose_slots(p_request_id, p_slots jsonb)` supervisor only; request `new`, kind `move` or
    `scope`, booking open; 1 to 3 slots `{start, end, worker_id, is_regular}` in the future and
    distinct; inserts offers, status `awaiting_customer`, audit `proposed`.
  - `choose_slot(p_request_id, p_start)` customer only, own request, status `awaiting_customer`,
    `p_start` one of its offers, start in the future, booking scheduled and not started. If the
    worker has an absence overlapping the slot, or the shift insert hits the exclusion
    constraint (`23P01`), the request goes back to `new` (offers deleted) with audit
    `assign_conflict` and `error = 'slot_taken'`. Otherwise the same writes as `assign_shift`
    with the slot range, and audit `slot_chosen`. It has its own body rather than refactoring
    `assign_shift`, so the existing, tested RPC does not change.
  - `decline_slots(p_request_id)` customer only, own `awaiting_customer` request: offers
    deleted, status `new`, audit `slots_declined`.
  - `approve_skip(p_request_id)` supervisor only, request `new` and kind `skip`, booking
    scheduled and not started: booking and active shift `cancelled`, request `approved`, audit
    `skip_approved`.
  - `reassign_regular_visit(p_visit_id, p_worker_id, p_from date, p_booking_ids uuid[])`
    supervisor only: updates `regular_visits.worker_id`; for each id in `p_booking_ids` that
    belongs to the visit, is scheduled, not started and on or after `p_from`, cancels the active
    shift and inserts the new one; a booking that hits `23P01` keeps its old shift and is
    reported as kept (savepoint per booking). If nothing moved it returns `nothing_movable`
    and changes nothing (no `worker_id` update, no audit). Returns moved and kept ids; audit
    `regular_visit_reassigned` with `request_id` null.
- Customer read functions (`security definer`, own data only):
  `my_slot_offers()` returns `(request_id, during, regular_first_name)` for the caller's
  `awaiting_customer` requests, the name only when `is_regular`; `my_regular_cleaners()` returns
  `(site_id, first_name)` for the caller's sites, using 012's per-site rule (earliest
  `starts_on`, then lowest id). First name = the part of `workers.name` before the first space.

**Pure TypeScript.**
- `features/matching/alternatives.ts`: `findWorkerSlots(request, workers, workerId)`: the same
  search as `findAlternativeSlots`, keeping a slot only when that worker is eligible
  (`bestWorkerId` is that worker). Shares the candidate grid with `findAlternativeSlots`, which
  is unchanged.
- `features/assignment`: `proposalOptions(request, workers, regularCleaner)` builds the two
  lists for the page and the action (regular first, others without duplicate starts);
  `pickOfferedSlots(options, tickedStarts)` validates 1 to 3 ticked starts against them;
  `planReassignment(bookings, visitSite, workerId, workers, now)` returns `{ move: bookingId[],
  keep: { bookingId, start, reason }[] }`, where `reason` is the first violation text from
  `rankCandidates` for that cleaner.
- `features/change-requests`: schema and form get kind `skip` (only when the booking is a
  regular visit), labels "Jätä käynti väliin" (supervisor) and "Käynnin väliin jättäminen"
  (customer `describeRequest`); customer actions `chooseSlot`, `declineSlots`.
- First names come only from the SQL functions; no TypeScript code derives them for customers.

Rejected:
- **A `regular_visit_skips` table** (backlog idea): useful only if the generator runs again for
  new weeks, which it does not (only `seed_demo` calls it, after deleting everything). The
  cancelled booking already records the skip and keeps the history. Add the table when a rolling
  generator exists.
- **Storing the worker in `change_requests`** (one column per slot): customers can read their
  requests, so the worker would leak; a separate supervisor-only table is the simple safe way.
- **Choosing the best cleaner again when the customer picks** (PROJECT-PLAN decision 3): the
  customer's session cannot read cleaner data, and the supervisor already chose the cleaner per
  slot when proposing; re-ranking would need matching in SQL. The RPC still re-checks the two
  things that can change quickly (another shift, an absence).
- **Reassigning by changing only `regular_visits.worker_id`:** the existing future shifts would
  still name the old cleaner.

## Files to touch
- `supabase/migrations/20261203000003_regular_visit_requests.sql` (new)
- `src/shared/supabase/database.types.ts` (regenerated)
- `src/features/matching/`: `alternatives.ts`, `index.ts`
- `src/features/assignment/`: `actions.ts` (propose, approve skip, reassign), new
  `proposals.ts` and `reassign.ts` (pure helpers), `rules.ts` (messages), `events.ts` (labels,
  "Vakiosiivoojat" filter), `queries.ts` (offers, visit bookings), components
  `ProposeSlotsForm.tsx`, `OfferedSlots.tsx`, `ApproveSkipForm.tsx`, `ReassignRegularForm.tsx`,
  `index.ts`
- `src/features/change-requests/`: `types.ts`, `schemas.ts`, `rules.ts`, `queries.ts`
  (offers via `my_slot_offers()`), `actions.ts` (`chooseSlot`, `declineSlots`), components
  `ChangeRequestForm.tsx`, `ChangeRequestList.tsx` (slot choice), `RequestQueue.tsx` (kind label),
  `index.ts`
- `src/features/bookings/`: `queries.ts` (customer sites with `my_regular_cleaners()`, visit id
  on `BookingDetail`), `components/SiteList.tsx`, `components/BookingDetails.tsx`
- `src/app/tyonjohto/pyynnot/[id]/page.tsx`, `src/app/tyonjohto/varaukset/[id]/page.tsx`,
  `src/app/asiakas/page.tsx`, `src/app/asiakas/pyynnot/uusi/page.tsx`
- `CHANGELOG.md`, `docs/BACKLOG.md` (points 3, skip and open questions done; "Ennallaan"
  visits entry), `docs/PROJECT-PLAN.md` decision 9 (first name of own regular cleaner)

## Acceptance criteria
**Pure logic**
1. AC1: `findWorkerSlots(request, workers, id)` returns up to 3 slots, nearest to the requested
   start first (earlier on a tie), each with `bestWorkerId = id`, only where that worker passes
   every hard constraint, never the requested start itself, never earlier than now + 2 h, same
   duration; an empty list when the worker fits nowhere or is not in `workers`.
2. AC2: `proposalOptions` returns the regular cleaner's slots (AC1) first and the
   `findAlternativeSlots` slots without starts already in the first list; with no regular
   cleaner only the second list.
3. AC3: `pickOfferedSlots` accepts 1 to 3 distinct ticked starts that are in the options and
   returns them with their worker and `is_regular`; 0, more than 3, duplicates or a start not in
   the options give an error.
4. AC4: `planReassignment` puts a booking in `move` when the new cleaner passes every hard
   constraint for it, otherwise in `keep` with the first violation text; bookings that have
   started, are cancelled or start before the from-date are in neither list.
5. AC5: The change request schema accepts kind `skip` with only an optional note when the
   booking is a regular visit, and rejects it ("Tätä varausta ei voi jättää väliin.") for any
   other booking.

**Database (pgTAP)**
6. AC6: `propose_slots`: a supervisor proposing 1 to 3 future slots sets `awaiting_customer`,
   writes the offers and an audit `proposed`; a customer gets `42501`; 0 or 4 slots, a past slot,
   a request that is not `new`, or a `skip` request returns an error and changes nothing.
7. AC7: `choose_slot` by the request's customer with an offered start: booking moved to the
   slot, old shift cancelled, new active shift for the offer's worker, request `approved`, audit
   `slot_chosen`. Another customer, the supervisor, a start not offered, or a request not
   `awaiting_customer` returns an error and changes nothing.
8. AC8: `choose_slot` when the offer's worker meanwhile has an overlapping active shift or an
   absence: returns `slot_taken`, request back to `new`, offers deleted, audit
   `assign_conflict`, no shift or booking change.
9. AC9: `decline_slots` by the owning customer: request `new`, offers deleted, audit
   `slots_declined`; anyone else gets an error.
10. AC10: A customer can read no `slot_offers` rows; `my_slot_offers()` returns only the
    caller's own offers, with `regular_first_name` only for regular slots; `my_regular_cleaners()`
    returns only the caller's sites, first name only (for Liisa Virtanen's home: "Maija").
11. AC11: A customer can insert a `skip` request for their regular-visit booking; for a one-off
    or business booking the insert fails with `23514`; a `skip` with a requested start fails
    the check constraint.
12. AC12: `approve_skip` by the supervisor: booking and active shift `cancelled`, request
    `approved`, audit `skip_approved`; for a move request, a started booking, or a customer it
    returns an error or `42501` and changes nothing.
13. AC13: `reassign_regular_visit`: the visit's `worker_id` changes; every listed future booking
    from the date gets an active shift for the new cleaner and its old shift is cancelled; a
    listed booking whose new shift would overlap keeps its old active shift and is reported as
    kept; bookings before the date, started or not listed are untouched; one audit
    `regular_visit_reassigned`; a customer gets `42501`. When no listed booking can move (empty
    list, or every one overlaps), it returns `nothing_movable`, the visit's `worker_id`, every
    shift and the audit log are unchanged.

**UI (checked by hand at the checkpoint)**
14. AC14: A move of Liisa Virtanen's visit to a time when Maija Korhonen is busy: the request
    page shows "Vakiosiivoojan Maija Korhonen vapaat ajat" with up to 3 times and "Muut vapaat
    ajat"; proposing 2 of them shows them on the request page; as Kotiasiakas the request shows
    "Valitse uusi aika" with both, the regular ones marked "Vakiosiivoojasi Maija"; picking one
    shows "Uusi aika vahvistettu" and the booking at the new time; the supervisor sees the
    request approved with "Asiakas valitsi ajan".
15. AC15: "Mikään ajoista ei sovi" puts the request back in the supervisor queue as "Uusi".
16. AC16: Kohteet shows "Vakiosiivooja: Maija" for the home; the business customers' sites show
    no such line; no customer page shows a surname or any other cleaner.
17. AC17: Skip: as Kotiasiakas "Jätä tämä käynti väliin" appears only on regular visits; the
    supervisor sees "Jätä käynti väliin", approves, and the visit disappears from the customer's
    upcoming list and from Kalenteri; rejecting shows the reason to the customer as today.
18. AC18: Reassign: on a regular-visit booking page, changing the cleaner from a date moves the
    future visits (Kalenteri shows the new cleaner), lists any kept visits with the reason, and
    Tapahtumat shows the event; the next request on that home ranks the new cleaner first.
19. AC19: The four seed scenarios and all existing tests still pass (only fixtures touching
    `proposed_slots` or the request kind union change); all new UI text is Finnish with no
    emojis; lint, typecheck, unit tests, pgTAP and the build pass.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1 | unit | worker absent at the nearest slot; worker not in the list; requested start excluded; lead time; equal distance before and after |
| AC2 | unit | no regular cleaner; overlapping starts between the lists |
| AC3 | unit | 0, 1, 3, 4 ticks; duplicate; unknown start |
| AC4 | unit | absence on one date; started booking; booking before the from-date |
| AC5 | unit | skip on regular visit, one-off home booking, business booking |
| AC6 to AC13 | pgTAP (new `11_regular_visit_requests.test.sql`) | listed per AC |
| AC14 to AC18 | manual at the checkpoint | listed per AC |
| AC19 | check run + review | |

Mutation checks (core logic only): `findWorkerSlots` keeps slots where any cleaner fits;
`planReassignment` moves every booking regardless of eligibility; `choose_slot` without the
absence check.

## Risks & open questions
- **Stale offers:** between proposing and picking, the cleaner's availability or hours could
  change; the RPC re-checks only overlap and absence. Acceptable for the demo (the supervisor
  checked everything when proposing, minutes or hours earlier); written in KUVAUS later.
- **Kept visits after reassign** still have the old cleaner's shift and there is no way to
  assign a booking without a request. Backlog entry; the page lists them so nothing is hidden.
- **Existing tests:** dropping `proposed_slots` and widening `RequestKind` may touch fixtures and
  pgTAP 01/02 table checks; changes are listed in the handoff.
- **Hosted DB:** the migration drops a column and changes a constraint. `proposed_slots` is
  null in every row (never written), so it is safe; you run `npx supabase db push --remote` and
  then "Palauta demodata".
- **Plan size:** this is the merged plan (four parts). If the implementation runs long, part D
  can move to its own plan before the checkpoint; I will ask first.

## Deviations
- **Reassign refused when nothing can move** (decided with the user at the checkpoint):
  `reassign_regular_visit` returns `nothing_movable` and changes nothing when no listed booking
  moves. Section D, the RPC description and AC13 are updated.
- **One skip label** "Jätä käynti väliin" for customer and supervisor (`SKIP_REQUEST_LABEL`),
  instead of separate wordings; the customer form's radio still says "Jätä tämä käynti väliin".
- **`SubmitButton` moved to `src/shared/ui`**, so customer and supervisor forms share it.
- **The reassign audit also stores `site_name`**, so Tapahtumat can name the home without a join.
- **`assignWorker` and `overrideAssign` refuse skip requests** (`wrong_kind`), so a skip can only
  be decided with "Hyväksy väliin jättäminen" or rejected.
- **`choose_slot` deletes the request's offers** on success and on `slot_taken`, so no stale
  offers remain.
- **`seed_demo` re-created** in this migration with `slot_offers` in its truncate list (the FK
  would otherwise break "Palauta demodata").
- **Event texts** on Tapahtumat for `proposed`, `slot_chosen`, `slots_declined`, `skip_approved`,
  `regular_visit_reassigned` and `assign_conflict` (with its note), plus a "Vakiosiivoojat"
  filter.

## Handoff to test session
**Run:** `npm run db:reset`, `npm run dev`, http://localhost:3000. Demo accounts as before
(Työvuorosuunnittelija; Kotiasiakas = Liisa Virtanen, home "Koti, Esimerkkitie 12" with Maija
Korhonen as regular cleaner, weekly on Tuesdays 9.00).

**Pure logic (Vitest):**
- `src/features/matching/alternatives.ts`: `findWorkerSlots(request, workers, workerId):
  AlternativeSlot[]` (same rules and order as `findAlternativeSlots`, only that cleaner; [] for an
  unknown id). `findAlternativeSlots` unchanged in behaviour.
- `src/features/assignment/proposals.ts`: `proposalOptions(request, workers): {regular, others}`
  (regular = the request's regular cleaner's slots, flagged `isRegular`; others = the remaining
  alternatives without a start already in regular); `slotValue(slot)` (ISO start);
  `pickOfferedSlots(options, ticked: unknown[])` (`{ok:true, slots}` sorted by start, or
  `{ok:false}` unless 1 to 3 distinct strings all in the options); `proposeSlotsPayload(slots)`;
  `MAX_PROPOSED_SLOTS = 3`.
- `src/features/assignment/reassign.ts`: `planReassignment({bookings, site, fromDate, workerId,
  workers, now}): {move: string[], keep: {bookingId, start, reason}[]}` (only scheduled bookings
  starting after `now` on or after `fromDate` in Helsinki time; the new cleaner must pass every
  hard constraint; keep reason = first violation text); `parseReassignInput(workerId, fromDate,
  today)`; `reassignErrorMessage(code)` and `REASSIGN_MESSAGES` (codes `invalid`,
  `invalid_date`, `same_worker`, `nothing_movable`, `not_regular`, `visit_not_found`,
  `worker_not_found`, other -> unknown); `OVERLAP_KEPT_REASON`.
- `src/features/change-requests/rules.ts`: `SKIP_REQUEST_LABEL`, `describeRequest` for kind
  `skip`, `slotChoiceMessage(code)` / `SLOT_CHOICE_MESSAGES`.
- `src/features/assignment/rules.ts`: `decidedPath(requestId, 'ehdotettu' | 'valiin',
  returnPath)`, `assignErrorMessage` for `invalid_slots` and `wrong_kind`.
- `src/features/assignment/events.ts`: `describeEvent` for the new actions, filter key
  `vakiosiivoojat`.

**Database (pgTAP, migration `20261203000003_regular_visit_requests.sql`):**
- `change_requests.kind` allows `skip` (all requested fields null); a skip insert needs a booking
  with `regular_visit_id` (23514). Column `proposed_slots` dropped.
- Table `slot_offers(request_id, during, worker_id, is_regular)`, unique (request_id, during),
  RLS: supervisors read; customers read nothing directly.
- RPCs returning `{ok, error?}` jsonb: `propose_slots(p_request_id, p_slots jsonb)`,
  `choose_slot(p_request_id, p_start timestamptz)`, `decline_slots(p_request_id)`,
  `approve_skip(p_request_id)`, `reassign_regular_visit(p_visit_id, p_worker_id, p_from date,
  p_booking_ids uuid[])`. Error codes are listed in each function's header comment.
- Customer reads: `my_slot_offers()` -> (request_id, during, regular_first_name),
  `my_regular_cleaners()` -> (site_id, first_name).
- Audit actions added: `slots_declined`, `skip_approved`, `regular_visit_reassigned`.

**UI:** supervisor request page (`/tyonjohto/pyynnot/[id]`, "Ehdota asiakkaalle aikoja",
"Hyväksy väliin jättäminen"), booking page (`/tyonjohto/varaukset/[id]`, "Vaihda
vakiosiivooja"), customer `/asiakas` ("Valitse uusi aika", "Mikään ajoista ei sovi",
"Vakiosiivooja: <first name>") and `/asiakas/pyynnot/uusi` (third option for a regular visit).

**Existing tests changed:** none.

## Test cases
Written from the acceptance criteria before reading the implementation.

**Vitest**
- AC1 `findWorkerSlots`: nearest slots first, earlier wins a tie; every slot has `bestWorkerId = id`
  and the requested duration; requested start never included; nothing before now + 2 h; a slot
  where the worker is absent (but another cleaner fits) is skipped; unknown id gives [];
  a worker who fits nowhere gives []; at most 3.
- AC2 `proposalOptions`: regular cleaner's slots first, flagged regular; others without starts
  already in the regular list; no regular cleaner gives an empty regular list and the plain
  alternatives.
- AC3 `pickOfferedSlots`: 1 and 3 ticks accepted (with worker and regular flag, sorted by start);
  0, 4, a duplicate, an unknown start, a non-string give an error.
- AC4 `planReassignment`: eligible booking in `move`; booking on an absence date in `keep` with
  the absence text; started, cancelled and before-from-date bookings in neither list.
- AC5 schema: `skip` accepted for a regular-visit booking with or without a note; rejected with
  "Tätä varausta ei voi jättää väliin." for a one-off home booking and a business booking.

**pgTAP (`supabase/tests/11_regular_visit_requests.test.sql`)**
- AC6 `propose_slots`: 2 slots -> `awaiting_customer`, 2 offers, audit `proposed`; customer 42501;
  0 slots, 4 slots, a past slot, a non-`new` request, a `skip` request -> error, nothing changed.
- AC7 `choose_slot`: happy path (booking moved, old shift cancelled, new active shift for the
  offer's worker, `approved`, audit `slot_chosen`); another customer, the supervisor, an unoffered
  start, a request not `awaiting_customer` -> error, nothing changed.
- AC8 `choose_slot` conflicts: overlapping active shift and overlapping absence each give
  `slot_taken`, request `new`, offers deleted, audit `assign_conflict`, shifts and booking unchanged.
- AC9 `decline_slots`: owner -> `new`, offers deleted, audit `slots_declined`; another customer
  and the supervisor get an error.
- AC10 customer reads no `slot_offers`; `my_slot_offers()` only own offers, first name only on
  regular slots; `my_regular_cleaners()` only own sites, "Maija".
- AC11 skip insert: regular-visit booking ok; one-off and business booking 23514; skip with a
  requested start fails the check (23514).
- AC12 `approve_skip`: happy path; move request, started booking -> error; customer 42501;
  nothing changed.
- AC13 `reassign_regular_visit`: moves listed future bookings, keeps an overlapping one with its
  old shift, leaves before-date and unlisted bookings untouched, one audit row, customer 42501;
  `nothing_movable` for an empty list and when all overlap, with nothing changed.


## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| AC1 worker-slots: absent worker skipped; fits nowhere gives [] | `findWorkerSlots` ranks all workers and keeps a slot when any cleaner is eligible | Yes (2 tests) | Yes |
| AC1 (note) | Only the predicate changed to "any eligible id": survives, because the search ranks only the one worker; equivalent mutation, not a test gap | n/a | Yes |
| AC4 reassign: keep with "Poissa: loma"; unknown cleaner moves nothing | `planReassignment` moves every booking (`if (true)`) | Yes (2 tests) | Yes |
| AC4 reassign: from-date | from-date filter removed | Yes (3 tests) | Yes |
| AC4 reassign: started booking | `start > now` filter removed | Yes | Yes |
| AC2 proposals: regular first, no duplicate starts | duplicate-start filter removed from `proposalOptions` | Yes | Yes |
| AC3 pickOfferedSlots: more than three | upper bound removed | Yes | Yes |
| AC3 pickOfferedSlots: duplicate | duplicate check removed | Yes | Yes |
| AC5 skip schema: one-off and business booking | `!booking.schedule` check disabled | Yes (2 tests) | Yes |
| AC13 unit: nothing_movable message | `nothing_movable` case removed from `reassignErrorMessage` | Yes | Yes |
| AC8 pgTAP: absence gives slot_taken | `choose_slot` absence check replaced by `if false` | Yes (5 tests) | Yes, migration restored and `db reset` |
| AC13 pgTAP: nothing_movable, nothing changed | `cardinality(v_moved) = 0` check replaced by `if false` | Yes (empty list, all-overlap, worker_id, audit) | Yes, `db reset` |
| AC6 pgTAP: 4 slots refused | `propose_slots` accepts any count >= 1 | Yes | Yes, `db reset` |
| AC11 pgTAP: skip only for regular visits | trigger skip check disabled | Yes (3 tests) | Yes, `db reset` |
| AC12 pgTAP: move request is wrong_kind | `approve_skip` kind check disabled | Yes | Yes, `db reset` |
| AC9 pgTAP: offers deleted on decline | delete of offers removed from `decline_slots` | Yes | Yes, `db reset` |
| AC10 pgTAP: first name only on regular slots | `my_slot_offers()` returns the name on every slot | Yes | Yes, `db reset` |
| AC7 pgTAP: booking moved to the slot | `choose_slot` no longer updates `bookings.during` | Yes | Yes, `db reset` |

After the last DB mutation the migration was restored, `git diff` was clean and the local DB was
reset to the committed migrations before the final runs.

## Review
Reviewed 2026-12-03 in a separate session (lightweight review: blockers and real bugs, minimal
nits). Full diff `62339e6..486bd2c` read against the plan. Ran myself: lint, typecheck, `npm test`
(471 passed), `npm run build` (ok), `npm run db:test` (466 pgTAP, PASS). Re-ran the
`planReassignment` "move everything" mutation: 2 tests failed as recorded, restored,
`git diff --exit-code` clean.

- AC1 to AC13 are implemented as planned and covered by Vitest or pgTAP; the deviations are
  listed and justified; the migration's `seed_demo` differs from 012's only in the truncate list;
  every new RPC is `security definer` with `search_path = ''`, revoked from `public, anon`;
  customers get no `slot_offers` rows and only first names through the two read functions.
- [nit] src/app/tyonjohto/varaukset/[id]/page.tsx:46: the cleaner list and the action's
  `same_worker` check use the site's regular cleaner (012 per-site rule), not this visit's own
  `worker_id`; on a site with two visits by different cleaners the visit's own cleaner could be
  offered (the RPC then answers `same_worker`, so nothing breaks) → compare with the visit's
  `worker_id` when a site can have several visits.
- [nit] supabase/migrations/20261202000004_exceptions.sql:125: rejecting an `awaiting_customer`
  request leaves its `slot_offers` rows behind (hidden, since `my_slot_offers()` filters by
  status) → delete the offers in the reject RPC when it is next touched.

**Verdict: Approved**

## Fix log
