# 011: Home cleaning: service types, home tasks, home customers and regular visits

**Status:** Done <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/011-home-cleaning

## Goal
The demo looks like what the company mostly does: home cleaning. Every booking has a service type
(Kotisiivous (vakiokäynti), Kertasiivous, Muuttosiivous, Ikkunanpesu, Toimitilasiivous), homes
have their own task list, and most customers are households with regular visits (weekly, every
other week or every 4 weeks) that show in the calendar and on the booking and customer pages.
The business sites and the four exception scenarios stay as they are.

"The regular cleaner always comes first in the suggestions" is the next plan,
`012-regular-cleaner-first.md` (the earlier regular visits draft, narrowed to that rule and to
showing the regular cleaner).

## Scope
- **Site kind:** every site is `koti` (home) or `toimitila` (business). The existing seven sites
  are `toimitila`.
- **Site type label (business sites, example only):** `sites.site_type`, a short description
  such as "Ravintolakeittiö", "Toimisto", "Hoivakoti", "Varasto", "Virasto"; null for homes. It is
  only shown, next to the site name; it never adds or changes requirements. Required
  qualifications stay on each site as today (the customer's own demands, set in the demo data).
- **Service type (palvelu), one per booking:** `kotisiivous` "Kotisiivous", `kertasiivous`
  "Kertasiivous", `muuttosiivous` "Muuttosiivous", `ikkunanpesu` "Ikkunanpesu" for homes;
  `toimitilasiivous` "Toimitilasiivous" for business sites. A booking generated from a regular
  visit is `kotisiivous` and is shown as "Kotisiivous (vakiokäynti): <schedule>", for example
  "Kotisiivous (vakiokäynti): joka toinen viikko, tiistaisin klo 9.00".
- **Tasks by site kind**, each with the skill it needs:
  - homes: `perussiivous` "Perussiivous" (skill `perus`; the form shows what it includes:
    imurointi, pölyt, lattiat, kylpyhuone ja wc, keittiön pinnat), `kylpyhuone_sauna`
    "Kylpyhuone ja sauna" (new skill `kosteat_tilat` "kosteat tilat"), `uuni_jaakaappi`
    "Uuni ja jääkaappi" (skill `keittio`), `ikkunanpesu` "Ikkunanpesu" (skill `ikkunat`),
    `kaappien_sisapinnat` "Kaappien sisäpinnat" (skill `perus`);
  - business sites: unchanged (`perussiivous`, `ikkunanpesu`, `lattianhoito`, `keittiosiivous`,
    `tehodesinfiointi`).
- **Regular visits (vakiokäynti):** table `regular_visits` (site, cleaner, recurrence `weekly` |
  `biweekly` | `every_4_weeks`, ISO weekday, local start time, duration, tasks, `starts_on`).
  Labels: "viikoittain", "joka toinen viikko", "kuukausittain (4 viikon välein)". Every 4 weeks
  keeps the visit on the same weekday, which is simpler to plan and explain than "the same date
  every month". A SQL function generates each visit's bookings and shifts for a date range;
  `seed_demo` uses it for 4 weeks back to 6 weeks ahead, so `reset_demo()` rebuilds them relative
  to now like the rest of the demo data.
- **Demo data:** 8 household customers named like ordinary people (for example "Liisa Virtanen";
  fictional, Esimerkki-style addresses, areas spread over the existing ones), one home each, all on regular visits (a mix of weekly,
  biweekly and every 4 weeks, 2 to 4 h, Perussiivous plus some extras), plus one-off home
  bookings in the coming weeks (one Kertasiivous, one Muuttosiivous, one Ikkunanpesu). Three new
  home cleaners hold most regular visits (skills from `perus`, `kosteat_tilat`, `keittio`,
  `ikkunat` in different mixes, no qualifications); two existing cleaners get one regular visit
  each so the groups mix. The business customers, their sites and shifts, and the four scenarios
  are unchanged.
- **Demo login:** a third customer account "Kotiasiakas" (`asiakas3@siivousdemo.test`, demo
  password in `demo-users.ts` like the other two) owning one of the homes.
- **Where it shows:**
  - customer view: each booking shows its service, a regular visit with its schedule
    (weekday and time included); the change form offers only the tasks of the site's kind;
  - supervisor booking and request pages: a "Palvelu" row with the same text;
  - Kalenteri: the hover card gets the service line; regular visit blocks get "vakiokäynti" in the
    subtitle;
  - Siivoojat: the three new cleaners, with the "kosteat tilat" skill label.

## Out of scope
- The regular cleaner first in the ranking, the "Vakiosiivooja" line, showing the regular cleaner
  anywhere (plan 012).
- Creating, editing, pausing or ending regular visits in the UI; skipping single dates.
- New request kinds (for example "Lisäsiivous") and customers ordering new bookings.
- Changing the service type in a change request (a request changes time, duration or tasks).
- Prices and the kotitalousvähennys.
- Requirements derived from the site type, and customers choosing required qualifications in a
  request (requirements stay on the site).
- The other "MY ADDITIONS" (customer form Takaisin, info button) and the README/KUVAUS plan.

## Approach
**One migration** `supabase/migrations/20261203000001_home_cleaning.sql`:
- `allowed_skills()` and `allowed_tasks()` replaced with the new lists (the existing check
  constraints call them); new `allowed_services()`, `allowed_recurrences()` and
  `tasks_for_site_kind(kind)` (the same lists as TypeScript, see below).
- `sites.kind text not null default 'toimitila' check (kind in ('koti', 'toimitila'))`.
- `sites.site_type text null check (site_type is null or btrim(site_type) <> '')`: a free
  description, set in the seed for the seven business sites (two kitchens "Ravintolakeittiö",
  two offices "Toimisto", "Hoivakoti", "Varasto", "Virasto").
- `bookings.service text not null default 'toimitilasiivous'` (checked against
  `allowed_services()`) and `bookings.regular_visit_id uuid null references regular_visits on
  delete set null`.
- `regular_visits` with RLS: supervisors read all; customers have no select policy, because the
  row names the cleaner (the rule "customers never see cleaner data" stays). Customers get the
  schedule of their own bookings through `my_booking_recurrences()`, a `security definer`
  function returning only `(booking_id, recurrence, iso_weekday, start_local)` for bookings of
  the caller's own sites (never the cleaner).
- The existing `change_requests_before_insert()` trigger also rejects requested tasks that are
  not in `tasks_for_site_kind(site.kind)`, so a crafted request cannot put a business task on a
  home (the app checks it first with a Finnish message).
- `generate_regular_bookings(p_from date, p_to date)`: for every visit and every date in the range
  that is `starts_on + n * step` (step 7, 14 or 28 days), inserts the booking (`service =
  'kotisiivous'`, `regular_visit_id`) and the cleaner's active shift, using `demo_local` for
  Helsinki local time, so DST is handled as elsewhere in the seed.
- `seed_demo(p_now)` replaced: the existing body unchanged (business sites get `kind`/`service`
  defaults), plus the home customers, sites, cleaners and their availability, the regular visits
  with `starts_on` relative to `p_now`, the call to `generate_regular_bookings`, and the one-off
  home bookings.
- `ensure_demo_users()` extended with `asiakas3` linked to one household customer.

**Scenario safety.** The new home cleaners work only at homes and have no qualifications, so
scenarios 1 and 4 cannot pick them (hygieniapassi, rokotussuoja and desinfiointi are needed). In
scenarios 2 and 3 (short notice) they could at most get fairness points (10 of 100), which cannot
beat the expected winners' continuity and reserve points; their availability is also mostly
outside the scenario hours. The two existing cleaners' visits are placed away from scenario
hours. The existing pgTAP scenario and reset tests and the unit scenario test must pass unchanged.

**App code.**
- `features/matching/types.ts`: `SKILLS`, `TASKS`, new `SERVICES`, `SITE_KINDS`, `RECURRENCES`
  and their types; `tasks.ts`: new labels and `TASK_SKILLS`, `TASKS_BY_SITE_KIND`,
  `tasksForSiteKind(kind)`, `PERUSSIIVOUS_INCLUDES`; new `services.ts`: `SERVICE_LABELS`,
  `RECURRENCE_LABELS`, `serviceLabel(service, schedule)` where `schedule` is `{ recurrence, isoWeekday, startLocal }`
  or null. Ranking and constraints do not
  change: tasks still map to skills.
- Change request: the schema takes the site's kind and refines the tasks with
  `tasksForSiteKind` ("Tehtävä ei kuulu tämän kohteen palveluihin."); the form lists only those
  tasks.
- Queries load `sites.kind`, `bookings.service` and the schedule (supervisor: from
  `regular_visits`; customer: from `my_booking_recurrences()`).

Rejected: a separate `customers.type` (the kind belongs to the place: one customer could have a
home and an office); storing the service only in the UI (it must survive a reset and show for
customers); "same date every month" for monthly (falls on varying weekdays).

## Files to touch
- `supabase/migrations/20261203000001_home_cleaning.sql` (new)
- `src/shared/supabase/database.types.ts` (regenerated)
- `src/features/matching/`: `types.ts`, `tasks.ts`, `services.ts` (new), `index.ts`
- `src/features/bookings/`: `queries.ts`, `components/BookingDetails.tsx`
- `src/features/change-requests/`: `queries.ts`, `types.ts`, `schemas.ts`, `actions.ts`,
  `components/ChangeRequestForm.tsx`, `components/RequestDetails.tsx`
- `src/app/asiakas/page.tsx`, `src/app/asiakas/pyynnot/uusi/page.tsx` (site kind to the form)
- `src/features/calendar/queries.ts`
- `src/features/auth/demo-users.ts`
- `CHANGELOG.md`, `docs/BACKLOG.md` (home cleaning entry done)

## Acceptance criteria
1. AC1: The vocabularies match: `SKILLS`, `TASKS`, `SERVICES`, `RECURRENCES` in TypeScript and
   `allowed_skills()`, `allowed_tasks()`, `allowed_services()`, `allowed_recurrences()` in SQL are
   the same lists in the same order, and `TASKS_BY_SITE_KIND` equals `tasks_for_site_kind()` for
   both kinds (unit test against literal lists, pgTAP against the same literals).
2. AC2: `tasksForSiteKind('koti')` is exactly perussiivous, kylpyhuone_sauna, uuni_jaakaappi,
   ikkunanpesu, kaappien_sisapinnat (in that order); `tasksForSiteKind('toimitila')` is exactly
   perussiivous, ikkunanpesu, lattianhoito, keittiosiivous, tehodesinfiointi; `kylpyhuone_sauna`
   needs `kosteat_tilat`, `uuni_jaakaappi` needs `keittio`, `kaappien_sisapinnat` needs `perus`.
3. AC3: `serviceLabel` with a schedule gives "Kotisiivous (vakiokäynti): viikoittain,
   maanantaisin klo 9.00", "Kotisiivous (vakiokäynti): joka toinen viikko, tiistaisin klo 13.30"
   and "Kotisiivous (vakiokäynti): kuukausittain (4 viikon välein), sunnuntaisin klo 10.00" (all
   seven weekdays in the "-isin" form: maanantaisin, tiistaisin, keskiviikkoisin, torstaisin,
   perjantaisin, lauantaisin, sunnuntaisin; time as "H.mm"); with null it gives "Kotisiivous",
   "Kertasiivous", "Muuttosiivous", "Ikkunanpesu", "Toimitilasiivous".
4. AC4: After `reset_demo()` there are 8 household customers with one `koti` site each and at
   least 8 regular visits; every generated booking has `service = 'kotisiivous'`, its
   `regular_visit_id` and exactly one active shift for the visit's cleaner; consecutive dates of
   a visit are 7, 14 or 28 days apart on its weekday, start at its local time (also across a DST
   change), and cover 4 weeks back to 6 weeks ahead of `now`.
5. AC5: The one-off home bookings (Kertasiivous, Muuttosiivous, Ikkunanpesu) exist in the coming
   weeks at `koti` sites, and every business booking has `service = 'toimitilasiivous'` at a
   `toimitila` site.
6. AC6: The four scenarios are unchanged: the existing pgTAP scenario test (05), reset test (06)
   and the unit scenario test pass without changes, and `reset_demo()` succeeds with no exclusion
   conflict for `now` at Monday 07:00, Wednesday 13:00, Friday 20:00 and Sunday 10:00.
7. AC7: RLS: customers cannot select `regular_visits`; `my_booking_recurrences()` returns only the
   caller's own bookings, with recurrence, weekday and start time and no cleaner data (empty for the supervisor's own call is fine; the supervisor reads
   `regular_visits` directly); each customer reads only their own sites and bookings.
