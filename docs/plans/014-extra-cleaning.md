# 014: Travel-aware times, stale demo reset, intro popup, guided demo, Takaisin

**Status:** Done <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/014-extra-cleaning

## Goal
Finish the remaining backlog priorities in one plan (the user asked for one plan to save time):
the rest of the regular cleaner entry (point 5 travel-aware times; point 4 Lisäsiivous was dropped
by the user on approval as not needed for the demo and stays in the backlog), BUG-003,
the project introduction popup, the guided demo, and the user's "Takaisin" note. BUG-001 and
BUG-004 are already fixed (a1ec74b, f92d477, small changes from the backlog session).

## Decisions taken with the user (2026-12-03)
- Travel-aware: only in the supervisor's "Ehdota asiakkaalle aikoja" list. No scoring change.
- BUG-003: reset the demo automatically at login, only when the data is stale (design from the
  backlog session's draft plan 016, folded in here).
- Popup: Finnish only; opens once per browser session (sessionStorage) on `/kirjaudu`;
  reopen link "Tietoa projektista" in the supervisor sidebar and the customer header; a proper
  dialog. **The text is the user's draft**, not written by Claude.
- Guided demo: own small implementation, no library; a tour per role (customer, supervisor);
  started from "Aloita opastettu kierros" in the popup and restarted from the sidebar/header;
  offers "Palauta demodata" at the start (supervisor tour).
- Customer change view: "Peruuta" becomes "Takaisin" at the top left; with unsaved changes an
  in-page confirm dialog asks first (not `window.confirm`).

## Scope
### B. Travel-aware times
- In "Ehdota asiakkaalle aikoja", the regular cleaner's slots that sit next to another of their
  shifts the same Helsinki day in the same area (gap 0 to 60 min, before or after) come first,
  marked "Samalla alueella". Pure function in `assignment/proposals.ts`.
### C. BUG-003: stale demo reset
- `reset_demo_if_stale()` (security definer, any logged-in user, advisory lock): stale = a change
  request with status `new` whose booking has started. Then it does what `reset_demo()` does and
  writes one `demo_reset` audit row with the caller as actor. Returns true/false.
- `signIn` calls it after a successful login; a failure never blocks the login. README sentence
  about pressing "Palauta demodata" first is adjusted. BUG-003 marked Fixed.
### D. Introduction popup
- Client component `IntroDialog` in a new feature `features/intro`: native `<dialog>` with
  `showModal()` (focus trap and Escape built in), heading as label, "Sulje" button, and
  "Aloita opastettu kierros". Opens once per browser session on `/kirjaudu`; links reopen it.
### E. Guided demo
- `features/tour`: steps as data (`{ id, path, target, title, text }`), a pure `nextStep` /
  step-lookup helper, and a client `TourOverlay` that highlights the element with
  `data-tour="<target>"` and shows the text with "Seuraava" and "Ohita". Progress in
  sessionStorage, so it survives page changes.
- Supervisor tour (about 6 steps): offer "Palauta demodata" (button, no confirm popup inside the
  tour), Jono, a request's ranking with points and the "i" breakdown, regular cleaner first,
  exception actions (propose times, override, reject), Kalenteri.
- Customer tour (about 3 steps): Kohteet with "Vakiosiivooja", "Pyydä muutosta", the change form.
- Step texts are short and factual; Claude drafts them and the user checks them at the
  checkpoint.
### F. "Takaisin" in the customer change view
- `ChangeRequestForm`: a "Takaisin" link at the top left replaces
  "Peruuta"; if any field changed, an in-page dialog asks "Hylätäänkö muutokset?" first.

## Out of scope
- Lisäsiivous (backlog point 4), dropped by the user on approval.
- A same-area scoring bonus (separate backlog entry).
- Cron or deploy-time resets; English texts; a tour library.
- Assigning a single booking without a request (backlog entry from 013).

## Approach
- One migration `20261203000004_stale_demo_reset.sql` with `reset_demo_if_stale`. Grants: revoke
  from `public, anon`, grant to `authenticated`.
- No new dependency. The dialog uses the native `<dialog>` element.

## Files to touch
- `supabase/migrations/20261203000004_stale_demo_reset.sql`, `database.types.ts`
- `src/features/change-requests/components/ChangeRequestForm.tsx` (Takaisin + confirm)
- `src/features/assignment/proposals.ts` (same-area flag and order), `ProposeSlotsForm`
- `src/features/auth/actions.ts`, `src/features/demo/` (stale reset helper)
- `src/features/intro/`, `src/features/tour/`, `src/app/kirjaudu/page.tsx`, supervisor sidebar,
  customer `AppHeader`, `data-tour` attributes on the toured elements
- `README.md`, `docs/BUGS.md`, `docs/BACKLOG.md`, `CHANGELOG.md`

## Acceptance criteria
**Pure logic (Vitest)**
1. AC1: `proposalOptions` marks a regular cleaner's slot `sameArea` when that cleaner has an
   active shift in the request site's area on the same Helsinki day ending 0 to 60 min before the
   slot starts or starting 0 to 60 min after it ends; marked slots come first, each group keeps the existing nearest-first order.
   A shift in another area, another day or more than 60 min away does not mark it.
2. AC2: tour helpers: `tourSteps(role)` gives the role's steps in order; `nextStep` returns the
   next step or null after the last; an unknown step id returns null.
3. AC3: `isDirty(initial, current)` is false for equal values and true when any field differs.

**Database (pgTAP, new file `12_stale_demo_reset.test.sql`)**
4. AC4: `reset_demo_if_stale`: fresh seed returns false and changes nothing (a row added after the
   seed survives, no new `demo_reset` row); a `new` request whose booking has started returns true,
   re-seeds and adds one `demo_reset` row with the caller as actor; a started booking whose
   request is not `new` returns false; a customer and the supervisor can call it, `anon` gets
   42501.

**UI (checked by hand at the checkpoint)**
5. AC5: "Samalla alueella" slots show first in the propose list when the case exists.
6. AC6: logging in on stale data re-seeds and the home page shows the automatic-reset notice; on
   fresh data a customer's request survives a switch to the supervisor login and no notice shows;
   if the reset call fails the login still works.
7. AC7: the popup opens once per browser session on `/kirjaudu`, closes with Escape and
   "Sulje", keeps focus inside, reopens from the links, and starts the tour.
8. AC8: each tour step highlights its element and text; "Seuraava" moves on (across pages),
   "Ohita" ends it; it restarts from the sidebar/header.
9. AC9: "Takaisin" leaves directly without changes; with changes it asks first.
10. AC10: lint, typecheck, `npm test`, `npm run db:test` and the build pass.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1 | Vitest | 0 and 60 min gap, 61 min, other area, other day, before and after |
| AC2, AC3 | Vitest | last step, unknown id, one changed field |
| AC4 | pgTAP | customer, supervisor, anon; started booking with approved request |
| AC5 to AC9 | manual at the checkpoint | |
| AC10 | checks | |

Mutation checks (core logic only): `sameArea` ignoring the area; `reset_demo_if_stale` resetting
when not stale.

## Risks & open questions
- **Popup text:** needed from the user before the checkpoint; a clearly marked placeholder until
  then.
- **Tour fragility:** steps depend on `data-tour` attributes and seed data (a specific request);
  the supervisor tour links to the first request in the queue rather than a fixed id.
- **Size:** this plan is large for one checkpoint; if it runs long, the checkpoint can be split
  (A to C first, then D to F) without changing the plan.
- **Process:** the hooks require the test session and the review session to be separate
  sessions; both are started back to back after the checkpoint.
- Hosted DB: you run `npx supabase db push --remote`, then "Palauta demodata".

## Deviations
- **Part A (Lisäsiivous) dropped** by the user on approval; it stays in the backlog.
- **One feature `features/guide`** holds both the popup and the tour (the popup starts the tour),
  instead of `features/intro` and `features/tour`.
- **The stale-reset call lives in `auth/actions.ts`** (a private helper), not in `features/demo`:
  `demo` imports `auth`, so the other direction would be a circular import.
- **Notice after an automatic reset** (added at the checkpoint): `signIn` redirects to
  `<role home>?automaattinen=1` when `reset_demo_if_stale()` returned true, and both home pages
  show "Demodata palautettiin automaattisesti, koska esimerkkitilanteet olivat vanhentuneet."
- **Guide links also on the login page** ("Tietoa projektista", "Opastettu kierros").
- **Same-area order:** marked slots move up with a stable sort; each group keeps the existing
  nearest-first order (AC1 updated). `sameArea` is optional on `SlotOption` and set only on the
  regular cleaner's slots.
- **"Takaisin" above the page heading:** `ChangeRequestForm` takes a `header` prop (heading and
  booking summary) and renders "Takaisin" first, so it sits at the top left.
- **Shared `Dialog`** (`src/shared/ui/Dialog.tsx`, native `<dialog>`) used by the popup and the
  leave confirmation.
- **Intro text** is the user's own (edited with them at the checkpoint); one word changed from
  "reservi" to "varalla" to follow the plan 009 wording rule (`wording.test.ts`).
- **Tour texts** were adjusted with the user (hover on the points bar; click a calendar day).

## Handoff to test session
**Run:** `npm run db:reset`, `npm run dev`, http://localhost:3000 (demo accounts on `/kirjaudu`).

**Pure logic (Vitest):**
- `src/features/assignment/proposals.ts`: `isNextToSameAreaShift(slot: TimeRange, worker:
  {shifts}, request: {bookingId, site})`, `SAME_AREA_GAP_MINUTES = 60`; `proposalOptions` sets
  `sameArea` on the regular cleaner's slots and moves marked ones first (stable).
- `src/features/guide/steps.ts` (exported from `features/guide`): `tourSteps(role)`,
  `stepById(role, id)`, `nextStep(role, id)`, `stepMatchesPath(step, pathname)`,
  `roleForPath(pathname)`.
- `src/features/change-requests/dirty.ts`: `isDirty(initial, current)` (array values compared as
  sets).
- `src/features/auth/roles.ts`: `AUTO_RESET_PARAM`, `AUTO_RESET_NOTICE`.

**Database (pgTAP):** migration `20261203000004_stale_demo_reset.sql`,
`reset_demo_if_stale() returns boolean` (security definer; raises 42501 without `auth.uid()`;
execute revoked from `public, anon`, granted to `authenticated`). Stale = a `new` change request
whose booking has started. On reset: `ensure_demo_users()`, `seed_demo(now())`, one `demo_reset`
audit row (actor = caller).

**UI:** `IntroDialog` and `TourOverlay` in the root layout; `GuideLinks` in the supervisor menu,
`AppHeader` and `/kirjaudu`; `data-tour` attributes on the toured elements; "Takaisin" and the
"Hylätäänkö muutokset?" dialog in `ChangeRequestForm`.

**Existing tests changed:** none.

## Test cases
Written from the acceptance criteria before reading the implementation.

**AC1 (`src/features/assignment/proposals.test.ts`, Vitest)**
- `isNextToSameAreaShift`: same area, same Helsinki day, shift ends exactly at slot start (0 min) -> true.
- Shift ends 60 min before slot start -> true; 61 min before -> false.
- Shift starts exactly at slot end (0 min) and 60 min after -> true; 61 min after -> false.
- Shift in another area with a 0 min gap -> false.
- Shift on another Helsinki day (adjacent across midnight) -> false.
- `proposalOptions`: regular cleaner's same-area slots come first and are marked `sameArea`;
  within the marked and unmarked groups the existing nearest-first order is kept.
- `proposalOptions`: with no adjacent same-area shift nothing is marked and the order is unchanged.

**AC2 (`src/features/guide/steps.test.ts`, Vitest)**
- `tourSteps(role)` gives distinct, non-empty step lists per role, in order.
- `nextStep` walks the steps in order and returns null after the last step.
- `nextStep` / `stepById` with an unknown id return null.

**AC3 (`src/features/change-requests/dirty.test.ts`, Vitest)**
- Equal values -> false; arrays with the same items in another order -> false.
- One scalar field changed -> true; one array item added or removed -> true.

**AC4 (`supabase/tests/12_stale_demo_reset.test.sql`, pgTAP)**
- Fresh seed, as a customer: returns false; a row added after the seed survives; no new
  `demo_reset` row.
- A booking that has started with an `approved` request: returns false.
- A `new` request on a started booking, called as the supervisor: returns true; the extra row is
  gone (re-seeded); exactly one new `demo_reset` row with the supervisor as actor.
- A customer can call it when stale (true, actor = customer).
- `anon` gets 42501.

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| AC1: adjacent shift in another area does not mark; same visit in another area marks nothing | `isNextToSameAreaShift` ignores the area (dropped `shift.area !== request.site.area`) | Yes, 2 tests failed | Yes |
| AC2: nextStep walks each tour in order, null after the last | `nextStep` returns `steps[index]` instead of `steps[index + 1]` | Yes, 2 tests failed | Yes |
| AC3: one task added, removed or swapped is dirty | `sameValue` dropped the array length check | Yes, 1 test failed | Yes |
| AC4: fresh seed / approved request return false and change nothing | `reset_demo_if_stale` resets when not stale (`if false and not exists`), applied with `npm run db:reset` | Yes, 7 of 16 failed | Yes (`db:reset` re-run, 482 pgTAP pass) |

Final run: `npm test` 487 passed (43 files), `npm run db:test` 482 passed (12 files), lint and
typecheck pass. No bugs found.

## Review
Lightweight review (blockers and real bugs). Diff 31cc1cb..HEAD read; lint, typecheck,
`npm test` (487 passed) and the build pass in this session. Mutation re-run: AC1 area check
removed in `isNextToSameAreaShift` -> 2 tests failed; restored, `git diff --exit-code` clean.
All ACs are implemented; deviations are recorded and justified. `reset_demo_if_stale` checks
`auth.uid()`, takes an advisory lock, grants only `authenticated`; a failed RPC does not block
login. Intro text: no factual mismatch with the app found.

- [nit] src/features/guide/components/IntroDialog.tsx:9: `LOGIN_PATH` duplicated locally → import it from `@/features/auth` like `access/actions.ts` does.

**Verdict: Approved**

## Fix log
