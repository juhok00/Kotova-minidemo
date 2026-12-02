# 003: Matching logic

**Status:** Done
**Branch:** feature/003-matching

(Approved by the user in chat on 2026-12-02. Choices made in chat: override allowed for hours, travel and availability; scoring weights depend on urgency.)

## Goal
A pure TypeScript module, `src/features/matching/`, that tells the supervisor views (005, 006) how urgent a request is, which cleaners can take the changed booking (ranked, each with a Finnish explanation), which cleaners are near-matches and whether each can be overridden, and the 3 nearest alternative slots when nobody fits.

## Scope
- `src/shared/time/`: Helsinki time helpers (DST-safe local times, ISO weekday, ISO week range, Finnish time formatting).
- `src/features/matching/`: urgency and queue order, task-to-skill map, request resolution (new range and tasks), hard constraints, hours model, soft scoring with per-tier weights, Finnish explanations, near-matches with overridability, alternative slots. Public API only through `index.ts`.
- New dependencies `date-fns` (^4.4) and `@date-fns/tz` (^1.5): already chosen in the project plan for Helsinki time and ISO weeks; doing DST by hand is error prone.
- ESLint `no-restricted-imports` rule for `src/features/matching/**`: no `@supabase/*`, `react`, `next`, `@/shared/supabase`. Makes the "pure" rule enforceable.
- CHANGELOG entry.

## Out of scope
- Reading rows from Supabase and mapping them to these types (including parsing `tstzrange` strings): 005.
- Any UI, Server Action or RPC (004 to 006). The override itself and its reason storage stay in `assign_shift`.
- In-progress split with a continuation shift (stretch). Urgency still returns `in_progress` for a started booking.
- Real travel times (one constant 30 min buffer, area string equality only).
- Unit tests: written by the test session.

## Approach

### Domain types (`types.ts`)
Plain values with `Date` objects, no DB rows.
- Vocabularies as `as const` arrays plus unions, identical to the DB `allowed_*()` lists: `Skill`, `Qualification`, `Task`.
- `TimeRange { start: Date; end: Date }`, half-open `[start, end)`, like the DB.
- `MatchRequest { bookingId; site: { id; area; requiredQualifications }; range: TimeRange; tasks: Task[]; currentWorkerId: string | null; urgency: UrgencyTier; now: Date }`.
- `WorkerData { id; name; skills; qualifications; contractMinutesPerWeek; availability: { isoWeekday; startLocal: 'HH:mm'; endLocal: 'HH:mm' }[]; reserveSlots: TimeRange[]; absences: { range; reason }[]; shifts: { bookingId; siteId; area; range }[] }`. `shifts` holds active shifts only (past and future); the caller filters out cancelled ones.

### Request resolution (`request.ts`)
`resolveRequestedRange(booking, request)`: start = `requestedStart ?? booking.start`, duration = `requestedDurationMinutes ?? booking duration` (the same rule as `assign_shift`). `resolveRequestedTasks`: `requestedTasks ?? booking.tasks`.

### Urgency and queue (`urgency.ts`)
`computeUrgency(originalStart, requestedStart | null, now)`: `in_progress` if `now >= originalStart`; else `short_notice` if `min(originalStart, requestedStart) - now < 24 h`; else `advance` (exactly 24 h is `advance`, matching the DB trigger). `compareQueueItems(a, b)` on `{ urgency, affectedStart }`: in progress, then short notice, then advance; then earliest `affectedStart`. Finnish labels: `Käynnissä`, `Lyhyt varoitusaika`, `Ennakkoon`.

### Hard constraints (`constraints.ts`, `hours.ts`, `tasks.ts`, `qualifications.ts`)
Shifts with `bookingId === request.bookingId` are ignored everywhere (that shift is cancelled by `assign_shift`; this is what lets the current cleaner absorb an extension, scenario 2).

| Code | Rule | Overridable |
|---|---|---|
| `unavailable` | Range not fully inside one weekly availability window (Helsinki weekday and local times of `range.start`) and not fully inside one reserve slot | yes |
| `absent` | Any absence overlaps the range | no |
| `overlap` | Any other shift overlaps the range (touching ends are fine) | no (DB refuses) |
| `travel_buffer` | A shift at a site in a different `area` ends less than 30 min before the start, or starts less than 30 min after the end. Exactly 30 min is fine. Same area: no buffer | yes |
| `missing_skill` | Required skills (union of `TASK_SKILLS` for the tasks) not all in `worker.skills` | no |
| `missing_qualification` | `site.requiredQualifications` not all in `worker.qualifications` | no |
| `over_weekly_cap` | Week total above `HARD_WEEKLY_CAP_MINUTES` (48 h), reserve or not | yes |
| `over_contract` | Week total above `contractMinutesPerWeek` and the range is not inside a reserve slot | yes |