8. AC8: A change request with a task outside `tasks_for_site_kind` of the booking's site is
   rejected by the database trigger; the app's schema rejects it first with "Tehtävä ei kuulu
   tämän kohteen palveluihin."
9. AC9: The login page has a third demo account "Kotiasiakas"; it sees its home and its regular
   bookings labelled with the schedule, for example "Kotisiivous (vakiokäynti): joka toinen
   viikko, tiistaisin klo 9.00"; its change form offers only the
   five home tasks, with the Perussiivous contents shown.
10. AC10: The supervisor booking and request pages show "Palvelu: <label>" (with the schedule for
    a regular visit) and the site type after the site name for business sites (for example
    "Palvelutalo Esimerkki (Hoivakoti)"); changing a site's type changes nothing in matching; Kalenteri hover cards
    show the service line and regular visit blocks have "vakiokäynti" in the subtitle.
11. AC11: Siivoojat lists the three new home cleaners with their skills, including the
    "kosteat tilat" label.
12. AC12: All new UI text is Finnish, no emojis; the E2E smoke test still passes.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1 | unit + pgTAP | order of the lists |
| AC2, AC3 | unit | each recurrence; each service; all seven weekdays; times like 9.00 and 13.30 |
| AC4, AC5 | pgTAP `09_home_cleaning.test.sql` | biweekly and every-4-weeks parity from `starts_on`; a DST week; first and last generated date |
| AC6 | existing pgTAP 05 and 06 unchanged; new reset at the four `now` values | |
| AC7 | pgTAP as customer1, customer3 and supervisor | |
| AC8 | pgTAP for the trigger; unit for the schema refine | business task on a home; home task on a business site |
| AC9, AC10, AC11 | manual at the checkpoint | |
| AC12 | review + smoke test | |

