# 010: Back links that return to the calendar, one calendar that fits the screen

**Status:** Done <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/010-back-links-calendar-fit

## Goal
A supervisor who opens a booking or request from Kalenteri or Testikalenteri gets back to the
same calendar view (week, month, open day, cleaner filter) with one click, also after assigning
or rejecting. Testikalenteri stays on one screen on a laptop: opening a week no longer makes
the page scroll. Plus the two review nits left from #009.

## Scope
- A `paluu` query parameter on the booking page (`/tyonjohto/varaukset/[id]`) and the request
  page (`/tyonjohto/pyynnot/[id]`), validated on the server: only paths under `/tyonjohto/`.
- Calendar blocks in both calendars (Kalenteri and Testikalenteri) link with `paluu` set to the
  current calendar URL (path and query).
- The back link reads "Takaisin kalenteriin" when `paluu` is a calendar path, "Takaisin" for any
  other valid `/tyonjohto/` path, and "Takaisin jonoon" (to `/tyonjohto`) when `paluu` is missing
  or invalid. The same link is used in the "Varaus määrätty" confirmation box.
- `paluu` survives the request page's actions (assign, override, reject, and their error
  redirects) through a hidden form field, validated again in the server action.
- The request link on the booking page (`BookingDetails`) passes the booking page's `paluu` on,
  so calendar -> booking -> request -> back still ends in the calendar.
- Testikalenteri fills the window height on screens `md` and wider, with no page scrolling:
  week rows share the height; when a week is open, the other weeks shrink to compact rows and
  the open week takes the rest, with its hour grid scrolling inside it only when the space is
  too small.
- Nit 1: `CalendarBlock.tsx` uses the line text as the React key of the hover card lines;
  use the line index (the lines are a fixed, ordered list built per item).
- Nit 2: in `WeekGrid.tsx` a body column that is both today and the selected day gets two
  background classes; give each column exactly one (today wins, like in the header).

## Out of scope
- `paluu` from other lists (Siivoojat, Etusivu "Tänään", Tapahtumat). They keep their links;
  the target page shows "Takaisin jonoon" as today. Easy to add later with the same helper.
- Making Kalenteri (the week page) fit the screen; only Testikalenteri was asked for.
- Scrolling the open week to the first shift automatically (needs client JavaScript; the grid
  starts at 07:00 and the scaled hours make that mostly unnecessary).
- `history.back()` (rejected in the backlog: breaks on a direct open or a new tab).
- The customer-side "Takaisin" with unsaved-changes confirmation (its own backlog item).

## Approach
**Return path helper (pure, `src/shared/navigation/returnPath.ts`).**
- `safeReturnPath(value: unknown): string | null` returns the value only when it is a string of
  at most 300 characters matching `^/tyonjohto/[A-Za-z0-9/_-]*(\?[A-Za-z0-9=&%._-]*)?$` and has
  no `..` segment and no `//`. Everything else (absolute URLs, `//evil.example`, backslashes,
  `/tyonjohtoX`, `/asiakas`, `#`, arrays) gives `null`. A whitelist of characters is simpler to
  explain and test than trying to normalise URLs; our own calendar URLs only use these
  characters (dates, `yyyy-MM`, uuids).
- `withReturnPath(href, returnPath)` appends `paluu=<encodeURIComponent(returnPath)>` with `?`
  or `&` as needed; with `null` it returns `href` unchanged.
- `backLink(returnPath)` returns `{ href, label }`: the validated path and "Takaisin kalenteriin"
  for `/tyonjohto/kalenteri` and `/tyonjohto/testikalenteri` (with or without a query),
  "Takaisin" for other valid paths, and `{ href: '/tyonjohto', label: 'Takaisin jonoon' }` for
  `null`.
- A small `BackLink` component in `src/shared/ui/` renders it, used by the booking page, the
  request page and `AssignmentConfirmation`.

Placed in `shared/` because three features (bookings, assignment, calendar) and two routes use
it and it has no domain knowledge beyond the `/tyonjohto/` prefix. Rejected: a cookie or
`Referer` header (invisible, breaks with new tabs and is not explainable from the URL).

**Calendar links.** Both calendar pages build their own current URL (they already build
`weekHref` / `monthHref`) and pass it as `returnPath` to `WeekGrid` / `MonthGrid`, which pass it
to `CalendarBlock`; the block links to `withReturnPath(item.href, returnPath)`. `queries.ts` is
unchanged. On Testikalenteri the return path includes `paiva`, so the same week opens again.

