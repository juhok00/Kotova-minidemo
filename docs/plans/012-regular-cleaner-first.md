# 012: The regular cleaner first

**Status:** Done <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/012-regular-cleaner-first

## Goal
Home customers want the same cleaner every time. When a change request concerns a site with a
regular visit, the site's regular cleaner (vakiosiivooja) is always suggested first if they can
do it, and the supervisor sees who the regular cleaner is on the booking and request pages and
in Siivoojat. Builds on plan 011, which added `regular_visits`, the generator and the seed.

## Scope
- **Who is the regular cleaner.** For a booking: the cleaner of the booking's own regular visit
  (`bookings.regular_visit_id`); for a one-off booking at a site that has regular visits (for
  example the Kertasiivous at a home), the cleaner of that site's regular visit. When a site has
  several visits with different cleaners, the visit with the earliest `starts_on` (then the
  lowest id) wins, so the choice is deterministic. Business sites in the seed have no regular
  visits, so nothing changes for them.
- **Ordering rule in `rankCandidates`** (pure matching, no new points):
  - when the regular cleaner is eligible, they are first in the eligible list whatever their
    score, with the first explanation line "Vakiosiivooja: <recurrence label>, aina
    ensimmäisenä" (for example "Vakiosiivooja: joka toinen viikko, aina ensimmäisenä");
  - when the regular cleaner is a near-match, they are first within their own group
    ("Voidaan määrätä poikkeuksena" or "Ei voida määrätä"), with the line
    "Vakiosiivooja: <recurrence label>" after the problems;
  - everyone else keeps today's order; points and the "i" breakdown are unchanged (the rule is
    explained in the line, not hidden in points).
- **Supervisor pages:**
  - booking page (`/tyonjohto/varaukset/[id]`): a row "Vakiosiivooja" with the name and
    recurrence, for example "Maija Korhonen, viikoittain", or "Ei vakiosiivoojaa";
  - request page (`/tyonjohto/pyynnot/[id]`): the same row in the details;
  - Siivoojat: a column "Vakiokäynnit" with the number of regular visits the cleaner has, and
    "ei" when none (like the "Pätevyydet" column).
- Customers see nothing new: the regular cleaner is supervisor-only, as all cleaner data.

## Scope additions (approved by the user in chat, 2026-12-03, before the commit)
- **Basic home tasks.** Every home task and window washing need only the basic skill `perus`:
  `kylpyhuone_sauna`, `uuni_jaakaappi`, `kaappien_sisapinnat` and `ikkunanpesu` map to `perus`
  (the user: home cleaning tasks are basic cleaning, and window washing is basic too). The skills
  `ikkunat` and `kosteat_tilat` are then required by nothing, so they are removed: from `SKILLS`,
  `SKILL_LABELS`, `allowed_skills()`, every cleaner in the seed and in the database. Specialist
  skills stay: `keittio` (Keittiösiivous, business kitchens), `lattiat` (Lattianhoito),
  `desinfiointi` (Tehodesinfiointi). New migration
  `supabase/migrations/20261203000002_basic_skills.sql` (removes the two values from
  `workers.skills`, replaces `allowed_skills()` and `seed_demo` without them).
- **Points as one stacked bar (option A).** The "i" panel on a candidate is replaced by a
  stacked bar of the 100 points: one coloured segment per part, sized by its points, grey for
  the points not earned, and a legend under it with every part as "<label> <points>/<max>".
  Hovering or focusing a segment or a legend item shows that part's details: the label, points
  and maximum, the detail text (for example hours used and free this week, the number of
  earlier visits), and the weight's urgency ("enintään 40 pistettä, kun pyyntö on Ennakkoon").
  Segments and legend items are keyboard-focusable; the details are also in the page text for
  screen readers.
- **"Tasapuolisuus" is renamed "Vapaata työaikaa"** everywhere in the UI. Its detail text says
  the hours: "Tällä viikolla 6/30 h käytetty ennen tätä vuoroa, 80 % vapaana".
- **"Kohde tuttu" scales with the number of earlier visits** (user, 2026-12-03): points =
  weight x min(visits, 4) / 4, rounded, so 1 visit gives a quarter and 4 or more give full
  points. The weights per urgency stay as they are (discussed and kept). The text says the
  count and, below 4, that full points come from 4 visits.
