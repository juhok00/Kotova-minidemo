# 002: Database, RLS and demo seed

**Status:** Done
**Branch:** feature/002-db-rls-seed

(Approved by the user in chat on 2026-12-02.)

## Goal
A local Supabase database that holds the whole demo domain: tables, a double-booking guard, row level security per role, the `assign_shift` RPC, and a seed relative to now that sets up the four demo scenarios. `npm run db:reset` gives every later plan realistic data to build on.

## Scope
- Migrations in `supabase/migrations/` (split by topic: extensions + tables, RLS + grants, functions).
- `btree_gist` exclusion constraint against overlapping active shifts per cleaner.
- RLS helpers `is_supervisor()` and `my_customer_id()`. Both read `auth.jwt() -> 'app_metadata'` (`role`, `customer_id`), so the database, the proxy and the RLS checks use the same source.
- RPCs: `assign_shift`, `reset_demo`. Internal (not callable by API roles): `seed_demo(p_now)`, `ensure_demo_users()`.
- Triggers on `change_requests` insert: set `customer_id` from the booking, compute `urgency_at_creation`, write the `request_created` audit row.
- `supabase/seed.sql`: `select ensure_demo_users(); select seed_demo(now());`
- `npm run db:types` script (`supabase gen types typescript --local > src/shared/supabase/database.types.ts`) and the generated file, so plans 003 to 006 get typed queries. The file is excluded from Prettier and ESLint.
- `docs/qualifications.md`: the qualification research from PROJECT-PLAN.md checked against the sources, with links. KUVAUS (007) draws on it.
- CHANGELOG entry, CLAUDE.md/README touch-ups only if a command changes.

## Out of scope
- TypeScript matching logic (003): ranking, hours rules, travel buffer checks, the task-to-skill map, alternative slots. The database stores the data and enforces only overlap and access.
- RPCs for propose slots, reject, customer slot pick (006). `assign_shift` covers assign and override.
- Any UI or Server Action (004, 005).
- Hosted Supabase and `scripts/create-demo-users.ts` (007). `ensure_demo_users()` may make the script unnecessary; 007 decides.
- pgTAP test files: written by the test session (phase 3), per CLAUDE.md.

## Approach

### Data model (all times `timestamptz`, ranges `tstzrange` `[)`, interpreted in Europe/Helsinki)
- `customers` (id uuid, name).
- `sites` (id, customer_id, name, address, area text, required_qualifications text[]).
- `workers` (id, name, skills text[], qualifications text[], contract_minutes_per_week int).
- `worker_availability` (worker_id, iso_weekday 1..7, start_local time, end_local time): weekly pattern in Helsinki local time.
- `reserve_slots` (worker_id, during tstzrange): extra-work consent windows.
- `absences` (worker_id, during tstzrange, reason).
- `bookings` (id, site_id, during tstzrange, tasks text[], status `scheduled` | `cancelled`). "Started" and "done" are derived from time, not stored.
- `shifts` (id, worker_id, booking_id, during tstzrange, status `active` | `cancelled`), with
  `exclude using gist (worker_id with =, during with &&) where (status = 'active')`.
- `change_requests` (id, booking_id, customer_id, kind `move` | `scope`, requested_start, requested_duration_minutes, requested_tasks text[], customer_note, status `new` | `awaiting_customer` | `approved` | `rejected` | `cancelled`, urgency_at_creation `advance` | `short_notice`, proposed_slots tstzrange[], decision_reason, created_by, created_at, decided_at). A check constraint makes `move` require `requested_start`, and `scope` require a duration or tasks. A partial unique index allows only one open request (`new` or `awaiting_customer`) per booking.
  No worker id on the request, so customers can never see who was assigned.