**Actions.** `CandidateList`, `NearMatchList` (assign button and override form) and `RejectForm`
get an optional `returnPath` prop and send it as a hidden `paluu` field. The actions read
`safeReturnPath(formData.get('paluu'))` and the path builders in `assignment/rules.ts`
(`assignedPath`, `rejectedPath`, and the error path) take an optional return path and add
`paluu` to the query. Nothing is trusted from the form without validation.

**Testikalenteri layout.** The supervisor layout stays as it is for every other page. On
Testikalenteri the page content is wrapped in a column with
`md:h-[calc(100dvh-4rem)]` (the layout's `py-8`) and `flex flex-col`, with the header, hint and
legend at natural height and `MonthGrid` as `flex-1 min-h-0`. In `MonthGrid`:
- no week open: each week row is `flex-1` (minimum about 3.5 rem), so six rows share the space;
- a week open: the closed rows are compact (one line: day number and small count badges with
  screen-reader text), and the open week's section is `flex-1 min-h-0` with the `WeekGrid` inside
  a vertical scroll container.
`WeekGrid` gets a `fill` mode: the hour area takes the height it is given (the blocks are already
positioned in percent), with a minimum of 28 px per hour; below that it scrolls inside the open
week. Hover cards for blocks in the lower part of the day (top above 60 %) open upwards so they
are not cut off by the scroll container. Below `md` (phones, where the menu sits above the
content) the page scrolls as today and the open week uses the fixed 44 px hours.

The week page (Kalenteri) keeps the fixed-height grid, so its behaviour does not change.

## Files to touch
- `src/shared/navigation/returnPath.ts` (new): `safeReturnPath`, `withReturnPath`, `backLink`
- `src/shared/navigation/index.ts` (new): exports
- `src/shared/ui/BackLink.tsx` (new), `src/shared/ui/index.ts`: export
- `src/app/tyonjohto/varaukset/[id]/page.tsx`: read `paluu`, `BackLink`, pass to `BookingDetails`
- `src/app/tyonjohto/pyynnot/[id]/page.tsx`: read `paluu`, `BackLink`, pass to lists, forms and confirmation
- `src/features/bookings/components/BookingDetails.tsx`: request link carries `paluu`
- `src/features/assignment/components/{AssignmentConfirmation,CandidateList,NearMatchList,AssignButton,OverrideForm,RejectForm}.tsx`: `returnPath` prop, hidden field
- `src/features/assignment/actions.ts`, `src/features/assignment/rules.ts`: read and pass `paluu` into redirect paths
- `src/app/tyonjohto/kalenteri/page.tsx`, `src/app/tyonjohto/testikalenteri/page.tsx`: pass `returnPath`; Testikalenteri full-height column
- `src/features/calendar/components/{MonthGrid,WeekGrid,CalendarBlock}.tsx`: `returnPath`, fill mode, compact rows, upward hover cards, the two nits
- `CHANGELOG.md`

## Acceptance criteria
Numbered, concrete, observable, testable. Updated at the checkpoint (see Deviations): there is
now one calendar, the month view at `/tyonjohto/kalenteri`, called "Kalenteri".
1. AC1: `safeReturnPath` returns the input for `/tyonjohto/kalenteri?kuukausi=2026-12&siivooja=<uuid>&paiva=2026-12-09`
   and `/tyonjohto/siivoojat`, and returns `null` for: `undefined`, an array, `''`, `/tyonjohto`,
   `/tyonjohtoX/a`, `/asiakas`, `https://evil.example/tyonjohto/`, `//evil.example`,
   `/tyonjohto//evil.example`, `/tyonjohto/../asiakas`, `/tyonjohto/a\b`, `/tyonjohto/a#x`,
   `/tyonjohto/a b`, and any string longer than 300 characters.
2. AC2: `withReturnPath('/tyonjohto/varaukset/1', p)` gives `/tyonjohto/varaukset/1?paluu=<encoded p>`;
   on an href that already has a query it uses `&`; with `null` it returns the href unchanged.
   Decoding the `paluu` value gives back `p` exactly.
3. AC3: `backLink` gives "Takaisin kalenteriin" for `/tyonjohto/kalenteri` (followed by nothing
   or `?`), "Takaisin" for other valid paths (including `/tyonjohto/kalenterit` and
   `/tyonjohto/testikalenteri`), and `/tyonjohto` with "Takaisin jonoon" for `null`.
4. AC4: In Kalenteri with a day open (with or without a cleaner filter), clicking a shift block
   opens the booking page and clicking a request block opens the request page; the URL has
   `paluu` equal to the calendar URL, the page shows "Takaisin kalenteriin", and clicking it shows
   the same month, open day and filter.
5. AC5: Opening the booking or request page without `paluu`, or with an invalid one (for example
   `?paluu=https://evil.example`), shows "Takaisin jonoon" linking to `/tyonjohto`, as before.
6. AC6: On a request page opened from the calendar, assigning a cleaner, assigning with an
   override reason, rejecting with a reason, and an assign error (for example a conflict) all
   land on the request page with `paluu` kept (`assignedPath`, `rejectedPath` and `failedPath`
   in `assignment/rules.ts` add it), and both the top back link and the link in the
   "Varaus määrätty" box go back to the calendar. A tampered hidden `paluu` field is ignored
   (the redirect has no `paluu`).
7. AC7: From a booking page opened from the calendar, the "Avaa pyyntö" link opens the request
   page with the same `paluu`, and its back link goes to the calendar.
8. AC8: Kalenteri in a 1280 x 720 window (and 1440 x 900): with no day open and with a day
   open, with and without a cleaner filter, the page itself does not scroll vertically
   (`document.scrollingElement.scrollHeight` equals `clientHeight`); with a day open the closed
   weeks are one compact line each and the open week shows the 07:00 to 22:00 grid in the
   remaining space, scrolling inside the week only if hours would be under 28 px.
9. AC9: Kalenteri at phone width (375 px) still works: the page scrolls normally, the open week
   shows the full hour grid with 44 px hours (horizontal scroll as before), and closing the day works.
10. AC10: Hover cards of blocks in the lower part of the open week (top above 60 %) open upwards
    and are fully visible; cards in the last two columns still open to the left.
11. AC11: There is one calendar. The old week page is gone; `/tyonjohto/kalenteri` shows the
    month view titled "Kalenteri: <month> <year>"; the menu has one "Kalenteri" item and no
    "Testikalenteri"; `/tyonjohto/testikalenteri?<query>` redirects to `/tyonjohto/kalenteri?<query>`.
12. AC12: The hover card lines in `CalendarBlock` are keyed by index (two identical lines render
    without a React duplicate-key warning), and in `WeekGrid` a column that is both today and
    the selected day has exactly one background class (the today one).
13. AC13: Kalenteri has a "Siivooja" filter on the same row as the hint text (the calendar does
    not lose height to a new row on a 1280 px wide window). Choosing a cleaner and "Näytä" shows
    only that cleaner's shifts and reserve slots (open requests stay visible, as in #009), keeps
    the month and open day, and every month, day and block link keeps the filter. An invalid
    `siivooja` value (not a uuid) shows all cleaners.
14. AC14: In Siivoojat, the qualification tags have no hover hint (no "asiakkaan vaatimus" and no
    focusable tag); the booking and request pages keep their hints, where they describe the
    site's requirement.
15. AC15: On a request page, "Lähes sopivat" has two groups. "Voidaan määrätä poikkeuksena"
    lists the near-matches whose every violation may be overridden, with points, the "i" button
    and the override form (or "Ei ketään." when there are none). "Ei voida määrätä" lists the
    others without points or "i" button, with a red line "Ei valittavissa: <blocking problems>"
    and the remaining (overridable) problems in the list below, so no problem is shown twice;
    the group is left out when empty. Both groups keep the `rankCandidates` order.
16. AC16: `rankCandidates` gives every candidate and near-match `metQualifications`: the site's
    required qualifications the cleaner holds, in the site's order (empty when the site requires
    none). The request page shows them as a green line "Pätevyys kunnossa: <labels>" in both
    "Sopivat siivoojat" and "Lähes sopivat"; nothing is shown when the list is empty.