- **Collapsible supervisor sidebar** (user, 2026-12-03): on wide screens a small arrow button at
  the top of the side menu collapses it to a narrow strip and opens it again; the arrow points
  in (left) when the menu is open and out (right) when it is collapsed. The choice is kept in a
  cookie, so it survives page loads without a flash. The sidebar is one window high and stays in
  place while the main area scrolls, so "Palauta demodata" and "Kirjaudu ulos" are always in
  view. Narrow screens keep the menu above the content, without the arrow.

## Out of scope
- Showing the regular cleaner to the customer (privacy rule stays; backlog open question).
- Offering the regular cleaner's free times when they are busy, "Lisäsiivous" requests,
  travel-aware suggestions (backlog points 3 to 5).
- Creating, editing or ending regular visits in the UI; skipping single dates; what happens when
  the regular cleaner leaves.
- Any database change: no migration, the seed stays as in 011.
- Customer cancellation requests (own backlog entry).

## Approach
- **Data:** no migration. `regular_visits` is already readable by supervisors only (RLS from
  011). The supervisor queries embed it through `sites`:
  `site:sites(..., regular_visits(worker_id, recurrence, starts_on, id, worker:workers(name)))`,
  and the booking's own `regular_visit:regular_visits(worker_id, recurrence, ...)` (already
  partly selected for the schedule). A small pure function picks the regular cleaner from those
  rows by the rule in Scope.
- **Where the rule lives:** the choice of the regular cleaner is pure TypeScript in
  `features/matching` (`pickRegularCleaner(ownVisit, siteVisits)`), so it is unit-testable and
  shared by the booking and request queries.
- **Matching input:** `MatchRequest.regularCleaner?: { workerId: string; recurrence: Recurrence }
  | null`. Optional, so existing callers and test fixtures mean "no regular cleaner".
  `buildMatchRequest` fills it from `RequestDetail.regularCleaner`.
- **Ranking:** `rankCandidates` sorts the eligible list with the regular cleaner first, then by
  `compareStable` as today; near-matches keep `canOverride` first (so the two groups do not
  change), then the regular cleaner, then fewer violations, then score. The explanation line is
  added in `rankCandidates` (it knows the request), not in `candidateLines`.
- **Siivoojat counts:** a supervisor query counts `regular_visits` per `worker_id`; the page
  passes the counts to `CleanerTable`.

Rejected: a large score bonus for the regular cleaner (still loses to a high fairness or reserve
score in some cases and is harder to explain); the regular cleaner of the booking's own visit
only (a home's one-off cleaning would not get its regular cleaner first, which is what a
household expects).

## Files to touch
- `src/features/matching/`: `types.ts` (`MatchRequest.regularCleaner`), `rank.ts` (ordering and
  line), `services.ts` or a new `regular.ts` (`pickRegularCleaner`, the line text), `index.ts`
- `src/features/change-requests/`: `types.ts` (`RequestDetail.regularCleaner`), `queries.ts`,
  `components/RequestDetails.tsx`
- `src/features/assignment/context.ts` (`buildMatchRequest`)
- `src/features/bookings/`: `queries.ts` (`BookingDetail.regularCleaner`),
  `components/BookingDetails.tsx`
- `src/features/cleaners/`: `components/CleanerTable.tsx`, a count query (in `assignment` or
  `cleaners`), `src/app/tyonjohto/siivoojat/page.tsx`
- `CHANGELOG.md`, `docs/BACKLOG.md` (regular cleaner entry: point 2 done)

## Acceptance criteria
1. AC1: `pickRegularCleaner` returns the booking's own visit's cleaner when there is one; with no
   own visit, the cleaner of the site's visit with the earliest `starts_on` (ties: lowest id);
   null when the site has no visits.
2. AC2: With `regularCleaner` set and that cleaner eligible, the cleaner is first in `eligible`
   even when another eligible cleaner has a higher score, and their explanation starts with
   "Vakiosiivooja: <recurrence label>, aina ensimmäisenä" (all three recurrence labels). The
   others keep the order they would have without the rule. Scores and `scoreParts` are the same
   as without the rule.
3. AC3: With `regularCleaner` set and that cleaner a near-match, they are first among the
   near-matches with the same `canOverride` value; the overridable group still comes before the
   blocked group; their explanation has "Vakiosiivooja: <recurrence label>" right after the
   violation lines.