- `audit_log` (id bigint identity, created_at, actor_id default `auth.uid()`, action, request_id, details jsonb).
- Fixed vocabularies, enforced by check constraints (003's TS map must match):
  - qualifications: `hygieniapassi`, `turvallisuusselvitys`, `tyoturvallisuuskortti`, `rokotussuoja_48`
  - skills: `perus`, `ikkunat`, `lattiat`, `keittio`, `desinfiointi`
  - tasks: `perussiivous`, `ikkunanpesu`, `lattianhoito`, `keittiosiivous`, `tehodesinfiointi`

### Access (least privilege)
- `anon`: nothing.
- `authenticated`: `select` on all tables, filtered by RLS. The only direct write is `insert` on `change_requests`, limited by a column grant to `booking_id, kind, requested_start, requested_duration_minutes, requested_tasks, customer_note`. All other writes go through `security definer` RPCs that check the role themselves (`set search_path = ''`).
- Supervisor: reads everything.
- Customer: reads own `customers` row, own `sites`, `bookings` of own sites, own `change_requests`. Never `workers`, `worker_availability`, `reserve_slots`, `absences`, `shifts`, `audit_log`.
- Customer insert check: booking belongs to them, booking `scheduled`, booking not started (`lower(during) > now()`), `requested_start` (if given) in the future, status `new`. The unique index blocks a second open request.
- Rejected alternative: a `profiles` table for user to customer mapping. JWT claims avoid a join in every policy and match how the proxy reads the role; demo users never change customer.

### `assign_shift(p_request_id uuid, p_worker_id uuid, p_override_reason text default null) returns jsonb`
Raises `42501` if the caller is not a supervisor. Then, in one transaction:
lock the request (`for update`); it must be `new` or `awaiting_customer`. New range = (requested_start or booking start) for (requested duration or booking duration). Cancel the booking's active shift, insert the new active shift (the same cleaner is allowed), update the booking's `during` and `tasks`, set the request `approved` + `decided_at`, write an audit row (`assigned`, or `override_assigned` with the reason when a reason is given). It returns `{ "ok": true, "shift_id": ... }`.
On an exclusion violation (`23P01`) the subtransaction rolls back, an `assign_conflict` audit row is written, and it returns `{ "ok": false, "error": "conflict" }`. Other typed errors: `request_not_found`, `request_not_open`, `worker_not_found`, and `booking_not_open` when the booking is `cancelled` or has already started.
An empty or blank `p_override_reason` is treated as no override (it is not stored as an empty reason).

### Seed: `seed_demo(p_now timestamptz)`
Clears all domain tables (`truncate ... cascade`), then inserts everything relative to `p_now`, rounded up to the next 30 min in Helsinki time. Customers, sites and workers use fixed UUIDs, so the demo users' `app_metadata.customer_id` stays valid across resets. Fictional names only. About 2 customers, 7 sites in 4 areas, 9 workers, weekly availability, past (done) shifts for site familiarity and weekly hours, and one absence.

Scenario data. Notation: D = today's date in Helsinki at reset time, T = the reset time rounded up to the next 30 min. Advance bookings (scenarios 1 and 4) are anchored to calendar days at normal working hours, so they always look realistic whatever time the reset runs. Short-notice bookings (scenarios 2 and 3) start at the first working-hours time (07:00 to 17:00 Helsinki) at or after T + 4 h and T + 5 h, so they are always under 24 h away and never at night.
1. **Advance, clear best candidate.** Customer 1, commercial kitchen site (requires `hygieniapassi`). The booking is on D + 3 days, 09:00 to 12:00 (3 h), with a cleaner assigned. The customer's `move` request asks for D + 4 days, 13:00 to 16:00 (same 3 h length). One cleaner is clearly best (available, has the skill and qualification, past shifts at the site, few hours this week). A second strong cleaner lacks `hygieniapassi`, and a third has an absence covering the new time.
2. **Short notice, current cleaner absorbs it.** Customer 1. The booking starts at about T + 4 h (see above) and lasts 2 h, with a cleaner assigned. The customer's `scope` request extends it to 3 h. That cleaner has no shift within 3 h + 30 min after the booking starts, has the skills, and stays under contract hours.
3. **Short notice, replacement from the reserve.** Customer 2. The booking starts at about T + 5 h (see above) and lasts 2 h, with a cleaner assigned. The customer's `scope` request extends it to 3 h. The assigned cleaner's next shift, in a different area, starts 75 min after the original end (15 min after the extended end), so the extension breaks the 30 min travel buffer without a direct overlap. Another cleaner has a reserve slot covering the new range and is already above contract hours in that ISO week (no penalty, ranks top).
4. **Exception.** Customer 2, care home site (requires `rokotussuoja_48`). The booking is on D + 2 days, 10:00 to 13:00 (3 h). A `scope` request adds `tehodesinfiointi` (skill `desinfiointi`). Only two cleaners have that skill and the qualification: one has an overlapping shift, the other would go above contract hours with no reserve slot. Both are near-matches. At least one of them is free at other times in the next 3 days, so 006 can propose alternative slots.

Each scenario request's urgency at creation follows the trigger rule (scenario 1 and 4 `advance`, 2 and 3 `short_notice`).

### Demo users: `ensure_demo_users()`
Upserts three users in `auth.users` + `auth.identities` with fixed UUIDs, a confirmed email and bcrypt passwords (`extensions.crypt`): `tyonjohtaja@siivousdemo.test` (role `supervisor`), `asiakas1@siivousdemo.test` and `asiakas2@siivousdemo.test` (role `customer` + `customer_id`). The demo passwords are public by design (the login page's demo-fill buttons show them in 004). Running it again resets the passwords and metadata.

### `reset_demo()`
Supervisor only (else `42501`). It calls `ensure_demo_users()` and `seed_demo(now())`, then writes a `demo_reset` audit row.

## Files to touch
- New: `supabase/migrations/<ts>_schema.sql`, `<ts>_rls.sql`, `<ts>_functions.sql`
- New: `supabase/seed.sql`, `docs/qualifications.md`, `src/shared/supabase/database.types.ts` (generated)
- Edit: `package.json` (`db:types`), `.prettierignore`, `eslint.config.mjs` (ignore generated types), `CHANGELOG.md`, CLAUDE.md commands table (`db:types`)

## Acceptance criteria
1. AC1: `npm run db:reset` runs all migrations and the seed with no error on a running local stack, and `npm run db:types` produces a typed file that passes `npm run typecheck`.
2. AC2: Inserting two `active` shifts for the same worker with overlapping ranges fails with SQLSTATE `23P01`. Touching ranges (`[10,12)` and `[12,14)`), different workers, or one `cancelled` shift are all allowed.
3. AC3: `anon` can read no rows from any domain table.
4. AC4: A customer sees only their own customer, sites, bookings and change requests (customer 1 sees none of customer 2's rows, and the reverse), and gets 0 rows from `workers`, `worker_availability`, `reserve_slots`, `absences`, `shifts` and `audit_log`.
5. AC5: The supervisor reads every row of every domain table.
6. AC6: A customer can insert a `new` change request for their own future scheduled booking. On insert, `customer_id` is set from the booking, `urgency_at_creation` is `short_notice` when `min(booking start, requested start) - now() < 24 h` and `advance` otherwise, and one `request_created` audit row is written.
7. AC7: A customer's insert is rejected for: another customer's booking; a booking that has started; a `cancelled` booking; a second open request on the same booking; a non-`new` status; a `move` without `requested_start`; a `requested_start` in the past; an unknown task value; an unknown booking id (same `42501` as another customer's booking). No direct `update` or `delete` on any table succeeds for either role.
8. AC8: `assign_shift` by a supervisor on an open request moves the work: the old shift is `cancelled`, one new `active` shift exists for the given worker with the requested range, the booking's range and tasks match the request, the request is `approved` with `decided_at`, one audit row exists (`assigned`, or `override_assigned` with the reason in `details`), and it returns `ok: true`. Assigning the same worker who held the original shift works (scenario 2).
9. AC9: `assign_shift` returns `{ok: false, error: "conflict"}` when the worker already has an overlapping active shift, and leaves no partial change (the old shift is still active, the booking and request are unchanged); an `assign_conflict` audit row is written. It returns `request_not_found`, `request_not_open`, `worker_not_found` or `booking_not_open` (booking cancelled or already started) for those cases. Called by a customer, it raises `42501`.
10. AC10: After `db:reset`, the seed contains the four scenarios exactly as described under "Seed", with every relative time computed from the reset time (the scenario 2 and 3 bookings start less than 24 h after it; the scenario 1 and 4 bookings start more than 24 h after it). The stated facts hold: who has which skill and qualification, the absence, the next shift and its area in scenario 3, the reserve slot and above-contract hours in scenario 3, and the two near-match causes in scenario 4.
11. AC11: `reset_demo()` as a supervisor restores the seed (rows added or changed after the reset are gone, the scenario requests are back to `new`), restores the demo passwords, and writes a `demo_reset` audit row. A customer calling it gets `42501`. `seed_demo` and `ensure_demo_users` cannot be executed by `anon` or `authenticated`.
12. AC12: The three demo users can sign in with email and password through the local Auth API, and their JWT carries the expected `app_metadata.role` (and `customer_id` for customers).
13. AC13: `docs/qualifications.md` covers the four qualifications with who needs them, the demo use and a source link for each, and says why vaccination is stored as yes/no only.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1 | Command run (review) | Fresh `db:reset` twice in a row |
| AC2 | pgTAP | touching ranges, cancelled shift, other worker |
| AC3, AC4, AC5 | pgTAP (`set local role` + `request.jwt.claims`) | customer 1 vs 2 both ways, every hidden table |
| AC6, AC7 | pgTAP | 24 h boundary for urgency, requested start earlier than booking start, each rejection case |
| AC8, AC9 | pgTAP | same worker, override with reason, blank reason, request already approved, conflict rollback |
| AC10 | pgTAP, with `seed_demo` called with a fixed timestamp (including one near midnight and one in a DST-change week) | scenario facts as queries |
| AC11 | pgTAP | rows inserted before reset are gone, customer caller |
| AC12 | Manual / review: curl `auth/v1/token?grant_type=password`, decode the JWT | wrong password rejected |
| AC13 | Review | |

## Risks & open questions
- Writing to `auth.users` directly is a known Supabase pattern for seeds, but it depends on Auth's internal table shape. If a CLI update breaks it, the fallback is the Admin API script planned for 007.
- Scenarios 2 and 3 are "same day" only loosely: after an evening reset they move to the next morning (see Deviations). They are always under 24 h, which is what the logic depends on.
- JWT claims are read at sign-in; a changed `app_metadata` only applies after the next token refresh. The demo users' metadata never changes, so this does not matter here.
- The task and skill vocabulary is fixed in DB check constraints and must match 003's TS map. 003 imports the list from the generated types where possible.

## Verification
1. `npm run db:start`, `npm run db:reset`, `npm run db:types`, then lint, typecheck, test and build.
2. Quick SQL checks with `psql` against port 55322: the overlap insert fails with 23P01, row counts per role through `set local role authenticated` with fake claims, and one `assign_shift` happy path and one conflict.
3. Curl sign-in for the three demo users.
4. Hands-on checkpoint: the user browses the seeded data in Supabase Studio (http://127.0.0.1:55323), checks the four scenarios, and runs `select reset_demo()` as the supervisor in the SQL editor with claims set.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- Short-notice scenario times are moved into working hours: they start at the first time between 07:00 and 17:00 Helsinki at or after T + 4 h (scenario 2) and T + 5 h (scenario 3), otherwise 08:00 that morning or the next morning. The plan's "T + 4 h" could land at 03:00 after an evening reset. Worst case is about 20 h ahead, so they are always `short_notice`. The plan's "Risks" note about late-evening resets no longer applies.
- Scenario 3: the assigned cleaner's next shift starts 75 min after the original end (not 30 min), so the extended booking ends 15 min before it. This makes the travel buffer, not a plain overlap, the reason he is out, as the user's scenario describes. AC10 refers to the "Seed" section, which is updated.
- AC3: `anon` gets "permission denied" on every domain table (no table privileges at all), which is stricter than "0 rows".
- The vocabularies live in small immutable SQL functions (`allowed_qualifications()`, `allowed_skills()`, `allowed_tasks()`) used by the check constraints, so each list is written once.
- The RLS migration also sets default privileges so tables added by later migrations start with no API access and must be granted explicitly.
- `db:types` runs Prettier on the generated file (the CLI output is unformatted). The file is ignored by ESLint only, not by Prettier.
- Small internal seed helpers (`demo_local`, `demo_working_start`, `demo_week_days`, `demo_add_booking`) keep `seed_demo` readable; none is executable by API roles.
- `docs/qualifications.md` corrects two PROJECT-PLAN.md claims about turvallisuusselvitys (5-year validity, Turku guideline) that could not be confirmed from the sources checked.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->

**How to run:** Docker running, `npm run db:start`, `npm run db:reset` (migrations + seed), `npm run db:test` (pgTAP; test files go in `supabase/tests/*.sql`, none exist yet). Direct SQL: `docker exec -i supabase_db_Kotova-minidemo psql -U postgres -d postgres`. Auth API: `http://127.0.0.1:55321`, publishable key from `npx supabase status`.

**Simulating a user in SQL (pgTAP):** `set local role authenticated;` (or `anon`) plus
`select set_config('request.jwt.claims', '<json>', true);` where the JSON has `app_metadata.role` (`supervisor` | `customer`) and, for customers, `app_metadata.customer_id`. Use `sub` for `auth.uid()`.

**Fixed ids:**
- Demo users: supervisor `a0000000-0000-4000-8000-000000000001` (`tyonjohtaja@siivousdemo.test` / `demo-tyonjohtaja`), customer 1 user `...0002` (`asiakas1@siivousdemo.test` / `demo-asiakas1`), customer 2 user `...0003` (`asiakas2@siivousdemo.test` / `demo-asiakas2`).
- Customers: `c0000000-0000-4000-8000-000000000001` (customer 1), `...0002` (customer 2).
- Sites `b0000000-0000-4000-8000-00000000000N`: 1 kitchen Keskusta (hygieniapassi, c1), 2 office Pasila (c1), 3 office Espoo (c2), 4 care home Itakeskus (rokotussuoja_48, c2), 5 warehouse Pasila (tyoturvallisuuskortti, c2), 6 agency Keskusta (turvallisuusselvitys, c2), 7 kitchen Itakeskus (hygieniapassi, c1).
- Workers `e0000000-0000-4000-8000-00000000000N`: 1 Aino, 2 Mikko, 3 Sanna, 4 Timo, 5 Laura, 6 Elina, 7 Hanna, 8 Pekka, 9 Jussi.
- Scenario requests have no fixed ids: find them by kind and booking site (1: `move` at site 1; 2: `scope` at site 2; 3: `scope` at site 3; 4: `scope` at site 4).

**Tables (public):** `customers`, `sites`, `workers`, `worker_availability`, `reserve_slots`, `absences`, `bookings`, `shifts`, `change_requests`, `audit_log`, as described under "Data model". `change_requests.requested_tasks` is the full new task list, not only the added tasks. Exclusion constraint name: `shifts_no_overlap`. Open-request unique index: `change_requests_one_open_per_booking`.

**Functions callable by `authenticated`:**
- `assign_shift(p_request_id uuid, p_worker_id uuid, p_override_reason text default null) returns jsonb`: see "Approach". Non-supervisor raises SQLSTATE `42501`.
- `reset_demo() returns void`: supervisor only, else `42501`.
- `is_supervisor() returns boolean`, `my_customer_id() returns uuid` (RLS helpers).

**Internal (no execute for `anon` / `authenticated`, call as `postgres` in tests):** `seed_demo(p_now timestamptz)` (wipes and rebuilds all domain data relative to `p_now`; scenario requests get `urgency_at_creation` computed against `p_now`), `ensure_demo_users()`.

**Insert by a customer:** allowed columns are `booking_id, kind, requested_start, requested_duration_minutes, requested_tasks, customer_note`. Setting any other column is a privilege error (`42501`). Policy violations give `42501` "new row violates row-level security policy".

**Anon:** every domain table gives "permission denied" (`42501`), not empty results.

**Generated types:** `npm run db:types` writes `src/shared/supabase/database.types.ts`.

**Existing tests changed:** none.

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
All in pgTAP under `supabase/tests/`, run with `npm run db:test`. Each file runs in one transaction that is rolled back.
AC1, AC12 and AC13 are review checks (command run, curl, doc read), per the test plan.

**AC2: overlap guard** (`01_shift_overlap.test.sql`)
- Two active overlapping shifts for one worker: second insert fails with `23P01`.
- Touching ranges `[10,12)` and `[12,14)` for one worker: allowed.
- Same overlapping range for two different workers: allowed.
- Overlapping range where the existing shift is `cancelled`: allowed.
- Edge: re-activating that cancelled shift while the overlap exists fails with `23P01`.

**AC3 to AC5: read access** (`02_rls_read.test.sql`)
- AC3: `anon` select on each of the 10 domain tables is refused (`42501`).
- AC4: customer 1 sees exactly their own customer row, all and only their sites, bookings of those sites and their change requests (counts equal the true counts for customer 1); customer 2 the same for customer 2; neither sees a row of the other.
- AC4: each customer gets 0 rows from `workers`, `worker_availability`, `reserve_slots`, `absences`, `shifts`, `audit_log`.
- Edge: an authenticated user with no `app_metadata` (no role, no customer) sees 0 rows in every table.
- AC5: supervisor row count equals the true (postgres) row count for every domain table.

**AC6, AC7: customer insert of a change request** (`03_change_request_insert.test.sql`)
- AC6: customer 1 inserts a `move` request for a fresh future booking of their own: succeeds, `customer_id` is set to customer 1, status `new`, one `request_created` audit row for it.
- AC6 urgency: booking start `now() + 48 h`, requested start `now() + 72 h` gives `advance`; booking start `now() + 23 h 59 min` gives `short_notice`; booking exactly `now() + 24 h` gives `advance` (boundary, `< 24 h` only); booking at `now() + 48 h` with requested start `now() + 10 h` (earlier than the booking) gives `short_notice`.
- AC6: a `scope` request with only `requested_duration_minutes` succeeds.
- AC7 rejected: another customer's booking (`42501`); a booking that has started (`42501`); a `cancelled` booking (`42501`); a second open request on the same booking (`23505`); setting `status` (`42501`, column not granted); setting `customer_id` to another customer (`42501`); a `move` without `requested_start` (`23514`); an unknown task value (`23514`); edge: a `scope` with neither duration nor tasks (`23514`).
- AC7 rejected (after the fix): a `move` with a `requested_start` in the past (`42501`); an unknown booking id (`42501`, the same as another customer's booking, so existence is not revealed).
- AC7: `update` and `delete` on every domain table fail with `42501` for both customer and supervisor; edge: direct `insert` into `shifts` and `bookings` fails for the supervisor.

**AC8, AC9: `assign_shift`** (`04_assign_shift.test.sql`, own fixtures 60 days ahead so seed shifts cannot interfere)
- AC8 move to another worker: returns `ok: true` with a `shift_id`; old shift `cancelled`; exactly one active shift for the booking, for the new worker, with range = requested start + booking length; booking `during` updated; request `approved` with `decided_at`; exactly one `assigned` audit row.
- AC8 scope (duration + tasks): new range = booking start + requested duration; booking `tasks` = requested tasks.
- AC8 same worker who holds the original shift (seeded scenario 2): `ok: true`, that worker's one active shift for the booking has the extended range.
- AC8 override with reason: one `override_assigned` audit row whose `details` contains the reason; no `assigned` row.
- AC8 edge: blank reason `'   '` is treated as no override (`assigned` row, no `override_assigned`).
- AC8 edge: a request in `awaiting_customer` can be assigned.
- AC9 conflict: worker with an overlapping active shift gives `{ok: false, error: "conflict"}`; old shift still active, no new shift for the booking, booking range and tasks unchanged, request still `new` with no `decided_at`; one `assign_conflict` audit row.
- AC9 errors: unknown request id gives `request_not_found`; an already approved request and a `rejected` request give `request_not_open`; unknown worker id gives `worker_not_found`.
- AC9 (after the fix): a request on a `cancelled` booking and a request on a booking that has already started give `booking_not_open`; neither booking gets an active shift and both requests stay `new`. The requested ranges are in the clean fixture days, so only the booking state can cause the error.
- AC9: a customer calling it raises `42501`; edge: an authenticated user with no role also raises `42501`.

**AC10: seed scenarios** (`05_seed_scenarios.test.sql`, `seed_demo` called as postgres with: a weekday morning, 23:50 (rounds past midnight), an evening reset (18:20), the Friday before the spring DST change (scenario 4 lands on the change day), the Friday before the autumn DST change, and `now()`). For each timestamp:
- The sites cover 4 areas (the travel buffer in S3 depends on areas differing); exactly 4 open requests, all customer-created scenario requests. (The static customer, site and worker counts were dropped after review: static data.)
- S1: booking at site 1 on D+3 09:00 to 12:00 Helsinki with an active shift; `move` request to D+4 13:00, `advance`. A worker with `hygieniapassi` and the skills is available (weekly pattern covers the new range, no absence, no overlapping shift) and has a past shift at site 1. A worker without `hygieniapassi` is otherwise available. A worker has an absence covering the new range.
- S2: booking at site 2 starts at or after T+4 h, inside 07:00 to 17:00 Helsinki, under 24 h after `p_now`, lasts 2 h, has an active shift; `scope` request to 180 min, `short_notice`. The assigned worker has no other active shift overlapping start to start+3 h 30 min, has the skills, and stays at or under contract minutes in that ISO week with the extension.
- S3: booking at site 3 starts at or after T+5 h, inside working hours, under 24 h, lasts 2 h; `scope` to 180 min, `short_notice`. The assigned worker's next active shift starts exactly 75 min after the original end, at a site in a different area. Another worker has a reserve slot covering the extended range, the skills, no overlap or absence, and is already above contract minutes in that ISO week.
- S4: booking at site 4 on D+2 10:00 to 13:00; `scope` request whose tasks include `tehodesinfiointi`, `advance`. Exactly two workers have `desinfiointi` and `rokotussuoja_48`: one has an overlapping active shift; the other has no overlap but would exceed contract minutes and has no covering reserve slot. At least one of them has weekly availability in the next 3 days.
- With `now()`: S2 and S3 start under 24 h ahead, S1 and S4 more than 24 h ahead.

**AC11: `reset_demo`** (`06_reset_demo.test.sql`)
- As supervisor, after adding a customer and a booking, approving a scenario request, changing a demo password and a customer's `app_metadata`: the added rows are gone, all 4 scenario requests are `new` again, the password matches the demo password again, the metadata is restored, and one `demo_reset` audit row exists.
- A customer calling `reset_demo()` gets `42501`.
- `anon` and `authenticated` cannot execute `seed_demo` or `ensure_demo_users` (`42501`).

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| AC2: overlapping active shifts for the same worker are rejected | `shifts_no_overlap`: `during with &&` to `during with =` | Yes: no exception | Yes |
| AC3: anon cannot read (10 tables) | RLS migration: `grant select ... to authenticated, anon` | Yes: all 10 caught no exception | Yes |
| AC4: customer N sees exactly its own sites | `sites_select`: `customer_id = my_customer_id()` to `customer_id is not null` | Yes: both customers and the no-role edge | Yes |
| AC5: supervisor reads all rows of workers | `workers_select` using `(false)` | Yes | Yes |
| AC6: a booking exactly 24 h ahead is advance | urgency trigger `< interval '24 hours'` to `<=` | Yes | Yes |
| AC7: insert for a booking that has started is rejected | insert policy: `lower(b.during) > now()` to `true` | Yes: no exception | Yes |
| AC8: the booking range and tasks match the request | `assign_shift`: booking `tasks` kept as before | Yes | Yes |
| AC8: one override_assigned audit row with the reason | `assign_shift`: audit action always `assigned` | Yes: both override tests | Yes |
| AC9: a customer calling assign_shift gets 42501 | `assign_shift`: role check `if false` | Yes: both role tests (and the conflict tests, as the customer call then reassigned) | Yes |
| AC9: one assign_conflict audit row | conflict handler logs `assigned` instead | Yes | Yes |
| AC10: S3 next shift 75 min after the original end, other area | seed: Timo's next shift 45 min later (`3 h 45 min`) | Yes: for all 6 reset times | Yes |
| AC11: demo password and app_metadata restored | `reset_demo`: `perform ensure_demo_users()` to `null` | Yes: both tests | Yes |
| AC7: a move with a requested start in the past is rejected (after fix) | insert policy: dropped the `requested_start > now()` line | Yes: no exception, and the row count test also failed | Yes |
| AC7: an unknown booking id is rejected like another customer's booking (after fix) | trigger: back to `raise ... using errcode = '23503'` | Yes: caught 23503, wanted 42501 | Yes |
| AC9: a request on a cancelled booking gives booking_not_open (after fix) | `assign_shift`: `status <> 'scheduled'` to `false` | Yes: returned ok true, plus the no-shift check | Yes |
| AC9: a request on a booking that has started gives booking_not_open (after fix) | `assign_shift`: `lower(during) <= now()` to `false` | Yes: returned ok true, plus the no-shift check | Yes |

Each mutation was applied to the migration file, followed by `supabase db reset` and the one test file, then `git checkout` and `git diff --exit-code`. A final `db reset` and full `npm run db:test` (312 tests) passed afterwards. The four checks marked "after fix" were done the same way after commit `1ffeec1`; a final `db reset` and full `npm run db:test` (317 tests) passed afterwards, and application code is identical to `1ffeec1`.

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->

Checked on 2026-12-02 against `51bb7a3..b9c4ef8`. Ran: lint, typecheck, `npm test` (13 passed), build (ok), `db:reset` twice in a row (ok), `db:types` (regenerated file identical to the committed one), `db:test` (312 passed, no skipped tests). AC12: curl sign-in for the three demo users returns a JWT with the expected `app_metadata` (role, and `customer_id` for customers); a wrong password gives `invalid_credentials`. AC13: `docs/qualifications.md` covers all four with sources and the yes/no reason. Mutation checks re-run: urgency `<` to `<=` fails "AC6: a booking exactly 24 h ahead is advance"; conflict audit action `assign_conflict` to `assigned` fails "AC9: one assign_conflict audit row". Both restored, `git diff --exit-code` clean, full `db:test` passes afterwards. Deviations are reasonable and justified.

- [should-fix] supabase/migrations/20261202000002_rls.sql:69: the customer insert policy accepts any `requested_start`, including the past. Reproduced as customer 1: a `move` of their D+5 booking to `now() - 3 days` is accepted (`short_notice`). PostgREST is reachable directly with the publishable key and the customer's JWT, so this policy is the real boundary, and `assign_shift` (functions.sql:114) would then place the booking and shift in the past and count those hours. → Add `and (change_requests.requested_start is null or change_requests.requested_start > now())` to the `with check`, and an AC7 test case "a move with a requested start in the past is rejected (42501)".
- [nit] supabase/migrations/20261202000003_functions.sql:26: the security definer trigger raises `23503 booking ... not found` for an unknown booking id but RLS gives `42501` for someone else's booking, so any signed-in user can tell whether a booking id exists. Low impact with random UUIDs. → Leave `customer_id` null when the booking is not found and let the RLS check reject it with the same `42501`.
- [nit] supabase/migrations/20261202000003_functions.sql:112: `assign_shift` does not check that the booking is still `scheduled` or not yet started. Supervisor only, so not a security issue, but 006 relies on it. → Either return a typed error (`booking_not_open`) or note in 006's plan that the caller checks it.
- [nit] supabase/migrations/20261202000003_functions.sql:340: `v_s3_day` calls `demo_working_start(v_t + 5 h)` again instead of using `v_s3_start`. → `(v_s3_start at time zone 'Europe/Helsinki')::date`.
- [nit] supabase/tests/05_seed_scenarios.test.sql:99: "seed has 2 customers, 7 sites in 4 areas, 9 workers" asserts static seed sizes (testing.md "Do NOT test": static data). The scenario facts already prove what matters. → Drop the fact, or keep only the 4 areas part if travel-buffer scenarios depend on it.

**Verdict: Changes requested**

## Fix log
<!-- /fix: each finding and how it was resolved. -->

Fixed on 2026-12-02 by a session that neither implemented nor reviewed 002.

- [should-fix] rls.sql:69, past `requested_start` accepted: fixed. The insert `with check` now also requires `requested_start is null or requested_start > now()`. Checked by hand as customer 1: a move to `now() - 3 days` gives `42501`, a move to `now() + 3 days` is accepted. Approach and AC7 updated. **Test needed:** AC7 case "a move with a requested start in the past is rejected (42501)", left to the test session.
- [nit] functions.sql:26, unknown booking id gave `23503`: fixed. The trigger now leaves `customer_id` null and returns, so RLS rejects it with the same `42501` as another customer's booking (checked by hand). AC7 updated. **Test suggested:** AC7 case "an unknown booking id is rejected (42501)".
- [nit] functions.sql:112, `assign_shift` did not check the booking: fixed. After locking the booking it returns `{ok: false, error: "booking_not_open"}` when the booking is `cancelled` or has started (both checked by hand as the supervisor). Approach and AC9 updated. **Tests suggested:** AC9 cases for a cancelled and a started booking.
- [nit] functions.sql:340, `v_s3_day` recomputed `demo_working_start`: fixed, now derived from `v_s3_start`. The seed scenario tests still pass.
- [nit] tests/05_seed_scenarios.test.sql:99, static seed sizes asserted: not changed here, because test changes belong to the test session. **Test change needed:** drop that fact (or keep only the 4 areas part).

Ran after the fix: `db:reset` (ok), `db:types` (generated file unchanged), `db:test` (312 passed), lint, typecheck and `npm test` (13 passed). No new bugs noticed.

## Review (re-review after fix)
<!-- Phase 4, second pass by a session that wrote neither the code, the tests nor the fix. -->

Checked on 2026-12-02 against `51bb7a3..fccb968` (full diff read). Ran: lint, typecheck, `npm test` (13 passed), build (ok), `db:reset` twice in a row (ok), `db:types` (regenerated file identical to the committed one), `db:test` (317 passed, no skipped tests). AC12: curl sign-in for the three demo users returns a JWT with the expected `app_metadata` (role, and `customer_id` for customers); a wrong password gives `invalid_credentials`. AC13 unchanged since the first review.

Earlier findings, all resolved and verified in the code and tests:
- [should-fix] past `requested_start`: rls.sql:74 now requires `requested_start is null or requested_start > now()`; covered by "AC7: a move with a requested start in the past is rejected".
- [nit] unknown booking id: functions.sql:28 leaves `customer_id` null, so RLS gives the same `42501`; covered by "AC7: an unknown booking id is rejected like another customer's booking".
- [nit] `assign_shift` booking state: functions.sql:117 returns `booking_not_open` for a cancelled or started booking; covered by the two AC9 `booking_not_open` tests plus the "no shift, request still new" check.
- [nit] `v_s3_day` recomputation: functions.sql:347 now derives it from `v_s3_start`.
- [nit] static seed sizes: the test now asserts only the 4 areas the S3 travel buffer relies on.

Mutation checks re-run by this session: dropping the `requested_start > now()` line from the insert policy fails "AC7: a move with a requested start in the past is rejected" (and the no-rows check); removing `or lower(v_booking.during) <= now()` from `assign_shift` fails "AC9: a request on a booking that has started gives booking_not_open" (and the no-shift check). Both restored with `git checkout`, `git diff --exit-code` clean, then `db reset` and full `db:test` (317) passed.

New findings (none blocking):
- [nit] supabase/migrations/20261202000003_functions.sql:121: `booking_not_open` checks the booking's current start, but not the requested start. A `move` to an earlier time that stays open until that time has passed is still assigned, placing the booking and shift in the past. Supervisor only, and 006's UI will normally not offer it. → Also return `booking_not_open` (or a `requested_start_past` code) when `v_start <= now()`, or make 006's plan state that the caller checks it.
- [nit] supabase/migrations/20261202000001_schema.sql:130: the kind check allows a `scope` request to carry `requested_start`, and `assign_shift` then moves the booking, so "scope" can silently be a move too. → Add `and requested_start is null` to the `scope` branch, or document that a scope request may also move the start.
- [nit] CHANGELOG.md:14: the "Fixed" entry describes fixes to functionality that is itself unreleased (#002 is still under Added). → Fold it into the #002 "Added" entry, or keep it if the project prefers recording review fixes separately.

**Verdict: Approved**