## Test plan
| AC | Test type (unit / integration / E2E) | Edge cases |
|----|--------------------------------------|------------|
| AC1 | unit (`returnPath.test.ts`) | every listed rejected input; 300 vs 301 characters; encoded `%2F%2F` stays allowed only as data in the query |
| AC2 | unit | href with and without `?`; round trip through `decodeURIComponent`; `null` |
| AC3 | unit | `/tyonjohto/kalenterit` is not a calendar; query after the calendar path |
| AC4 | manual at the checkpoint (browser preview) | cleaner filter kept; open day kept |
| AC5 | manual | missing, invalid, open-redirect attempt |
| AC6 | unit for the path builders in `assignment/rules.ts` (with and without return path); manual for the flows | tampered field |
| AC7 | manual | |
| AC8 | manual with the browser preview at fixed window sizes, checking the scroll height in the console | 5-week and 6-week months |
| AC9 | manual at 375 px | |
| AC10 | manual | late evening shift on Saturday/Sunday column |
| AC11 | manual | redirect keeps the query |
| AC12 | component render is not unit tested in this project; checked by the review and in the browser console | |
| AC13 | manual | invalid `siivooja`; filter with no day open |
| AC14 | manual | |
| AC15 | manual (scenario "ei sopivaa": Palvelutalo Esimerkki) | no overridable near-match; no blocked ones |
| AC16 | unit (`rank.test.ts`) for `metQualifications`; manual for the green line | site with no requirements; cleaner holding only some of two required |