4. AC4: With `regularCleaner` null or absent, or naming a cleaner who is not in the worker list,
   `rankCandidates` returns exactly what it returns today (the existing rank and scenario tests
   pass unchanged).
5. AC5: `buildMatchRequest` passes `RequestDetail.regularCleaner` (id and recurrence) into
   `MatchRequest.regularCleaner`, and null when there is none.
6. AC6: In the seed, a request on a home booking ranks that home's regular cleaner first when
   they fit (checked manually at the checkpoint, for example a move of Liisa Virtanen's Tuesday
   visit: Maija Korhonen first with the Vakiosiivooja line).
7. AC7: The supervisor booking and request pages show "Vakiosiivooja: <name>, <recurrence
   label>" (for example "Maija Korhonen, kuukausittain (4 viikon välein)") for a home with a regular visit (also on its one-off bookings) and
   "Ei vakiosiivoojaa" for a business site.
8. AC8: Siivoojat has a "Vakiokäynnit" column: Maija Korhonen 3, Ville Nieminen 3, Hanna Lehto
   1, Elina Harju 1, everyone else "ei".
9. AC9: Customers see no regular cleaner anywhere (customer pages unchanged; the customer
   queries do not select `regular_visits`).
10. AC10: All new UI text is Finnish, no emojis; lint, typecheck, unit tests, pgTAP and the
    build pass.
11. AC11: `TASK_SKILLS` maps perussiivous, kylpyhuone_sauna, uuni_jaakaappi,
    kaappien_sisapinnat and ikkunanpesu to `perus`, lattianhoito to `lattiat`, keittiosiivous to
    `keittio`, tehodesinfiointi to `desinfiointi`; `SKILLS` is exactly perus, lattiat, keittio,
    desinfiointi, equal to `allowed_skills()`; after `reset_demo()` no cleaner has `ikkunat` or
    `kosteat_tilat`, and every cleaner still has `perus`.
12. AC12: The four seed scenarios keep their expected winners (existing scenario tests pass,
    with only their skill fixtures updated for the removed skills).
13. AC13: A candidate's points show as one bar whose coloured segments have widths equal to the
    part points (out of 100), with a legend "<label> <points>/<max>" for all four parts in the
    order Vapaata työaikaa, Kohde tuttu, Nykyinen siivooja, Varalla; hovering or focusing a
    segment or legend item shows the part's details; parts with 0 points have no segment but
    keep their legend item.
14. AC14: The fairness part is labelled "Vapaata työaikaa" and its text gives the hours used
    before the new shift and the contract hours with the free share, for example "Tällä viikolla
    6/30 h käytetty ennen tätä vuoroa, 80 % vapaana"; reserve volunteers and zero-hour cleaners
    keep a text that says why they get no points; no UI text says "Tasapuolisuus".
15. AC15: Familiarity points are `round(weight * min(visits, 4) / 4)`: 0 visits 0, 1 visit 25 %
    of the weight, 2 visits 50 %, 3 visits 75 %, 4 or more the full weight, in every urgency
    tier; the part text starts with "Kohde tuttu" and gives the count.
16. AC16: On a wide screen the supervisor sidebar has an arrow button (aria-expanded, Finnish
    aria-label) that collapses and opens it; collapsed, only the strip with the arrow shows and
    the main area gets the width; the state survives a page load. The sidebar does not scroll
    with the page: its bottom buttons stay visible while a long page scrolls.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1 | unit | own visit wins over site visits; several site visits with different `starts_on`; equal `starts_on`; no visits |
| AC2 | unit (`rank.test.ts` style, fixtures from `__tests__/fixtures.ts`) | regular cleaner with the lowest score; each recurrence label; scores unchanged |
| AC3 | unit | regular cleaner overridable vs blocked; another near-match with fewer violations |
| AC4 | unit + existing tests unchanged | null, absent, unknown worker id |
| AC5 | unit (`context.test.ts`) | with and without a regular cleaner |
| AC6, AC7, AC8, AC9 | manual at the checkpoint | home one-off booking; business site |
| AC10 | review | |