Mutation checks (core logic only): the step in `generate_regular_bookings` (14 to 7),
`tasksForSiteKind` (return all tasks), the site-kind check in the trigger (removed), the schema
refine (removed).

## Risks & open questions
- **Exclusion conflicts at reset:** a generated shift overlapping another shift of the same
  cleaner stops `reset_demo()`. Each cleaner's visits get distinct weekday/time slots, and the
  reset test runs at four different `now` values.
- **Scenario drift:** more cleaners and shifts change the queue's "Sopivia" counts and possibly
  the near-match lists; the scenario winners must stay, which the existing tests check.
- **Size:** this is a larger plan (migration, seed, vocabulary, several screens). Kept as one plan
  because the vocabulary, the data and the screens must change together.
- **Hosted database:** after the merge, `npx supabase db push --remote`, then "Palauta demodata"
  on the live site (the new demo account comes from `ensure_demo_users()`).

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- `matching/services.ts` also holds `parseService`, `parseSiteKind` and `parseSchedule`, which read
  the new database values; bookings, change-requests and calendar share them instead of each
  having a copy. Unknown values fall back to `toimitilasiivous` / `toimitila` / null.
- `regularScheduleText(schedule)` is exported as well ("joka toinen viikko, tiistaisin klo 9.00"),
  used by `serviceLabel`.
