# 012: The regular cleaner first

**Status:** Draft <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/012-regular-cleaner-first

> **To be rewritten when picked up (2026-12-03).** Plan 011 (`011-home-cleaning.md`) now
> delivers the data side of this draft: the `regular_visits` table, the generator, the seed with
> household regular visits, recurrence labels and the "vakiokäynti" display, with recurrence
> "every 4 weeks" instead of "first weekday of the month". What stays for this plan: the
> ordering rule (an eligible regular cleaner first, with the "Vakiosiivooja (...)" line; first
> among near-matches otherwise), the regular cleaner shown on the booking and request pages and
> in Siivoojat. (Showing the customer the weekday and time also moved to 011.) The
> sections below are the earlier draft, kept for reference.

## Goal
Regular customers have recurring visits (viikoittain, joka toinen viikko, kuukausittain) with a
fixed regular cleaner (vakiosiivooja). The visits are in the demo data and show in the calendars
and booking pages as "Vakiokäynti (viikoittain)", and when a change request concerns a site with
a regular cleaner, that cleaner always comes first in the suggestions if they can do it.

## Scope
- **Data model (new migration `20261202000006_regular_visits.sql`):**
  - table `regular_visits`: site, worker (the regular cleaner), `recurrence` ('weekly' |
    'biweekly' | 'monthly'), ISO weekday, start time (Helsinki), duration, tasks, `starts_on`,
    `active`;
  - `bookings.regular_visit_id` (nullable): which agreement a booking was generated from;
  - RLS: supervisors read `regular_visits`; customers do not (it names the cleaner);
  - a SQL function generates the bookings and shifts of an agreement for a date range:
    weekly = every week on that weekday; biweekly = every second week counted from `starts_on`;
    monthly = the first such weekday of each month.
- **Seed (`seed_demo` replaced):** four agreements, generated from 4 weeks back to 5 weeks ahead,
  chosen so that the four scenarios behave exactly as before:
  - Ravintola Esimerkki, keittiö: Aino Laine, viikoittain, the weekday of today, 9.00 to 12.00
    (keittiösiivous, perussiivous); it replaces the two one-off past visits that the seed has
    today, so "kohde tuttu" stays;
  - Esimerkki Oy:n toimisto: Sanna Koski, joka toinen viikko, 19.00 to 21.00 on the weekday of
    D+3 (never the scenario 2 day);
  - Palvelutalo Esimerkki: Hanna Lehto, kuukausittain, first Tuesday of the month, 7.00 to 9.00;
  - Ravintola Esimerkki Itä, keittiö: Mikko Virta, viikoittain, Monday 15.00 to 17.00.
- **Regular cleaner first (matching):** `MatchRequest.regularWorkerId`. In `rankCandidates`,
  when the regular cleaner is eligible they are placed first, whatever their score, with the
  first explanation line "Vakiosiivooja (viikoittain)"; when they are a near-match they are first
  among the near-matches with the same line. Scores and the "i" breakdown are unchanged (the
  rule is an ordering rule, explained in the line, not hidden in points).
- **Where it shows:**
  - calendars: generated shifts are a "Vakiokäynti" block (teal, own legend item), subtitle
    "Vakiokäynti (viikoittain)" (or "joka toinen viikko", "kuukausittain"); the hover card adds
    the line;
  - booking page: "Vakiokäynti: viikoittain, ma klo 9.00, vakiosiivooja Aino Laine";
  - request page: "Vakiosiivooja: Aino Laine (viikoittain)" in the details;
  - Siivoojat page: a "Vakiokäynnit" column with the number of agreements.

## Out of scope
- Creating, editing, pausing or ending agreements in the UI; skipping single dates.
- Suggesting times near the regular cleaner's visit to the customer (backlog).
- Showing the regular cleaner to the customer (privacy rule stays; backlog open question).
- A scoring weight for regular cleaners (the ordering rule replaces it).

## Approach
- Generation lives in SQL (same place as the seed), so `reset_demo()` rebuilds the regular
  bookings relative to now like every other row. Monthly uses "first <weekday> of the month",
  which is simple and explainable; rejected: same day-of-month (falls on weekends for weekday-only
  cleaners).