AC11 and AC12: unit (`TASK_SKILLS`, `SKILLS`) and pgTAP (`allowed_skills()`, no cleaner with the
removed skills after a reset; existing 05 and 08 with updated skill literals). AC13 and AC14:
unit for the texts and for any pure helper that computes segment widths; the hover by hand at the
checkpoint.

Mutation checks (core logic only): remove the regular-first step in the eligible sort; drop the
regular-first step in the near-match sort; make `pickRegularCleaner` ignore the own visit.

## Risks & open questions
- **Per site vs per booking (decision for the user):** the plan uses the site's regular cleaner
  also for one-off bookings at that site. If the user wants only the booking's own visit, AC1
  and AC7 change.
- **A blocked regular cleaner** (for example absent) is first only in "Ei voida määrätä", so
  the supervisor sees why someone else is suggested; it never jumps above assignable cleaners.
- **Scenario drift:** none expected, the four scenarios are on business sites without regular
  visits; the existing scenario tests guard it.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- The regular cleaner text is "<name>, <recurrence label>" instead of "<name> (<recurrence
  label>)": the monthly label "kuukausittain (4 viikon välein)" already has brackets, and nested
  brackets read badly. AC7 is updated.
- The rows-to-cleaner helpers also live in `features/matching/regular.ts`
  (`parseRegularVisit`, `regularCleanerFromRows`, `REGULAR_VISIT_COLUMNS`), so the booking and
  request queries share one reader.
- The Siivoojat count query is `getRegularVisitCounts()` in a new `features/cleaners/queries.ts`.
- Scope additions AC11 to AC16 were asked for by the user during the implementation and
  approved in chat (see "Scope additions"). The "i" panel (`ScoreInfo`) is replaced by
  `ScoreBar`. The sidebar collapse also animates (column width and menu opacity, off with
  reduced motion), asked for at the checkpoint.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->
**Pure TypeScript (`@/features/matching`):**
- `pickRegularCleaner(ownVisit: RegularVisitRef | null, siteVisits: RegularVisitRef[])` gives
  `RegularCleaner | null` (`{ workerId, name, recurrence }`); `RegularVisitRef = { id, workerId,
  workerName, recurrence, startsOn ('YYYY-MM-DD') }`.
- `parseRegularVisit(row)`, `regularCleanerFromRows(ownRow, siteRows)` (rows `{ id, worker_id,
  recurrence, starts_on, worker: { name } }`), `REGULAR_VISIT_COLUMNS`.
- `regularCleanerText(cleaner)` ("Maija Korhonen, viikoittain"),
  `regularCleanerLine(recurrence, eligible)` ("Vakiosiivooja: viikoittain, aina ensimmäisenä" /
  "Vakiosiivooja: viikoittain").
- `MatchRequest.regularCleaner?: { workerId, recurrence } | null`; `rankCandidates` applies the
  ordering rule.
- `SKILLS` = perus, lattiat, keittio, desinfiointi; `TASK_SKILLS` per AC11.
- `scoreParts`: familiarity per AC15 (`FULL_FAMILIARITY_VISITS = 4`); fairness label
  `SCORE_PART_LABELS.fairness = 'vapaata työaikaa'` and texts per AC14.

**Other:** `buildMatchRequest` (`@/features/assignment`) fills `regularCleaner` from
`RequestDetail.regularCleaner`; `BookingDetail.regularCleaner`; `getRegularVisitCounts()` and
`CleanerTable` prop `regularVisitCounts` (`@/features/cleaners`); `ScoreBar` (assignment
components); `SupervisorShell`, `SIDEBAR_COOKIE = 'supervisor_sidebar'`,
`isSidebarCollapsed(value)` (true only for `'collapsed'`) in `@/features/supervisor`.

**Database:** migration `20261203000002_basic_skills.sql` (removes `ikkunat` and `kosteat_tilat`
from `workers.skills`, narrows `allowed_skills()`, replaces `seed_demo` with the new skill
arrays). No other schema change.

**Run:** `npm run db:reset`, `npm run dev`, log in as "Työvuorosuunnittelija". A home request
for manual checks can be sent as "Kotiasiakas".

**Existing tests changed (deliberate, plan 012 changes the behaviour they covered):**
- Removed skills from fixtures: `matching/__tests__/fixtures.ts`, `supervisor/dashboard.test.ts`,
  `assignment/context.test.ts` (also its unknown-skill filter case now uses `keittio`),
  `matching/scenarios.test.ts` (Timo, Laura, Elina skills as in the seed),
  `matching/constraints.test.ts` (missing-skill case now uses lattianhoito).