- Kalenteri regular-visit subtitle is "<cleaner>, vakiokäynti"; the hover card line is
  "Palvelu: <serviceLabel>".
- The change form's task check runs before the empty-selection check, so a business task on a
  home gives the site-kind message even if it is the only task.
- Raised at the checkpoint and moved to the backlog (not in this plan): customers requesting a
  cancellation.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->
**Pure TypeScript (`@/features/matching`):**
- `SKILLS`, `TASKS`, `SERVICES`, `RECURRENCES`, `SITE_KINDS` and types `Service`, `Recurrence`,
  `SiteKind`.
- `TASKS_BY_SITE_KIND`, `tasksForSiteKind(kind)`, `TASK_SKILLS`, `TASK_LABELS`, `SKILL_LABELS`,
  `PERUSSIIVOUS_INCLUDES`.
- `SERVICE_LABELS`, `RECURRENCE_LABELS`, `regularScheduleText(schedule)`,
  `serviceLabel(service, schedule | null)`, type `RegularSchedule = { recurrence, isoWeekday
  (1 = Monday), startLocal ('HH:mm' or 'HH:mm:ss') }`.
- `parseService(value)`, `parseSiteKind(value)`, `parseSchedule({ recurrence, iso_weekday,
  start_local } | null)`.

**Change requests (`@/features/change-requests`):** `parseChangeRequestForm(formData, booking,
now)` where `booking` now also needs `siteKind`; `FORM_MESSAGES.wrongSiteKind` =
"Tehtävä ei kuulu tämän kohteen palveluihin." on the `tasks` field.