Mutation checks (core logic only, per the lighter process): `safeReturnPath` (allow `.` in the
path part, remove the `//` check, loosen the prefix to `/tyonjohto`).

## Risks & open questions
- `100dvh - 4rem` couples the page to the layout's padding; if the layout padding changes the
  page would scroll a little. Kept as one named class with a comment instead of changing the
  shared layout for every page.
- Very short windows (under about 600 px high) cannot fit six compact rows plus a useful week;
  then the open week scrolls inside, which is the intended fallback.
- Decision taken without asking: `paluu` is also kept through the assign and reject actions
  (otherwise the back link would fall back to Jono right after the supervisor acts, which is the
  moment they most want to return to the calendar). This touches the assignment forms; say if
  you want it left out.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- `..` segments are rejected by the character whitelist itself (the path part does not allow
  `.`), so `safeReturnPath` has no separate `..` check. The mutation check for it is therefore
  "allow `.` in the path part of the pattern" instead of "remove the `..` check".
- The error redirect builder moved from `actions.ts` (private `failurePath`) to
  `assignment/rules.ts` as `failedPath(requestId, code, returnPath)`, next to `assignedPath` and
  `rejectedPath`, so all three redirect paths are pure and testable in one place.
- Checkpoint changes requested by the user (2026-12-03), folded into this plan:
  - One calendar: the week page (old Kalenteri) is removed and the month view moved from
    `/tyonjohto/testikalenteri` to `/tyonjohto/kalenteri`, renamed "Kalenteri". A non-permanent
    redirect in `next.config.ts` keeps old Testikalenteri links working. `WeekGrid` now only has
    the fill behaviour (no fixed-height mode) and is no longer exported from the feature.
  - The cleaner filter from the old week page is on the month view, on the hint row so the
    calendar keeps its height (`MonthGrid` gets a `filterQuery` prop for its day links).
  - The Siivoojat table no longer shows qualification hover hints.
  ACs 1, 3, 4, 7, 8, 9, 11 were updated and ACs 13 and 14 added.
- Second checkpoint round (2026-12-03), also folded in at the user's request:
  - "Lähes sopivat" is split into "Voidaan määrätä poikkeuksena" and "Ei voida määrätä"; the
    second group has no points (a high score on a cleaner who cannot be chosen read like a
    recommendation). The ranking order itself is unchanged.
  - `RankedCandidate` has a new field `metQualifications`, shown as a green
    "Pätevyys kunnossa" line. ACs 15 and 16 added.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->
**Pure functions to unit test**
- `src/shared/navigation/returnPath.ts` (exported from `@/shared/navigation`):
  - `RETURN_PARAM` (`'paluu'`)
  - `safeReturnPath(value: unknown): string | null`
  - `withReturnPath(href: string, returnPath: string | null): string`
  - `backLink(returnPath: string | null): { href: string; label: string }`
- `src/features/assignment/rules.ts`:
  - `assignedPath(requestId, previousWorkerId, { override?, returnPath? })`
  - `rejectedPath(requestId, returnPath = null)`
  - `failedPath(requestId, code, returnPath = null)` (new; `?virhe=<code>` plus optional `paluu`)