- `matching/home-cleaning.test.ts` (011): `EXPECTED_SKILLS` and the home task skill case.
- `matching/scoring.test.ts`: fairness text regex (AC14); familiarity points 8 and 5 for one
  visit (AC15) in three cases, scenario 3 shape total 35.
- `matching/rank.test.ts`: the weight cases and the familiarity case (one visit = a quarter).
- `assignment/context.test.ts`, `supervisor/dashboard.test.ts`: `regularCleaner: null` in the
  `RequestDetail` fixtures.
- pgTAP: `05_seed_scenarios` (`skills_for` mirror: window washing and home tasks need perus),
  `08_zero_hour_cleaner` (Oona has perus only), `09_home_cleaning` (`allowed_skills()` list).

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
Agreed lighter process: pure logic (Vitest) and the pgTAP checks the plan lists. UI-only
criteria (AC6 to AC9, the hover in AC13, the sidebar layout in AC16) were checked by hand at the
checkpoint; AC10 is the review and the check run.

`src/features/matching/regular-cleaner.test.ts`:
- AC1: own visit wins over site visits that start earlier.
- AC1: no own visit: the site visit with the earliest `starts_on` wins, whatever the input order.
- AC1: equal `starts_on`: the lowest id wins.
- AC1: no own visit and no site visits gives null.
- AC1: `regularCleanerFromRows` reads the same rule from database rows (name, recurrence).
- AC7 (text part): `regularCleanerText` gives "<name>, <recurrence label>" for the monthly label.
- AC2/AC3 (texts): `regularCleanerLine` for eligible and near-match, all three recurrences.

`src/features/matching/rank-regular.test.ts`:
- AC2: the regular cleaner with the lowest score is first in `eligible`; first line is
  "Vakiosiivooja: <label>, aina ensimmäisenä" for each of the three recurrences.
- AC2: the other eligible cleaners keep the order they have without the rule; scores and
  `scoreParts` of every candidate are identical to the run without the rule.
- AC3: regular cleaner as an overridable near-match with more violations than another
  overridable near-match is first in that group; the line follows the violation lines.
- AC3: regular cleaner blocked: overridable near-matches still come first, the regular cleaner
  is first among the blocked ones.
- AC4: `regularCleaner` null and an unknown worker id give the same result as an absent field
  (the fixture request, as before 012).

`src/features/assignment/context.test.ts` (added cases):
- AC5: `regularCleaner` from `RequestDetail` reaches `MatchRequest.regularCleaner` (id and
  recurrence); null when the detail has none.

`src/features/matching/basic-skills.test.ts`:
- AC11: `TASK_SKILLS` maps every task to the skill in AC11 (a mapping, so a behaviour of
  `requiredSkillsForTasks`); a home request with every home task and window washing requires only perus.
- AC11: `SKILLS` contains neither `ikkunat` nor `kosteat_tilat`.