**Database (migration `20261203000001_home_cleaning.sql`):** `allowed_services()`,
`allowed_recurrences()`, `tasks_for_site_kind(kind)`, `sites.kind`, `sites.site_type`,
`bookings.service`, `bookings.regular_visit_id`, table `regular_visits` (supervisor-only RLS),
`my_booking_recurrences()` (customers: own bookings only, no cleaner), the change request trigger
raising `23514` for tasks outside the site's kind, `generate_regular_bookings(p_from, p_to)`,
`seed_demo` and `ensure_demo_users()` (adds `asiakas3@siivousdemo.test`, customer
`c0000000-0000-4000-8000-000000000003`, Liisa Virtanen, one home with a weekly Tuesday 9.00 visit).
Seed facts: 10 customers (8 households, sites named "Koti, ..."), 13 cleaners (new: Maija
Korhonen, Ville Nieminen, Leena Mäkinen), 8 regular visits generated from 28 days back to 42
days ahead, 3 one-off home bookings by Leena (Kertasiivous D+8, Muuttosiivous D+10, Ikkunanpesu
D+12).

**Run:** `npm run db:reset`, `npm run dev`, demo login "Kotiasiakas" for the home customer.

**Existing tests changed:**
- `supabase/tests/02_rls_read.test.sql`: the fixture's distinct customer count 2 to 10 (8
  household customers added).
- `supabase/tests/08_zero_hour_cleaner.test.sql`: cleaner count 10 to 13 (three home cleaners).
- `src/features/assignment/context.test.ts`, `assignment/rules.test.ts`,
  `bookings/bookings.test.ts`, `supervisor/dashboard.test.ts`,
  `change-requests/schemas.test.ts`: fixtures got the new required fields (`service`,
  `schedule`, `kind`, `siteType`, `siteKind`) with business defaults; no assertion changed.

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
Unit (`src/features/matching/services.test.ts`, `tasks` cases in the same area,
`src/features/change-requests/schemas.test.ts`):
- AC1: `SKILLS`, `TASKS`, `SERVICES`, `RECURRENCES` equal literal lists in order (the same
  literals as the pgTAP test, so the two sides cannot drift apart).
- AC2: `tasksForSiteKind('koti')` and `('toimitila')` give the exact ordered lists;
  `TASKS_BY_SITE_KIND` agrees with them; the three new home tasks map to the right skills.
- AC3: `serviceLabel` with a schedule for each recurrence; all seven ISO weekdays in the "-isin"
  form; times 9.00, 13.30 and 10.00 (also from 'HH:mm:ss' input); with null schedule each of the
  five services gives its plain label.
- AC8: `parseChangeRequestForm` on a home booking with a business task (`lattianhoito`) fails on
  `tasks` with "Tehtävä ei kuulu tämän kohteen palveluihin."; a business booking with a home task
  (`kylpyhuone_sauna`) fails the same way; a home booking with home tasks passes.

pgTAP (`supabase/tests/09_home_cleaning.test.sql`):
- AC1: `allowed_skills()`, `allowed_tasks()`, `allowed_services()`, `allowed_recurrences()` and
  `tasks_for_site_kind('koti'|'toimitila')` equal the same literal lists in order.
- AC4: after `reset_demo(now)`: 8 customers with exactly one `koti` site each; at least 8 regular
  visits; every generated booking is `kotisiivous` with `regular_visit_id`, and has exactly one
  active shift for the visit's cleaner; for each visit, consecutive dates differ by its step
  (7/14/28), fall on its weekday, start at its local Helsinki time; first date is within 28 days
  before `now`, last within 42 days after; a reset with `now` in March checks the start time
  across the DST change.
- AC5: Kertasiivous, Muuttosiivous, Ikkunanpesu bookings exist after `now` at `koti` sites; every
  booking at a `toimitila` site is `toimitilasiivous` and every `toimitilasiivous` booking is at a
  `toimitila` site.
- AC6: `reset_demo()` lives with `now` at Monday 07:00, Wednesday 13:00, Friday 20:00 and Sunday
  10:00 (Helsinki).
- AC7: as customer1 and customer3, `regular_visits` returns 0 rows; `my_booking_recurrences()`
  returns rows only for the caller's own bookings (customer3 gets its weekly Tuesday visit,
  customer1 none of customer3's); its result has no cleaner column; customer3 sees only its own
  sites and bookings; supervisor reads all regular visits.