`TASK_SKILLS`: `perussiivous` to `perus`, `ikkunanpesu` to `ikkunat`, `lattianhoito` to `lattiat`, `keittiosiivous` to `keittio`, `tehodesinfiointi` to `desinfiointi`.

Week total: minutes of the worker's shifts that fall inside the ISO week (Monday 00:00 to next Monday 00:00 Helsinki) containing `range.start`, clipped to the week, excluding the booking's own shift, plus the full new range. Over means strictly greater.

### Scoring (`scoring.ts`)
Every candidate gets a 0 to 100 integer score (near-matches too, used for their order). Each factor is all or nothing except fairness.

| Factor | Condition | advance | short_notice, in_progress |
|---|---|---|---|
| fairness | not in reserve: `weight * max(0, 1 - weekMinutesBefore / contract)` (0 if contract is 0) | 40 | 10 |
| familiarity | at least one shift at this site that ended before `now` | 30 | 20 |
| continuity | `worker.id === currentWorkerId` | 20 | 40 |
| reserve | range fully inside a reserve slot | 10 | 30 |

`weekMinutesBefore` is the week total without the new range. Reserve volunteers never get the fairness factor, so a high week total cannot push them down.

### Ranking (`rank.ts`)
`rankCandidates(request, workers) => { eligible: RankedCandidate[]; nearMatches: NearMatch[] }`.
- `RankedCandidate { workerId; name; score; explanation: string[]; weekMinutes; inReserve }`.
- `NearMatch` adds `violations: { code; overridable; text }[]` and `canOverride` (true when every violation is overridable).
- Eligible: no violations, sorted by score desc, then name (`fi` collation), then id.
- Near-matches: everyone else, sorted by `canOverride` first, then fewer violations, then score desc, then name, then id.

### Explanations (`explain.ts`, Finnish, no dashes, decimal comma, hours with at most one decimal)
Eligible lines, in this order when they apply:
- `Nykyinen siivooja`
- `Kohde tuttu (1 aiempi käynti)` / `Kohde tuttu (3 aiempaa käyntiä)`
- `Ilmoittautunut reserviin` or, above contract, `Lisätyö, ilmoittautunut reserviin, 22/20 h`
- non-reserve: `Tunteja tällä viikolla 6/30 h` (week total including the new range)

Violation texts:
- `Ei työaikaa tähän aikaan eikä reserviä`
- `Poissa: loma` (or `Poissa` with an empty reason)
- `Päällekkäinen vuoro klo 11.00 alkaen (Pasila)`
- `Siirtymäaika liian lyhyt: seuraava vuoro alkaa klo 14.15 (Pasila), väliä 15 min, vaaditaan 30 min` (or `edellinen vuoro päättyy klo 9.45 ...`)
- `Puuttuu taito: ikkunat, keittiö`
- `Puuttuu pätevyys: hygieniapassi (asiakkaan vaatimus)`; labels: `hygieniapassi (asiakkaan vaatimus)`, `turvallisuusselvitys`, `työturvallisuuskortti`, `rokotussuoja (tartuntatautilaki 48 §)`
- `Ylittää sopimustunnit 2 h:lla, ei suostumusta (22/20 h)`
- `Ylittää 48 h viikkorajan (50/48 h)`

Near-match explanations list the violation texts first, then the eligible-style lines.

### Alternative slots (`alternatives.ts`)
`findAlternativeSlots(request, workers) => { start; end; bestWorkerId }[]` (at most 3). Same duration as `request.range`. Candidate starts: every 30 min in Helsinki local time from 07:00, with the slot ending by 21:00, on each calendar day from 3 days before to 3 days after `request.range.start` (Helsinki), not earlier than `now + 2 h`, excluding the requested start itself. A slot is kept when `rankCandidates` for it has at least one eligible cleaner (`bestWorkerId` is the top one). The 3 nearest by `|start - requested start|`, earlier first on ties. 006 re-runs ranking when the customer picks.