- Seed safety: the chosen times never overlap the scenario shifts of the same cleaner (the
  exclusion constraint would stop the reset), and none of the scenario facts in
  `05_seed_scenarios.test.sql` change; the pgTAP tests prove it.
- Matching stays pure: `buildMatchRequest` reads the site's regular cleaner from `RequestDetail`
  (`site.regularWorker`), loaded by `getRequestDetail` / `getOpenRequestDetails` from
  `regular_visits`.
- Calendar: the shift query also selects `booking.regular_visit_id` and the agreement's
  recurrence; tone `regular`.

## Files to touch
- `supabase/migrations/20261202000006_regular_visits.sql`, `src/shared/supabase/database.types.ts`
  (regenerated).
- `src/features/matching/`: `types.ts` (`regularWorkerId`, recurrence labels), `rank.ts`
  (ordering rule), `explain.ts` (line), `index.ts`.
- `src/features/change-requests/`: `queries.ts` and `types.ts` (`site.regularWorker`),
  `components/RequestDetails.tsx`.
- `src/features/assignment/context.ts` (`buildMatchRequest`).
- `src/features/calendar/`: `queries.ts`, `layout.ts` (tone), `components/CalendarBlock.tsx`,
  `components/CalendarLegend.tsx`.
- `src/features/bookings/`: `queries.ts`, `components/BookingDetails.tsx`.
- `src/features/cleaners/`: overview count and table column.
- `CHANGELOG.md`, `docs/BACKLOG.md` (mark the regular cleaner entry partly done).

## Acceptance criteria
1. AC1: After a reset there are four agreements as listed, and their bookings exist with
   `regular_visit_id` and an active shift for the regular cleaner: weekly every 7 days,
   biweekly every 14 days from `starts_on`, monthly on the first given weekday of each month,
   from 4 weeks back to 5 weeks ahead, at the right Helsinki times across a DST change.
2. AC2: The four scenarios behave as before: the existing pgTAP scenario tests pass unchanged,
   and the scenario rankings (Aino first in 1, Sanna first in 2, Laura first in 3, nobody in 4)
   still hold.
3. AC3: Customers cannot read `regular_visits` (RLS); supervisors can.
4. AC4: `rankCandidates` with `regularWorkerId` set: an eligible regular cleaner is first even
   with a lower score than others, with "Vakiosiivooja (...)" as the first explanation line; the
   rest keep score order; a regular cleaner who is a near-match is first among near-matches;
   with `regularWorkerId` null the result is exactly as before.
5. AC5: In scenario 1 (kitchen, Aino the regular cleaner) Aino is first with the
   "Vakiosiivooja (viikoittain)" line.
6. AC6: Kalenteri and Testikalenteri show the generated visits as "Vakiokäynti" blocks with the
   recurrence in the subtitle and hover card; the legend has "Vakiokäynti".
7. AC7: The booking page of a generated booking shows the recurrence, weekday and time and the
   regular cleaner; the request page shows "Vakiosiivooja: <nimi> (<toistuvuus>)" when the site
   has one; Siivoojat shows each cleaner's number of agreements.
8. AC8: All new text Finnish, no emojis; the smoke test still passes.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1, AC2, AC3 | pgTAP (new `08_regular_visits.test.sql`; existing 05 unchanged) | biweekly parity, month starting on the weekday, DST week, customer select |
| AC4, AC5 | unit (`rankCandidates`) | regular not eligible, regular already first by score, null |
| AC6, AC7 | manual at the checkpoint; E2E optional | |
| AC8 | review + smoke test | |

## Risks & open questions
- A wrong generated time could overlap a scenario shift and stop `reset_demo()` with an
  exclusion error; the pgTAP reset test catches it, and the times are picked away from scenario
  hours.
- More shifts change cleaners' week hours, which could shift fairness scores; scenario facts are
  re-checked by the existing tests.
- The hosted database needs `npx supabase db push --remote` and "Palauta demodata" after the
  merge.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->

## Fix log
<!-- /fix: each finding and how it was resolved. -->