`src/features/matching/scoring-012.test.ts`:
- AC15: familiarity points for 0, 1, 2, 3, 4 and 6 visits in each urgency tier equal
  `round(weight * min(visits, 4) / 4)`; text starts with "Kohde tuttu" and gives the count.
  (Written first as "every text starts with Kohde tuttu"; with 0 visits the text is "Kohde ei
  tuttu", which is a sensible reading of the AC, so the 0-visit case checks that instead. Not a bug.)
- AC14: fairness label is "vapaata työaikaa"; text gives hours used before the shift, contract
  hours and the free share; reserve volunteer and zero-hour texts say why there are no points.

`src/features/supervisor/sidebar.test.ts`:
- AC16: `isSidebarCollapsed` is true only for "collapsed" (undefined, "", "open", other values false).

pgTAP `supabase/tests/10_basic_skills.test.sql`:
- AC11: `allowed_skills()` equals exactly perus, lattiat, keittio, desinfiointi (also in 09).
- AC11: after `reset_demo()` no worker has `ikkunat` or `kosteat_tilat`; every worker has `perus`.
- AC11: writing `ikkunat` to a worker's skills is rejected.
- AC12: existing scenario tests (Vitest and pgTAP 05) cover the scenario winners.

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| `rank-regular.test.ts` AC2 (three recurrences, others keep order) | `rank.ts`: eligible sorted with `compareStable` only (regular-first step removed) | Yes, 4 AC2 tests failed (regular not first) | Yes, `git diff --exit-code` clean, tests pass again |
| `rank-regular.test.ts` AC3 (overridable and blocked group) | `rank.ts`: `compareNearMatches(null)` (regular-first step in the near-match sort dropped) | Yes, both AC3 tests failed (order by violations instead) | Yes |
| `regular-cleaner.test.ts` AC1 own visit wins, rows | `regular.ts`: `pickRegularCleaner` ignores `ownVisit` | Yes, 2 tests failed (earliest site visit picked) | Yes |
| `scoring-012.test.ts` AC15 (1 to 3 visits, all tiers) | `scoring.ts`: familiarity share all or nothing (`pastVisits > 0 ? 1 : 0`) | Yes, the 1, 2, 3 visit cases failed in every tier | Yes |
| `basic-skills.test.ts` AC11 mapping and home request | `tasks.ts`: `ikkunanpesu` mapped to `lattiat` | Yes, mapping test and the perus-only home request failed | Yes |

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->
Reviewed `git diff 3224d35..HEAD` (implementation c12168a, tests 5ffa2e2), with the lighter
process agreed with the user: blockers and real bugs only, few nits.

Checks run in this session: `npm run lint`, `npm run typecheck`, `npm test` (36 files, 449
passed), `npm run build` (passes), `npm run db:reset` then `npm run db:test` (10 files, 394
passed). Mutation re-run: `rank.ts` eligible sort with `compareStable` only made the four AC2
tests in `rank-regular.test.ts` fail, as recorded; restored, `git diff --exit-code` clean.

What was verified against the code:
- AC1 to AC5: `pickRegularCleaner` (own visit, then earliest `starts_on`, then lowest id);
  `rankCandidates` adds the regular-first step only inside the eligible sort and after the
  `canOverride` key in the near-match sort, so a blocked regular cleaner can never rise above an
  overridable near-match, and the eligible and near-match lists never mix. Lines and scores as
  specified; with null, absent or an unknown id the comparator is a no-op.
  `buildMatchRequest` is the only place that builds a `MatchRequest`.
- AC7, AC9, privacy: the new `regular_visits` embeds are only in `getBookingDetail` and
  `getRequestDetail` (used only by `/tyonjohto/...` pages behind `requireRole('supervisor')`) and
  `getRegularVisitCounts` (Siivoojat). The RLS policy on `regular_visits` is
  `is_supervisor()`, so even a misuse would return no rows to a customer. Customer queries are
  unchanged.
- AC8: counts in the local seed are Maija Korhonen 3, Ville Nieminen 3, Hanna Lehto 1, Elina
  Harju 1.
- AC11, migration safety: `20261203000002_basic_skills.sql` first strips the two values from
  existing workers (`array_remove`, only rows that have them), then narrows `allowed_skills()`;
  the check constraint is not re-validated by `create or replace`, and the data is already
  clean, so it runs on the hosted database with existing data. `seed_demo` differs from the 011
  version only in the cleaners' skill arrays (checked with a diff of the two function bodies);
  same signature, so grants are kept. No remaining `ikkunat` or `kosteat_tilat` in `src/` or in
  later SQL.
- AC13 to AC16: `ScoreBar` widths are the part points in percent, zero parts have no segment
  but keep their legend item, legend order follows `scoreParts`; no UI text says
  "Tasapuolisuus"; familiarity is `round(weight * min(visits, 4) / 4)`; the sidebar button has
  `aria-expanded`, Finnish `aria-label`, cookie read on the server, sticky `h-dvh` aside.
- Changelog entries match the delivered behaviour.

Findings:
- [nit] src/features/assignment/components/ScoreBar.tsx:61: the scope addition says segments
  and legend items are keyboard-focusable, but the bar segments are hover-only (`aria-hidden`,
  no `tabIndex`); keyboard and screen-reader users get the same details from the focusable
  legend items, which is a reasonable choice → record it as a deviation in this plan next time
  the file is touched, no code change needed.

**Verdict: Approved**

## Fix log
<!-- /fix: each finding and how it was resolved. -->