### Time helpers (`src/shared/time/helsinki.ts`)
`HELSINKI_TZ`, `helsinkiLocal(date, 'HH:mm')`, `addHelsinkiDays`, `isoWeekdayInHelsinki`, `isoWeekRangeInHelsinki`, `formatHelsinkiClock` (`9.45`), built on `TZDate` from `@date-fns/tz`.

Rejected alternative: doing matching in SQL. TS is easier to test, explain and unit-test with fixed times; the DB keeps only overlap and access as hard guards.

## Files to touch
- New: `src/shared/time/helsinki.ts`, `src/shared/time/index.ts`
- New: `src/features/matching/` `types.ts`, `tasks.ts`, `qualifications.ts`, `request.ts`, `urgency.ts`, `hours.ts`, `constraints.ts`, `scoring.ts`, `explain.ts`, `rank.ts`, `alternatives.ts`, `index.ts`
- Edit: `package.json` (+ lockfile), `eslint.config.mjs` (restricted imports), `CHANGELOG.md`

## Acceptance criteria
1. AC1: `computeUrgency` returns `in_progress` when `now >= originalStart`, `short_notice` when `min(originalStart, requestedStart) - now` is under 24 h, else `advance`; exactly 24 h is `advance`; a requested start earlier than the original counts.
2. AC2: Sorting with `compareQueueItems` puts in progress before short notice before advance, and within a tier the earlier `affectedStart` first.
3. AC3: `resolveRequestedRange` and `resolveRequestedTasks` follow the `assign_shift` rule (requested start or booking start; requested duration or booking duration; requested tasks or booking tasks). Required skills are the union of `TASK_SKILLS` for the tasks.
4. AC4: Availability: a range fully inside one weekly window on its Helsinki weekday passes, including in the week clocks change (last Sunday of March and of October); one minute outside fails with `unavailable` unless the range is fully inside a reserve slot. Any overlapping absence gives `absent` with its reason.
5. AC5: Another shift overlapping the range gives `overlap`; touching ranges do not; the booking's own shift is ignored.
6. AC6: A shift in a different area with a gap under 30 min before or after gives `travel_buffer`; a gap of exactly 30 min, or any gap in the same area, does not.
7. AC7: Missing skills and missing site qualifications give `missing_skill` and `missing_qualification`, naming every missing item.
8. AC8: Hours: the week total counts only the ISO week (Helsinki) of the range start, clipped to it, without the booking's own shift, plus the new range. Above contract inside a reserve slot is eligible; above contract outside a reserve gives `over_contract`; above 48 h gives `over_weekly_cap` even inside a reserve; equal to the limit is fine.
9. AC9: `rankCandidates` returns cleaners with no violations as `eligible` and all others as `nearMatches`. `overridable` is true exactly for `unavailable`, `travel_buffer`, `over_contract`, `over_weekly_cap`; `canOverride` is true only when all of a near-match's violations are overridable. Orders follow "Ranking".
10. AC10: Scores follow the weights table for the request's urgency tier; a reserve volunteer gets no fairness factor and is not ranked lower for a high week total; equal scores are ordered by name, then id; the same input always gives the same output.
11. AC11: Every eligible candidate and near-match has a non-empty Finnish explanation using the texts under "Explanations", with hours as `22/20 h` or `1,5 h`; no explanation contains an em or en dash.
12. AC12: `findAlternativeSlots` returns at most 3 slots with the requested duration, on the 30 min Helsinki grid between 07:00 and 21:00, within 3 calendar days of the requested start, none before `now + 2 h`, none equal to the requested start, each with at least one eligible cleaner (`bestWorkerId` = top-ranked), nearest first; an empty list when nothing qualifies.
13. AC13: With inputs shaped like the four seed scenarios (plan 002), where "near-match for X" means X is among its violations: scenario 1, Aino is first, Sanna is a near-match for `hygieniapassi`, Pekka for `absent`, Mikko for `overlap`; scenario 2, Sanna is first with `Nykyinen siivooja`; scenario 3, Laura is first with `Lisätyö, ilmoittautunut reserviin`, Timo is a near-match for `travel_buffer` with `canOverride`; scenario 4, no eligible cleaner, Pekka is a near-match for `over_contract` with `canOverride`, Elina for `overlap` without it, and alternative slots are found.
14. AC14: `npm run lint` fails if a file under `src/features/matching/` imports `@supabase/*`, `react`, `next` or `@/shared/supabase`.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1, AC2 | unit | exactly 24 h, requested earlier than original, now = start |
| AC3 | unit | move only, scope with duration only, tasks only |
| AC4 | unit | DST weeks (March and October), window end exactly at range end, reserve covering only part |
| AC5, AC6 | unit | touching shifts, 29/30/31 min gaps both sides, same area, own booking's shift |
| AC7 | unit | several missing items, no requirements |
| AC8 | unit | week boundary Sunday to Monday, shift crossing midnight into a new week, equal to contract, equal to 48 h, reserve above 48 h |
| AC9, AC10 | unit | ties, contract 0, all near-matches, mixed overridable |
| AC11 | unit | 1 vs several visits, empty absence reason, dash scan over all outputs |
| AC12 | unit | now + 2 h cutoff, 21:00 end, day with no slots, DST day |
| AC13 | unit, fixtures built from the 002 seed description with a fixed `now` | |
| AC14 | review (temporary import, run lint, revert, `git diff` clean) | |