- `src/features/matching/rank.ts`: `rankCandidates(request, workers)` now sets
  `metQualifications` on every eligible candidate and near-match (type `RankedCandidate` in
  `src/features/matching/types.ts`).

**Routes and components (manual checks, no component tests in this project)**
- `/tyonjohto/kalenteri?kuukausi=yyyy-MM&paiva=yyyy-MM-dd&siivooja=<uuid>`: the only calendar
  (month view, open week, cleaner filter). `/tyonjohto/testikalenteri` redirects here
  (`next.config.ts`).
- `/tyonjohto/varaukset/[id]?paluu=...` and `/tyonjohto/pyynnot/[id]?paluu=...`: back link
  (`BackLink` in `src/shared/ui/`).
- Calendar components: `MonthGrid` (`filterQuery`, `returnPath` props), `WeekGrid` (internal to
  the feature now), `CalendarBlock` (`returnPath`, `openUpwards`).
- Assignment components: `CandidateList`, `NearMatchList` (two groups), `MetQualifications`,
  `AssignButton`, `OverrideForm`, `RejectForm` (hidden `paluu` field), `AssignmentConfirmation`.
- `src/features/cleaners/components/CleanerTable.tsx`: qualification tags without hints.

**How to run:** `npm run db:start`, `npm run dev`, log in as the demo supervisor from the login
page. The "ei sopivaa" scenario is the Palvelutalo Esimerkki request in Jono.

**Existing tests changed**
- `src/features/assignment/rules.test.ts`: the two hand-built `RankedCandidate` fixtures got
  `metQualifications: []`, because the type gained that required field. No assertion changed.

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
Unit tests only (lighter process); AC4, AC5, AC7 to AC15 stay manual, as in the test plan.

`src/shared/navigation/returnPath.test.ts`
- AC1: accepts the calendar URL with `kuukausi`, `siivooja` (uuid) and `paiva`, and `/tyonjohto/siivoojat`.
- AC1: rejects each listed input: `undefined`, an array, `''`, `/tyonjohto`, `/tyonjohtoX/a`,
  `/asiakas`, `https://evil.example/tyonjohto/`, `//evil.example`, `/tyonjohto//evil.example`,
  `/tyonjohto/../asiakas`, `/tyonjohto/a\b`, `/tyonjohto/a#x`, `/tyonjohto/a b`.
- AC1 edge: a valid path of exactly 300 characters is accepted, 301 characters is rejected.
- AC1 edge: an encoded `%2F%2F` inside the query value is accepted (data, not a path).
- AC1 edge: non-string values (number, object) give `null`.
- AC2: href without a query gets `?paluu=`, href with a query gets `&paluu=`; `null` returns the href unchanged.
- AC2: decoding the `paluu` value (via `URLSearchParams`) gives back the original path exactly,
  including its own `?` and `&`.
- AC3: "Takaisin kalenteriin" for `/tyonjohto/kalenteri` and `/tyonjohto/kalenteri?kuukausi=...`,
  href is the path itself.
- AC3: "Takaisin" for `/tyonjohto/siivoojat`, `/tyonjohto/kalenterit` and `/tyonjohto/testikalenteri`.
- AC3: `null` gives `{ href: '/tyonjohto', label: 'Takaisin jonoon' }`.

`src/features/assignment/rules.test.ts` (added cases)
- AC6: `assignedPath`, `rejectedPath`, `failedPath` without a return path have no `paluu`.
- AC6: each with a return path adds `paluu`, which decodes back to the path; the other query
  values (`virhe` code, override flag) are kept.

`src/features/matching/rank.test.ts` (added cases)
- AC16: site requires none: every candidate and near-match has `metQualifications` `[]`.
- AC16: site requires two, cleaner holds only one: `metQualifications` lists only that one
  (the cleaner is a near-match or excluded, depending on how missing qualifications are handled).