- AC8: inserting a change request with a business task on a home booking raises 23514; a home
  task on a business booking raises 23514; a valid home task insert succeeds.

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| 09 pgTAP "AC4 consecutive dates ... 7, 14 or 28 days apart" (DST and now) | `generate_regular_bookings`: biweekly step 14 to 7 (migration edited, `db:reset`) | Yes, tests 15 and 25 failed | Yes, `git diff --exit-code` clean, DB reset, 41/41 pass |
| 09 pgTAP "AC8 business task on a home" and "home task on a business booking" | trigger: site-kind check disabled (`if false and ...`) | Yes, tests 36 and 40 failed (37 also failed: the accepted business-task insert left an open request, blocking the next one) | Yes, clean, DB reset, 41/41 pass |
| `home-cleaning.test.ts` AC2 `tasksForSiteKind` (both kinds), `schemas.test.ts` AC8 | `tasksForSiteKind` returns all `TASKS` | Yes, 2 AC2 tests and 2 AC8 schema tests failed | Yes, clean, 50/50 pass |
| `schemas.test.ts` AC8 business task on a home / home task on a business site | schema refine removed (`if (false && ...)`) | Yes, both failed | Yes, clean, 50/50 pass |

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->
Reviewed `git diff 445af7f..HEAD` (f347fff implementation, ef5c326 tests) against the plan and the code.

Checks run in this session: `npm run lint`, `npm run typecheck`, `npm test` (31 files, 400 passed),
`npm run build` (compiled), `npm run db:reset` then `npm run db:test` (9 files, 389 passed). The E2E
smoke test was not run (it needs a running app and the access code); its login buttons
("Työvuorosuunnittelija", "Asiakas 2") do not collide with the new "Kotiasiakas" button.

Mutation re-run: `tasks_for_site_kind()` replaced in the local DB (no file edit) to return all
tasks; 09 failed tests 5, 6, 36, 37 and 40 as expected. DB reset afterwards, 389/389 pass,
`git diff --exit-code` clean.

What was checked:
- AC1 to AC8: covered by `home-cleaning.test.ts`, `schemas.test.ts` and `09_home_cleaning.test.sql`
  against literal lists; 05 and 06 and the unit scenario test are unchanged and pass.
- Migration: `regular_visits` has RLS on with a supervisor-only select policy and only a select
  grant (default privileges were revoked in 20261202000002, so no write grants leak);
  `my_booking_recurrences()` is `security definer`, `search_path = ''`, filters on
  `my_customer_id()` (empty for the supervisor), returns no cleaner column, and execute is revoked
  from public and anon; `generate_regular_bookings`, `demo_first_weekday` and
  `demo_add_home_booking` are revoked from the API roles. The trigger's site-kind check raises
  23514 only for the booking's own customer, so others still get RLS 42501 and learn nothing.
- DST: the generator steps over `timestamp` (no time zone) and builds times with `demo_local`, so
  local start times hold across 28.3.2027; the DST seed in 09 checks both sides.
- Customers never see cleaner data: customer queries select only `bookings` (service, site name
  and kind) plus the RPC; `regular_visit_id` is a bare uuid they cannot resolve.
- Seed safety: the new home cleaners have no qualifications; Hanna's Friday 7.00 to 9.00 and
  Elina's Thursday 17.30 to 19.30 visits do not overlap their scenario shifts; reset at the four
  `now` values succeeds.
- AC9 to AC11 were confirmed by the user at the hands-on checkpoint; the code paths
  (`BookingList`, `BookingDetails`, `RequestDetails`, Kalenteri subtitle and hover line,
  `SKILL_LABELS.kosteat_tilat`) match the plan. AC12: new UI text is Finnish, no emojis.
- Deviations are listed and reasonable. Changelog entry is accurate; BACKLOG updated; the
  cancellation request is a backlog item, not a finding.

Findings:
- [nit] supabase/migrations/20261203000001_home_cleaning.sql:160: `generate_regular_bookings` is
  not idempotent (a second call for an overlapping range would hit the exclusion constraint); it is
  only called from `seed_demo` after the truncate, so this is fine today → mention in its comment
  that it expects an empty range, if it is ever reused outside the seed.

**Verdict: Approved**

## Fix log
<!-- /fix: each finding and how it was resolved. -->