## Risks & open questions
- The TS vocabularies duplicate the DB `allowed_*()` lists; a change to one needs the other. Noted in a comment in `types.ts`.
- Weekly hours attribute a shift crossing Sunday midnight by clipping to the week; the new range is counted fully in its start week. Simplification, said in KUVAUS (007).
- Availability does not combine two windows or a window plus a reserve slot; a range must fit one of them. Keeps the rule explainable.
- Checkpoint has no UI: the demonstration is a scratchpad script (run with `npx tsx`, not added to the project) that prints the ranking for the four scenario fixtures.

## Verification
1. `npm install`, then `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
2. Temporarily add `import 'react'` in a matching file, confirm `npm run lint` fails, revert, `git diff` clean.
3. Checkpoint: run the scratchpad demonstration script and show the user the ranked lists, near-matches with override flags and alternative slots for scenarios 1 to 4.
4. Changelog entry, handoff section, commit `feat(003): matching logic`, then start `/write-tests 003` in a new session (per the user's chaining preference).
---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- Added `src/features/matching/ranges.ts` (range overlap, containment and minute helpers) so `constraints.ts` and `hours.ts` share them without importing each other. Internal only.
- When the hours rules both fail (above 48 h and above contract without reserve), both violations are listed, as the constraint table reads literally.
- `travel_buffer` reports only the neighbouring shift with the smallest gap; `overlap` reports the earliest overlapping shift.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->

**How to run:** pure TypeScript, no DB or app needed. Unit tests go next to the code (`src/features/matching/*.test.ts`, `src/shared/time/*.test.ts`) and run with `npm test`. Use fixed `Date` values (UTC instants), never the real clock. Other features import from `@/features/matching` (the `index.ts`) only.

**`@/shared/time`** (Europe/Helsinki):
- `HELSINKI_TZ`
- `helsinkiLocal(day: Date, clock: string): Date`: the instant at Helsinki wall-clock `clock` (`'HH:mm'` or `'HH:mm:ss'`, `'24:00'` = end of day) on the Helsinki calendar day of `day`.
- `addHelsinkiDays(date, days)`: whole Helsinki calendar days, same local time.
- `isoWeekdayInHelsinki(date)`: 1 (Mon) to 7 (Sun).
- `isoWeekRangeInHelsinki(date)`: `{ start, end }`, Monday 00:00 to next Monday 00:00 Helsinki.
- `formatHelsinkiClock(date)`: `'9.45'`, `'13.00'`.

**`@/features/matching`:**
- Types: `Skill`, `Qualification`, `Task` (and arrays `SKILLS`, `QUALIFICATIONS`, `TASKS`), `TimeRange { start; end }` (half-open), `UrgencyTier`, `MatchRequest`, `WorkerData`, `WeeklyAvailability`, `WorkerShift`, `Violation { code; overridable; text }`, `ViolationCode`, `RankedCandidate`, `NearMatch`, `RankingResult`, `AlternativeSlot`, `BookingForRequest`, `ChangeRequestFields`, `QueueItem`, `ScoreWeights`. Shapes as in "Approach". `WorkerData.shifts` are active shifts only.
- `computeUrgency(originalStart, requestedStart | null, now): UrgencyTier`; `URGENCY_LABELS`.
- `compareQueueItems(a: QueueItem, b: QueueItem): number` (for `Array.prototype.sort`).
- `resolveRequestedRange(booking: { range; tasks }, request: { requestedStart; requestedDurationMinutes; requestedTasks }): TimeRange`; `resolveRequestedTasks(booking, request)`.
- `TASK_SKILLS`, `requiredSkillsForTasks(tasks)`, `SKILL_LABELS`, `QUALIFICATION_LABELS`.
- `rankCandidates(request: MatchRequest, workers: WorkerData[]): { eligible: RankedCandidate[]; nearMatches: NearMatch[] }`. `RankedCandidate.score` is an integer 0 to 100, `weekMinutes` is the ISO-week total including the new range, `inReserve` says whether the range is fully inside a reserve slot.
- `findAlternativeSlots(request, workers): AlternativeSlot[]` (at most 3, `{ start, end, bestWorkerId }`).
- Constants: `HARD_WEEKLY_CAP_MINUTES` (2880), `TRAVEL_BUFFER_MINUTES` (30), `OVERRIDABLE_CODES`, `SCORE_WEIGHTS`. `formatHours(minutes)` gives `'1,5'`, `'22'`.

**Seed scenario fixtures (AC13):** build them from the "Seed" section and the `seed_demo` comments of plan 002 (`docs/plans/002-db-rls-seed.md`, `supabase/migrations/20261202000003_functions.sql`), with a fixed `now`. Every violation of a near-match is listed, so a cleaner can have more than the one named in AC13 (for example Pekka in scenario 1 is both `absent` and `over_contract`).

**Lint rule (AC14):** `eslint.config.mjs` restricts imports in `src/features/matching/**`.

**Existing tests changed:** none.

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
Time helpers (`src/shared/time/helsinki.test.ts`, support for AC4, AC8, AC12):
- `helsinkiLocal` gives the right instant in winter (UTC+2) and summer (UTC+3), and `24:00` is the next local midnight.
- `addHelsinkiDays` keeps the local clock across the March and October DST changes.
- `isoWeekdayInHelsinki` uses the Helsinki day (Sunday 23.30 local is 7 even when UTC is still Sunday, Monday 00.30 local is 1 while UTC is Sunday).
- `isoWeekRangeInHelsinki` returns Monday 00.00 to next Monday 00.00 local, also for a DST week (167 h or 169 h long).
- `formatHelsinkiClock` gives `9.45` and `13.00`.

Matching (`src/features/matching/*.test.ts`):
- AC1: in progress when now equals the start and after it; short notice at 23 h 59 min; advance at exactly 24 h; a requested start earlier than the original (under 24 h) makes it short notice; a later requested start does not change an advance tier.
- AC2: sorting a mixed list gives in progress, short notice, advance, earliest `affectedStart` first inside a tier.
- AC3: move only (new start, same duration and tasks); duration only (same start); tasks only; both null keeps the booking; required skills are the union, without duplicates, for several tasks.
- AC4: range exactly filling a window passes; one minute past the window end fails with `unavailable`; wrong weekday fails; passes in the last week of March and October with a Sunday window (DST day) and a window on the next Monday; one minute outside a window but fully inside a reserve slot passes; a reserve slot covering only part of the range does not help; an overlapping absence gives `absent` with `Poissa: loma`, an empty reason gives `Poissa`; an absence that only touches the range does not.
- AC5: overlapping shift gives `overlap` with its start and area in the text; a shift that touches start or end does not; the booking's own shift overlapping the range is ignored.
- AC6: different area, gaps 29 min before and after give `travel_buffer` (texts name the clock and gap); 30 and 31 min do not; same area with 0 min gap does not; the booking's own shift is ignored.
- AC7: several missing skills named in one text (`ikkunat, keittiö`); missing qualification uses the label; no required skills or qualifications passes.
- AC8: week total counts only shifts of the ISO week of the range start (Sunday shift before a Monday range not counted); a shift crossing Sunday midnight into the range week counts only its part after Monday 00.00; own booking shift not counted; equal to contract passes; one minute above contract without reserve gives `over_contract`; above contract inside reserve is eligible; equal to 48 h passes inside reserve; above 48 h inside reserve gives `over_weekly_cap`; `weekMinutes` includes the new range.
- AC9: eligible vs near-match split; `overridable` per code; `canOverride` false when one violation is not overridable; near-match order (overridable first, then fewer violations, then score); all workers near-matches gives an empty eligible list.
- AC10: scores for each tier match the weights table (fairness partial value, familiarity only for past shifts at the site, continuity, reserve); reserve volunteer with a high week total gets no fairness and is not ranked below on that; contract 0 gives no fairness and no crash; equal scores sorted by name then id; same input twice gives equal output, and input order does not matter.
- AC11: `Nykyinen siivooja`, `Kohde tuttu (1 aiempi käynti)` vs `(3 aiempaa käyntiä)`, `Ilmoittautunut reserviin`, `Lisätyö, ilmoittautunut reserviin, 22/20 h`, `Tunteja tällä viikolla 6/30 h`, over contract and over cap texts with decimal comma (`1,5 h`); near-match explanation starts with violation texts; every output string scanned for em/en dashes and non-empty.
- AC12: at most 3 slots, all the requested duration, on the 30 min grid, start at or after 07.00 and end by 21.00 Helsinki, within 3 calendar days, not before now + 2 h, not equal to the requested start, nearest first with earlier on ties, `bestWorkerId` is the top eligible for that slot; empty list when no worker can ever qualify.
- AC13: the four seed scenarios with a fixed `now`, as described in AC13.
- AC14: checked by the reviewer (temporary import plus lint), not a unit test.

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| AC1 exactly 24 h is advance | `urgency.ts`: `< SHORT_NOTICE_LIMIT_MS` to `<=` | yes | yes |
| AC1 requested start earlier counts | `urgency.ts`: ignore `requestedStart` (`Infinity`) | yes | yes |
| AC1 in_progress when now equals start | `urgency.ts`: `>=` to `>` | yes | yes |
| AC2 queue order | `urgency.ts`: reverse `affectedStart` order | yes | yes |
| AC3 tasks change | `request.ts`: always `booking.tasks` | yes | yes |
| AC3 move keeps duration | `request.ts`: always `booking.range.start` | yes | yes |
| AC3 skills union without duplicates | `tasks.ts`: drop the `Set` | yes | yes |
| AC4 other weekday does not count | `constraints.ts`: weekday check to `true` | yes | yes |
| AC4 reserve slot covers range | `constraints.ts`: drop the `!inReserve` guard | yes | yes |
| AC4 overlapping absence | `constraints.ts`: absence lookup never matches | yes | yes |
| AC4 empty absence reason | `explain.ts`: always `Poissa: <reason>` | yes | yes |
| AC5 touching shifts | `ranges.ts`: `<` to `<=` in `rangesOverlap` | yes | yes |
| AC5 own booking shift ignored | `constraints.ts`: keep the booking's own shift | yes | yes |
| AC5 overlapping shift | `constraints.ts`: never push `overlap` | yes | yes |
| AC6 30 min gap is fine | `constraints.ts`: `< TRAVEL_BUFFER_MINUTES` to `<=` | yes | yes |
| AC6 same area needs no buffer | `constraints.ts`: drop the same-area skip | yes | yes |
| AC6 previous shift text | `constraints.ts`: side always `after` | yes | yes |
| AC7 missing skills | `constraints.ts`: never push `missing_skill` | yes | yes |
| AC7 missing qualification | `constraints.ts`: never push `missing_qualification` | yes | yes |
| AC8 only the ISO week counts | `hours.ts`: clip to all time instead of the week | yes | yes |
| AC8 own booking not counted | `hours.ts`: keep the booking's own shift | yes | yes |
| AC8 above contract in reserve | `hours.ts`: drop `!inReserve` | yes | yes |
| AC8 equal to contract | `hours.ts`: `>` to `>=` for contract | yes | yes |
| AC8 exactly 48 h | `hours.ts`: `>` to `>=` for the cap | yes | yes |
| AC9 canOverride | `rank.ts`: `every` to `some` | yes | yes |
| AC9 near-match order | `rank.ts`: drop the violation-count comparison | yes (after strengthening the test: first run survived because scores already gave the same order) | yes |
| AC10 Finnish name order | `rank.ts`: collator `fi` to `en` | yes | yes |
| AC10 reserve gets no fairness | `scoring.ts`: drop the `inReserve` check | yes | yes |
| AC10 short_notice weights | `scoring.ts`: short_notice uses the advance weights | yes | yes |
| AC10 familiarity only for past shifts | `constraints.ts`: count future shifts too | yes | yes |
| AC11 one past visit text | `explain.ts`: singular form for 2 visits | yes | yes |
| AC11 reserve above contract text | `explain.ts`: never `Lisätyö` | yes | yes |
| AC11 violation texts first | `rank.ts`: swap explanation order | yes | yes |
| AC11 decimal comma | `explain.ts`: drop the `.` to `,` replace | yes | yes |
| AC12 now + 2 h cutoff | `alternatives.ts`: `>=` to `>` | yes | yes |
| AC12 ends by 21:00 | `alternatives.ts`: check start instead of end | yes | yes |
| AC12 not 4 days after | `alternatives.ts`: loop to `+ 1` day | yes (after strengthening: first run survived) | yes |
| AC12 not 4 days before | `alternatives.ts`: start one day earlier | yes | yes |
| AC12 3 days after included | `alternatives.ts`: `<=` to `<` days | yes | yes |
| AC12 nearest, earlier on ties | `alternatives.ts`: later first on ties | yes | yes |
| AC12 requested start excluded | `alternatives.ts`: keep the requested start | yes | yes |
| AC12 bestWorkerId is top-ranked | `alternatives.ts`: last eligible instead of first | yes | yes |
| AC12 empty when nobody qualifies | `alternatives.ts`: count near-matches as eligible | yes | yes |
| AC13 scenario 4 (Pekka canOverride) | `constraints.ts`: `over_contract` not overridable | yes | yes |
| AC13 scenario 3 (Timo canOverride) | `constraints.ts`: `travel_buffer` not overridable | yes | yes |
| time: helsinkiLocal winter/summer | `helsinki.ts`: build the instant in UTC | yes | yes |
| time: ISO weekday in Helsinki | `helsinki.ts`: weekday from UTC | yes | yes |
| time: DST week length | `helsinki.ts`: week end = start + 7 x 24 h | yes | yes |

Mutations were applied and restored one at a time by a scratchpad script (not committed), which checked `git status --porcelain` before, `git diff --exit-code` after, and re-ran the test green. Final full run: all 48 mutations killed, `git diff --exit-code -- src` clean. The full suite also passes with `TZ=UTC` and `TZ=America/New_York`. AC14 (lint rule) is left to the reviewer as the test plan says. No bugs found.

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->
Reviewed `253e180..3f3024e` (implementation `38c283c`, hook fix `e06d8e3`, tests `3f3024e`) on 2026-12-02.

Checks run by the reviewer: `npm run lint`, `npm run typecheck`, `npm test` (9 files, 106 tests passed), `npm run build` (compiled), all exit 0. No skipped, `only` or `todo` tests.
Re-run mutation checks: `rank.ts` `every` to `some` for `canOverride` (2 AC9 tests failed), `hours.ts` cap `>` to `>=` (AC8 exactly 48 h test failed); both restored, `git diff --exit-code` clean, full suite green again.
AC14: a temporary `import 'react'` and a temporary `import ... from '@/shared/supabase/server'` in `types.ts` each made ESLint fail with `no-restricted-imports`; reverted, `git diff --exit-code` clean.
Plan conformance: AC1 to AC14 are implemented as written; the three recorded deviations are reasonable and internal. Every AC has tests named after it, edge cases from the test plan are present (DST weeks, 29/30 min gaps, week boundary, 48 h equality, now + 2 h cutoff, Finnish collation). No irrelevant tests found.

- [nit] eslint.config.mjs:31: the `@/shared/supabase` restriction only matches the alias, so a relative `../../shared/supabase/server` import would pass → add `**/shared/supabase`, `**/shared/supabase/*` to that pattern group.
- [nit] src/features/matching/request.ts:11: `MINUTE_MS` is defined again here although `ranges.ts` exports it → import it from `./ranges`.
- [nit] src/features/matching/rank.ts:16: the final tie-break returns `1` when two ids are equal, so the comparator is not symmetric for duplicate ids → `a.workerId.localeCompare(b.workerId)` or return 0 on equality (ids are unique in practice, so no behaviour change).
- [nit] docs/plans/003-matching.md (Deviations): the merged workflow-hook fix `e06d8e3` (`.claude/hooks/`, outside this plan, made with the user's OK) is on this branch but not mentioned in the plan → add one line under Deviations so the branch history is explained by the plan.

**Verdict: Approved**

## Fix log
<!-- /fix: each finding and how it was resolved. -->