Added after the first mutation run: AC1 edge "a double slash without a dot" (`/tyonjohto//kalenteri`).
The listed `/tyonjohto//evil.example` is already rejected by the dot rule, so it could not prove
the separate `//` check (mutation M2 survived until this case was added).
- AC16: cleaner holds both, plus an extra one not required: list has exactly the required ones,
  in the site's order (not the cleaner's order).

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| AC1 rejects (parent segment) | M1: allow `.` in the path part of the pattern | Yes | Yes |
| AC1 rejects (double slash without a dot) | M2: remove the `//` check | Yes (after adding the case; survived before) | Yes |
| AC1 rejects (`/tyonjohto`, `/tyonjohtoX/a`) | M3: loosen the prefix to `/tyonjohto` | Yes | Yes |
| AC1 300 vs 301 characters | M4: `>` to `>=` on the length check | Yes | Yes |
| AC2 href with a query uses `&` | M5: always use `?` | Yes | Yes |
| AC2 round trip and exact hrefs | M6: drop `encodeURIComponent` | Yes | Yes |
| AC3 `/tyonjohto/kalenterit` is not a calendar | M7: `startsWith(CALENDAR_PATH)` | Yes | Yes |
| AC6 assignedPath adds paluu | M8: pass `null` instead of the return path | Yes | Yes |
| AC6 failedPath adds paluu | M9: pass `null` instead of the return path | Yes | Yes |
| AC6 rejectedPath adds paluu | M10: pass `null` instead of the return path | Yes | Yes |
| AC16 empty when none required; only required ones | M11: `metQualifications` = all of the worker's qualifications | Yes | Yes |
| AC16 site's order | M12: filter the worker's list instead of the site's | Yes | Yes |

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->
Reviewed 2026-12-03 in a separate session: full diff `9021afb..4d90bbe` (implementation `4b366e8`,
tests `4d90bbe`).

**Checks run:** `npm run lint` clean, `npm run typecheck` clean, `npm test` 30 files / 377 tests
passed, `npm run build` succeeded (`/tyonjohto/testikalenteri` no longer a route; redirect in
`next.config.ts`).

**Mutation checks re-run by the reviewer** (each restored, `git diff --exit-code` clean):
- M2 (remove the `//` check in `safeReturnPath`): "rejects a double slash without a dot" fails.
- M3 (loosen the prefix to `/tyonjohto`): the `/tyonjohto` and `/tyonjohtoX/a` cases fail.
- M12 (filter the worker's list instead of the site's in `rank.ts`): the site-order case fails.

**Plan conformance**
- AC1 to AC3: `returnPath.ts` matches the plan; the whitelist has no `.`, `:`, `\`, `#` or space
  in the path part and `//` is rejected separately; the deviation (no separate `..` check) is
  justified and tested.
- AC5/AC6: every redirect in `assignment/actions.ts` (invalid, not found, not eligible, RPC error,
  success, override success, reject success) passes the return path, which is always re-read with
  `safeReturnPath` from the form, so a tampered field is dropped. The hidden field is sent only
  when a path exists. `AssignmentConfirmation` uses `BackLink`.
- AC7: `BookingDetails` passes `returnPath` to "Avaa pyyntö".
- AC8 to AC13: the full-height column, compact rows, fill-mode `WeekGrid` (percent-positioned hour
  lines, 28 px minimum, 44 px below `md`), upward hover cards above 60 %, the single calendar,
  nav item removal, redirect (Next passes the query through) and the filter on the hint row are
  in the code as described. The filter value is a validated uuid before it reaches any href.
- AC12: hover card lines keyed by index; `columnBackground` gives one class, today first.
- AC14: `CleanerTable` tags have no `hint`; booking/request pages untouched.
- AC15/AC16: `NearMatchList` splits on `canOverride`, preserving order; the blocked group has no
  `ScoreInfo`, shows "Ei valittavissa" and lists only overridable violations below, so no problem
  repeats. `metQualifications` filters the site's list, so site order holds.
- Deviations (checkpoint rounds) were requested by the user and are recorded with updated ACs.
- Manual ACs (AC4, AC5, AC7 to AC15) were checked against the code, not re-run in a browser in
  this session; per the plan they were covered at the implementation checkpoint.

**Tests:** every unit-testable AC (1, 2, 3, 6, 16) is covered with the planned edge cases; no
irrelevant tests, no skipped tests. The only changed existing test adds the new required field.

**Docs:** the changelog entries match the behaviour. No new bugs found; nothing to add to
`docs/BUGS.md`.

No findings.

**Verdict: Approved**

## Fix log
<!-- /fix: each finding and how it was resolved. -->
