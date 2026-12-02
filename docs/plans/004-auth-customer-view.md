# 004: Auth and customer view

**Status:** Done <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/004-auth-customer-view

## Goal
Demo users can log in (with one-click demo-fill buttons), are routed by role, and a customer sees
their sites, upcoming bookings and change requests and can file a move or scope request with
Finnish validation messages.

## Scope
- `/kirjaudu`: email + password login (Server Action, `signInWithPassword`), three demo-fill
  buttons (Työnjohtaja, Asiakas 1, Asiakas 2) that fill the form with the public demo credentials
  from plan 002. Finnish error on wrong credentials. Logout button in the logged-in header.
- Role routing in `src/proxy.ts` (on top of the existing `updateSession`), from
  `app_metadata.role` in the JWT claims, no DB query.
- `/` redirects by role (replaces the temporary scaffold page).
- `/tyonjohto`: placeholder page only (heading, logged-in header with logout), so the supervisor
  login has a destination. The real view is 005.
- `/asiakas`: the customer's company name, sites (name, address), upcoming bookings (not yet
  ended, not cancelled), and all their change requests with status.
- `/asiakas/pyynnot/uusi?varaus=<id>`: request form for one booking: kind `move` (new date +
  start time) or `scope` (duration and/or tasks), optional note. zod validation, insert as the
  logged-in user (RLS applies), friendly messages for DB refusals.
- `TASK_LABELS` (Finnish task names) and a Finnish date formatter.

## Out of scope
- Customer slot picking and its auto-assign (moved to 006, decided with the user). 004 only shows
  the status "Odottaa valintaasi" for `awaiting_customer` requests.
- Supervisor view, queue, matching UI (005); exception actions (006).
- Customer cancelling or editing an open request (no DB grant for it; not in the brief).
- Changes on bookings already in progress (stretch goal).
- Password reset, sign-up, profile pages (sign-ups are disabled).
- `scripts/create-demo-users.ts` for the hosted project (007).
- Any DB migration: everything needed already exists in 002.

## Approach
**Routing.** A pure function `resolveRoute(pathname, role)` in `features/auth/routing.ts`
returns `null` (allow) or a redirect path:
- no session: `/kirjaudu` allowed, everything else goes to `/kirjaudu`;
- logged in: `/` and `/kirjaudu` go to the role's home (`/asiakas` or `/tyonjohto`);
  `/asiakas/*` requires `customer`, `/tyonjohto/*` requires `supervisor`, otherwise to own home;
- logged in with an unknown role: signed out, sent to `/kirjaudu?virhe=rooli`.
`updateSession` returns the claims it already fetches, the proxy calls `resolveRoute` and
redirects (copying refreshed cookies onto the redirect response). Pure function = easy unit tests.
The proxy is not the only guard: each page also reads the role server side (`requireRole`) and RLS
filters all data, so a proxy bug cannot leak data. Rejected: checking roles only in pages (every
page repeats it, and the brief asks for routing).

**Login.** `features/auth/actions.ts`: `signIn` (zod-validated email/password, Finnish
"Väärä sähköposti tai salasana" on failure, redirect to the role home) and `signOut`. The form is a
client component with `useActionState`; demo buttons only fill the fields (user still clicks
"Kirjaudu"), so the normal path is what gets demoed. Credentials live in
`features/auth/demo-users.ts` (fictional, public by design, same as `ensure_demo_users`).

**Customer data.** `features/bookings/queries.ts` and `features/change-requests/queries.ts` use
`createSupabaseServerClient()` (logged-in user, RLS). Customers cannot read shifts, so a scheduled
booking shows "Siivooja vahvistettu". Each upcoming booking shows either a "Pyydä muutosta" link or
why not (one pure function `requestBlockReason(booking, openRequest, now)`):
"Siivous on jo alkanut", "Varaus on peruttu", "Varauksella on jo käsittelyssä oleva pyyntö".

**Request statuses (Finnish):** new "Käsittelyssä", awaiting_customer "Odottaa valintaasi",
approved "Hyväksytty", rejected "Hylätty" (+ `decision_reason`), cancelled "Peruttu". Each request
shows its booking (site, date), what was asked (new time, new duration, new tasks) and created
time, newest first.

**Form and validation.** `features/change-requests/schemas.ts` (zod), one pure parse function
`parseChangeRequestForm(formData, booking, now)` so rules are unit-testable:
- `move`: date (`input type=date`) + start time from a `<select>` on a 30 min grid 07:00 to 21:00
  Helsinki (same grid as alternative slots), converted with `helsinkiLocal`, so the browser time
  zone never matters. Must be in the future and differ from the current start.
- `scope`: duration `<select>` 30 min to 12 h in 30 min steps, tasks as checkboxes of `TASKS`
  (prefilled with current values). At least one task; at least one of duration or tasks must
  differ from the booking; only the changed field is sent (the other stays null).
- note: optional, max 1000 chars (DB limit).
Errors are shown next to the field (labelled inputs, `aria-describedby`).

**Insert.** Server Action `createChangeRequest` re-checks the role, parses, inserts only the granted
columns. DB errors become Finnish messages: `23505` (one open request per booking) "Varauksella on
jo käsittelyssä oleva pyyntö", `42501` (RLS: started, cancelled, not yours) "Tätä varausta ei voi
enää muuttaa", anything else a generic message. On success redirect to `/asiakas?luotu=1` with a
confirmation banner. Mapping is a pure function `changeRequestErrorMessage(code)`.

**Time display.** `formatHelsinkiDateTime(date)` in `shared/time`, e.g. "ti 8.12.2026 klo 9.00",
durations as "3 h" / "2,5 h" (reuse `formatHours` from matching). No dash ranges (writing rule):
"ti 8.12.2026 klo 9.00, kesto 3 h".

Before writing Next code, read `node_modules/next/dist/docs/` for proxy redirects, Server Actions,
`useActionState` and `searchParams` in Next 16.

## Files to touch
- `src/proxy.ts`: call `resolveRoute`, redirect.
- `src/shared/supabase/session.ts`: return claims along with the response.
- `src/features/auth/`: `routing.ts`, `roles.ts` (`getRole(claims)`, `requireRole` for pages),
  `actions.ts`, `demo-users.ts`, `components/LoginForm.tsx`, `components/LogoutButton.tsx`,
  `index.ts`.
- `src/features/bookings/`: `queries.ts`, `format.ts`, `components/BookingList.tsx`,
  `components/SiteList.tsx`, `index.ts`.
- `src/features/change-requests/`: `schemas.ts`, `rules.ts` (`requestBlockReason`,
  `changeRequestErrorMessage`, status labels), `actions.ts`, `queries.ts`,
  `components/ChangeRequestForm.tsx`, `components/ChangeRequestList.tsx`, `index.ts`.
- `src/features/matching/tasks.ts` + `index.ts`: add `TASK_LABELS`.
- `src/shared/time/helsinki.ts` + `index.ts`: `formatHelsinkiDateTime`, `helsinkiDateInput`
  (Date to `yyyy-MM-dd` in Helsinki, for the date field default).
- `src/shared/ui/`: `Button.tsx`, `Banner.tsx` (only if used twice or more).
- `src/app/page.tsx` (redirect), `src/app/kirjaudu/page.tsx`, `src/app/asiakas/page.tsx`,
  `src/app/asiakas/pyynnot/uusi/page.tsx`, `src/app/tyonjohto/page.tsx`,
  `src/app/(logged-in header)` as a shared component in `features/auth/components/AppHeader.tsx`.
- `src/shared/supabase/health.ts`: keep (its tests stay); no longer used by the home page.
- `CHANGELOG.md`.

## Acceptance criteria
1. AC1: `/kirjaudu` shows email and password fields with labels and a "Kirjaudu" button, plus
   three buttons "Työnjohtaja", "Asiakas 1", "Asiakas 2" that fill both fields with that demo
   user's credentials without submitting.
2. AC2: Correct credentials log in and land on `/tyonjohto` (supervisor) or `/asiakas` (customer).
   Wrong credentials stay on `/kirjaudu` and show "Väärä sähköposti tai salasana."; an empty field
   shows a field error and no auth call is made.
3. AC3: `resolveRoute` rules: not logged in, any path except `/kirjaudu` redirects to `/kirjaudu`;
   logged in, `/` and `/kirjaudu` redirect to the role home; a customer on `/tyonjohto` or any
   `/tyonjohto/...` path goes to `/asiakas`; a supervisor on `/asiakas/...` goes to `/tyonjohto`;
   unknown or missing role goes to `/kirjaudu?virhe=rooli` (and is signed out); allowed paths
   return `null`. The proxy applies it to every matched request.
4. AC4: "Kirjaudu ulos" in the header ends the session and returns to `/kirjaudu`; afterwards
   `/asiakas` redirects to `/kirjaudu`.
5. AC5: `/asiakas` for asiakas1 shows "Ravintolaketju Esimerkki Oy", its 3 sites, its upcoming
   bookings sorted by start (dates in Helsinki time, Finnish task names, "Siivooja vahvistettu"),
   and its 2 seeded requests. Nothing from customer 2 and no cleaner name appears anywhere.
6. AC6: `requestBlockReason` returns "Siivous on jo alkanut" when start <= now, "Varaus on
   peruttu" for cancelled, "Varauksella on jo käsittelyssä oleva pyyntö" when an open request
   (`new` or `awaiting_customer`) exists, else `null`. The booking list shows the link only when it
   is `null`, otherwise the reason. (Seed: the scenario 1 and 2 bookings show the open-request
   reason; the D+5 and D+6 bookings show the link.)
7. AC7: Each request shows its Finnish status label (all 5 statuses mapped), what was asked, and
   for `rejected` the decision reason. Newest first.
8. AC8: `parseChangeRequestForm` for `move`: accepts a future Helsinki date + grid time and returns
   the correct UTC instant (including a DST-change date); rejects a missing date, a time not on the
   grid, a time in the past, and the booking's own current start, each with a Finnish message.
9. AC9: `parseChangeRequestForm` for `scope`: rejects no tasks, unknown task values, duration off
   the 30 min grid or outside 30 min to 12 h, and "nothing changed"; when only the duration changes
   `requestedTasks` is null, and vice versa. Note over 1000 chars is rejected.
10. AC10: Submitting a valid request inserts one `change_requests` row as the logged-in customer
    (status `new`, `customer_id` from the trigger), redirects to `/asiakas` with "Muutospyyntö
    lähetetty.", and the booking now shows the open-request reason instead of the link.
11. AC11: `changeRequestErrorMessage` maps `23505` and `42501` to the messages above and any other
    code to "Pyynnön tallennus epäonnistui. Yritä uudelleen."; the form shows the message and keeps
    the entered values.
12. AC12: Opening `/asiakas/pyynnot/uusi` with a missing, unknown or other customer's booking id
    shows "Varausta ei löytynyt" with a link back; a blocked booking shows its block reason and no
    form.
13. AC13: `formatHelsinkiDateTime` gives the Finnish weekday, `d.M.yyyy` and `klo H.mm` in Helsinki
    time, correct on both sides of a DST change.
14. AC14: `/` redirects (no scaffold page); `/tyonjohto` shows a placeholder heading and the header.
15. AC15: All UI text Finnish, no emojis or em/en dashes; all inputs labelled and keyboard usable.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1, AC2, AC4, AC10, AC14 | E2E-style manual at checkpoint; optional Playwright later in 007. Unit: `signIn` input schema | empty email, empty password, wrong password |
| AC3 | unit (`resolveRoute`) | `/asiakas/pyynnot/uusi` as supervisor, `/tyonjohtoX` (prefix not a segment), trailing slash, no role in claims |
| AC5 | manual + existing pgTAP RLS tests cover isolation | customer 2 data absent |
| AC6 | unit | start exactly now, ended booking excluded, closed (approved/rejected) request does not block |
| AC7 | unit (status label map, request summary text) | every status, rejected without reason |
| AC8 | unit | DST spring and autumn dates, 21:00 last slot, 21:30 rejected, exactly now |
| AC9 | unit | same tasks in different order counts as unchanged, duplicates in tasks |
| AC11 | unit | unknown code, null code |
| AC12 | manual | malformed uuid |
| AC13 | unit | DST dates, midnight, single-digit day and month |
| AC15 | review | |

## Risks & open questions
- Next 16 proxy redirect with refreshed cookies: must copy `Set-Cookie` from the session response
  onto the redirect, or the user is logged out. Verify at the checkpoint.
- Server Actions also pass the proxy; a POST from `/kirjaudu` while logged in would be redirected.
  The login action runs only when logged out, so this is fine; noted for 005.
- The seeded short-notice scenarios move with `now()`: AC5 counts refer to a fresh `db:reset`.
- Customers see "Siivooja vahvistettu" for every scheduled booking because they cannot read shifts;
  every seeded scheduled booking has a shift, so this is true in the demo.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- Both forms submit through `startTransition(() => formAction(formData))` in `onSubmit` instead of `<form action>`. Found at the browser check: React 19 resets a form after an `action` submit, which put the controlled selects back to their first option while the state kept the old value, so a second submit would have sent the wrong duration. No AC change (AC11 "keeps the entered values" now holds).
- `requestBlockReason(booking, hasOpenRequest, now)` takes a boolean, not the open request itself: the caller only knows whether one exists.
- Small additions not named in "Files to touch": `src/shared/supabase/ranges.ts` (`parseTstzRange`, the bookings and requests queries both need it), `helsinkiDateTimeFromInput` in `shared/time` (date input + clock to instant, null for a non-existent date), `features/auth/schemas.ts` (`parseLoginForm`), `features/auth/current-user.ts` (`getCurrentUser`, `requireRole`), `features/bookings/upcoming.ts` and `types.ts`, `features/change-requests/types.ts`, `src/shared/ui/index.ts`.
- `createSupabaseServerClient` is now typed with the generated `Database` type, so queries are type-checked. The change request insert casts its 6 granted columns to the insert type, because the generated type marks the trigger-filled `customer_id` and `urgency_at_creation` as required.
- `src/proxy.ts` imports `@/features/auth/routing` directly instead of the feature index, so server actions and client components stay out of the proxy bundle.
- No `server-only` import in `current-user.ts`: the package is not installed and the plan adds no dependencies.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->

**Run the app:** Docker running, `npm run db:start`, `npm run db:reset` (fresh seed relative to now), `.env.local` from `.env.example`, `npm run dev`, open http://localhost:3000. Demo accounts are the buttons on `/kirjaudu` (also `DEMO_USERS`).

**Routes:** `/` (redirect by role), `/kirjaudu` (`?virhe=rooli` shows the role error), `/asiakas` (`?luotu=1` shows "Muutospyyntö lähetetty."), `/asiakas/pyynnot/uusi?varaus=<booking id>`, `/tyonjohto` (placeholder). `src/proxy.ts` applies `resolveRoute` to every matched request.

**Pure functions (unit-testable, no Supabase):**
- `@/features/auth`: `resolveRoute(pathname, auth: AuthState): string | null` with `AuthState = 'anonymous' | 'unknown_role' | 'supervisor' | 'customer'`; `authStateFromClaims(claims | null)`; `roleFromClaims(claims | null): Role | null`; `parseLoginForm(formData)` returning `{ ok: true, data } | { ok: false, fieldErrors }`; constants `LOGIN_PATH`, `ROLE_ERROR_PATH`, `ROLE_HOME`, `ROLES`, `DEMO_USERS`.
- `@/features/change-requests`: `parseChangeRequestForm(formData, booking: { range: { start, end }, tasks }, now): ParseResult`. Form field names: `kind` (`move` | `scope`), `date` (`yyyy-MM-dd`), `time` (`HH:mm`), `duration` (minutes as text), `tasks` (repeated), `note`. Messages in `FORM_MESSAGES`; option lists `START_TIME_OPTIONS`, `DURATION_OPTIONS`; `NOTE_MAX_LENGTH`. Also `requestBlockReason(booking: { range: { start }, status }, hasOpenRequest: boolean, now): string | null` (texts in `BLOCK_REASONS`), `changeRequestErrorMessage(code)`, `describeRequest(request)` (lines of what was asked), `STATUS_LABELS`, `OPEN_STATUSES`, `isOpenStatus(status)`.
- `@/features/bookings`: `upcomingBookings(bookings, now)`, `formatBookingTime(range)`, `formatTasks(tasks)`, `formatDuration(minutes)`.
- `@/features/matching`: `TASK_LABELS` (new).
- `@/shared/time`: `formatHelsinkiDateTime(date)`, `helsinkiDateInput(date)`, `helsinkiDateTimeFromInput(dateInput, clock): Date | null`.
- `@/shared/supabase/ranges`: `parseTstzRange(text)` (throws on an invalid or unbounded range).

**Server side (need a session and the local DB):** actions `signIn(prevState, formData)`, `signOut()`, `createChangeRequest(bookingId, prevState, formData)`; `getCurrentUser()`, `requireRole(role)`; queries `getCustomerName`, `getCustomerSites`, `getCustomerBookings`, `getCustomerBooking(id)`, `getCustomerRequests`, `hasOpenRequest(bookingId)`. `updateSession(request)` in `@/shared/supabase/session` now returns `{ claims, signOut(), respond(redirectTo?) }`.

**Existing tests changed:** none.

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
Written from the ACs and the test plan before reading the implementation.

**AC2 `parseLoginForm`** (`src/features/auth/schemas.test.ts`)
- valid email + password returns ok with the trimmed data
- empty email gives an email field error; empty password gives a password field error; both empty gives both
- (dropped: malformed email. AC2 only asks for empty-field errors; a bad email is refused by Supabase Auth.)

**AC3 `resolveRoute` / `authStateFromClaims`** (`src/features/auth/routing.test.ts`)
- anonymous: `/kirjaudu` allowed; `/`, `/asiakas`, `/tyonjohto`, `/asiakas/pyynnot/uusi` go to `/kirjaudu`
- logged in (both roles): `/` and `/kirjaudu` go to the role home
- customer on `/tyonjohto`, `/tyonjohto/pyynnot/x` goes to `/asiakas`; customer on `/asiakas/...` allowed
- supervisor on `/asiakas`, `/asiakas/pyynnot/uusi` goes to `/tyonjohto`; supervisor on `/tyonjohto/...` allowed
- `/tyonjohtoX` as customer is not treated as the supervisor area (prefix is not a segment), and `/asiakasX` likewise as supervisor
- trailing slash: `/asiakas/` as supervisor redirects, `/tyonjohto/` as customer redirects
- unknown role on any path goes to `/kirjaudu?virhe=rooli`
- `authStateFromClaims`: null claims is anonymous; claims without `app_metadata.role` and with an unknown role are `unknown_role`; valid roles map to themselves

**AC6 `requestBlockReason`** (`src/features/change-requests/rules.test.ts`)
- start exactly now gives "Siivous on jo alkanut"; start in the past too
- cancelled future booking gives "Varaus on peruttu"
- open request on a future booking gives the open-request reason
- future, not cancelled, no open request gives null
- `isOpenStatus`: `new` and `awaiting_customer` open; `approved`, `rejected`, `cancelled` not (closed request does not block)

**AC6/AC5 `upcomingBookings`** (`src/features/bookings/upcoming.test.ts`)
- excludes ended and cancelled bookings, keeps an in-progress one (not yet ended). Sorting by start is done by the query (`getCustomerBookings`), so it is covered by the manual AC5 check, not here.

**AC7 status labels and `describeRequest`** (`src/features/change-requests/rules.test.ts`)
- every one of the 5 statuses has its Finnish label
- move request describes the new time in Helsinki format; scope request with only duration, only tasks, both (Finnish task names)
- (decision reason is rendered by `ChangeRequestList`, not `describeRequest`: manual AC7 check.)

**AC8 `parseChangeRequestForm` move** (`src/features/change-requests/schemas.test.ts`)
- future date + grid time returns the correct UTC instant (winter +02:00)
- DST spring date (2027-03-28) and autumn date (2027-10-31) give the right UTC instant
- 21:00 accepted (last slot), 21:30 and 06:30 rejected, 09:15 rejected
- missing date rejected; nonexistent date (2027-02-30) rejected
- time in the past and exactly now rejected
- the booking's own start rejected
- note over 1000 chars rejected; exactly 1000 accepted

**AC9 `parseChangeRequestForm` scope**
- no tasks rejected; unknown task rejected
- duration 45 min (off grid), 0, 750 (over 12 h) rejected; 30 and 720 accepted when changed
- same duration and same tasks in a different order is "nothing changed"
- only duration changed: requestedTasks null; only tasks changed: requested duration null
- duplicate tasks do not produce duplicates (or are treated as the same set)
- unknown kind rejected

**AC11 `changeRequestErrorMessage`**
- `23505` and `42501` map to their messages; unknown code, null and undefined map to the generic message

**AC13 `formatHelsinkiDateTime` / `helsinkiDateInput` / `helsinkiDateTimeFromInput`** (`src/shared/time/helsinki.test.ts`, extend)
- winter and summer instants give the right weekday, `d.M.yyyy`, `klo H.mm`
- both sides of DST change
- midnight Helsinki (shown as `klo 0.00`) and a UTC instant on the previous UTC day
- `helsinkiDateInput` near midnight uses the Helsinki date

**Bookings format** (`src/features/bookings/format.test.ts`)
- `formatBookingTime` gives "<date time>, kesto 3 h" / "2,5 h"; `formatTasks` uses Finnish labels

**`parseTstzRange`** (`src/shared/supabase/ranges.test.ts`)
- parses a Postgres tstzrange string; throws on invalid or unbounded input

**Review should-fix: off-grid booking duration** (`src/features/change-requests/schemas.test.ts`, written after the fix from the review finding, before reading the fix)
- `durationOptionsFor` with an on-grid current length is exactly the 30 min grid (no extra option)
- `durationOptionsFor` with an off-grid current length (380) contains the grid plus 380, sorted, no duplicates
- scope on an off-grid booking: duration kept at the current length and only tasks changed gives `requestedDurationMinutes` null and the new tasks
- scope on an off-grid booking: an off-grid length that is not the current one (e.g. 370) is still rejected
- scope on an off-grid booking: current length and same tasks is "nothing changed"
- scope on an off-grid booking: changing to a grid length (360) is accepted with 360

Not unit tested (manual at checkpoint or in review, per the test plan): AC1, AC4, AC5 page contents, AC10, AC12, AC14, AC15, the proxy wiring.

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| AC2: an empty password gives a password field error only | `schemas.ts` (auth): dropped `.min(1, 'Anna salasana.')` | Yes (ok was true) | Yes |
| AC3: a path that only starts with the area name is not that area | `routing.ts`: `startsWith(`${base}/`)` to `startsWith(base)` | Yes (`/tyonjohtoX` redirected) | Yes |
| AC3: a trailing slash does not bypass the role check | `routing.ts`: skipped `normalize(pathname)` | Yes (null instead of `/asiakas`) | Yes |
| AC3: a supervisor in the customer area goes to /tyonjohto | `routing.ts`: removed the section role check | Yes (null) | Yes |
| AC3: a role in user_metadata is not trusted | `roles.ts`: fell back to `user_metadata` | Yes (`supervisor`) | Yes |
| AC5: keeps scheduled bookings that have not ended | `upcoming.ts`: dropped the `scheduled` filter | Yes (cancelled kept) | Yes |
| AC5: respects a non-UTC offset (`parseTstzRange`) | `ranges.ts`: offset replaced with `Z` | Yes (2 h off) | Yes |
| AC6: a booking starting exactly now has already started | `rules.ts`: `<=` to `<` | Yes (null) | Yes |
| AC6: closed requests do not block | `rules.ts`: added `approved` to `OPEN_STATUSES` | Yes | Yes |
| AC7: every request status has its Finnish label | `rules.ts`: `awaiting_customer` label to "Käsittelyssä" | Yes | Yes |
| AC7: only new tasks shows Finnish task names | `rules.ts`: raw task keys instead of `TASK_LABELS` | Yes | Yes |
| AC8: the spring DST date uses summer time | `helsinki.ts`: fixed `+02:00` instead of Helsinki zone | Yes (1 h off) | Yes |
| AC8: 07:00 and 21:00 are on the grid | `schemas.ts`: start grid length 29 to 28 | Yes (21:00 rejected) | Yes |
| AC8: a time exactly now is rejected | `schemas.ts`: `<=` to `<` | Yes (accepted) | Yes |
| AC8: the booking's own current start is rejected | `schemas.ts`: same-start check disabled | Yes (accepted) | Yes |
| AC9: only changed tasks send a null duration | `schemas.ts`: always send minutes | Yes (180 instead of null) | Yes |
| AC9: same tasks in another order is "nothing changed" | `schemas.ts`: `sameTasks` compares without normalizing | First run: survived (form tasks are normalized earlier and the fixture booking was already in canonical order). Added a reversed-order booking case; rerun: Yes | Yes |
| AC9: a note over 1000 characters is rejected | `schemas.ts`: `NOTE_MAX_LENGTH` 1000 to 1001 | Yes (accepted) | Yes |
| AC11: an RLS refusal means the booking can no longer be changed | `rules.ts`: removed the `42501` case | Yes (generic message) | Yes |
| AC13: winter time gives the Finnish weekday | `helsinki.ts`: weekday array starting from `ma` | Yes ("ke" instead of "ti") | Yes |
| AC9 (review): keeping the current off-grid length and changing only tasks sends a null duration | `schemas.ts`: `parseScope` checks `DURATION_OPTIONS` instead of `durationOptionsFor(currentMinutes)` | Yes (duration rejected) | Yes |
| AC9 (review): an off-grid current length is offered in order next to the grid | `schemas.ts`: `durationOptionsFor` returns only the grid for an off-grid length | Yes (380 missing) | Yes |
| AC9 (review): an off-grid current length is offered in order next to the grid | `schemas.ts`: `durationOptionsFor` drops the sort | Yes (380 last) | Yes |
| AC9 (review): an on-grid current length adds no extra option | `schemas.ts`: removed the on-grid early return (current length added twice) | Yes (duplicate 180) | Yes |
| AC9 (review): another off-grid length is still rejected | `schemas.ts`: `durationOptionsFor` also offers 370 | Yes (370 accepted) | Yes |

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->
Reviewed `git diff 4a7a5b8..HEAD` (impl 2d42a6d, tests a4905cc). Ran myself: lint clean, typecheck clean, `npm test` 15 files / 175 tests passed, `npm run build` succeeded. Re-ran two mutation checks (`rules.ts` `<=` to `<` in `requestBlockReason`; `routing.ts` `startsWith(base)`): both failed the expected test, files restored, `git diff --exit-code` clean. Proxy spot check against the running dev server (logged out): `/`, `/asiakas`, `/asiakas/pyynnot/uusi?varaus=x` all 307 to `/kirjaudu`, `/kirjaudu` 200. Plan conformance, RLS-only data access, role checks in pages and actions, Finnish texts, no dashes or emojis, changelog: all fine. Deviations are justified.

- [should-fix] src/features/change-requests/components/ChangeRequestForm.tsx:59 and src/features/change-requests/schemas.ts:95: a booking whose length is not on the 30 min grid gets a duration default that matches no `<option>`. React then selects the first option (verified in `react-dom` `updateOptions`), so the form shows and submits "0,5 h". A customer who only changes tasks silently also requests a 30 min cleaning. The seed has such bookings for asiakas1 right now (`Ravintola Esimerkki Itä, keittiö`, 08:00, 380 min, filled by `demo_week_days`, so future ones appear on most weekdays). Even if the customer notices, the current length cannot be kept, because `parseScope` only accepts `DURATION_OPTIONS`. → Treat the booking's current duration as a valid "unchanged" value: add it as an extra option (labelled with `formatDuration`) when it is off the grid, and in `parseScope` accept `minutes === currentMinutes` before the grid check. Add a unit test for an off-grid booking where only tasks change (`requestedDurationMinutes` null).
- [nit] src/app/asiakas/pyynnot/uusi/page.tsx:20: an off-grid start (seeded warehouse booking at 11.15 for asiakas2) defaults the time select to 07.00, which looks like the current time. → Default to the nearest grid slot, or show the current time above the form (it is already shown in the booking box, so this is minor).
- [nit] src/features/auth/components/LoginForm.tsx:18: the comment is copied from the change request form and talks about "controlled selects" and "the customer's input"; the login form has no selects. → Reword it for the login form (keeps email and password after a failed login).
- [nit] src/features/auth/routing.ts:31: a session with an unknown role on `/kirjaudu` itself is let through without being signed out (only other paths trigger `signOut` in the proxy). Harmless, since every other path signs it out. → Optional: also sign out there, or leave as is with a comment.

Tests: every unit-testable AC (2, 3, 6, 7, 8, 9, 11, 13) is covered with the planned edge cases; manual ACs are listed as manual. No irrelevant or skipped tests. Missing: the off-grid duration case above.

**Verdict: Changes requested**

## Fix log
<!-- /fix: each finding and how it was resolved. -->

Fix session (the implementing session, not the reviewer):
- [should-fix] off-grid booking duration: fixed. New `durationOptionsFor(currentMinutes)` in `schemas.ts` (exported from the feature index) returns the 30 min grid plus the booking's current length when it is off the grid. The form lists those options, labels an off-grid length as e.g. "6 h 20 min" and marks the current one "(nykyinen)", so it is the default. `parseScope` accepts any value from `durationOptionsFor`, so the current length counts as unchanged and stays `null`. Checked in the browser on a temporary 380 min booking: the select defaulted to "6 h 20 min (nykyinen)", adding Ikkunanpesu saved `requested_duration_minutes` null and the new tasks (demo data reset afterwards). **Test still missing:** the reviewer asked for a unit test (off-grid booking, only tasks change, `requestedDurationMinutes` null, plus `durationOptionsFor`). This session implemented the code, so it must not write that test: run `/write-tests 004` in a new session.
- [nit] off-grid start time default: fixed. The time select now defaults to the nearest grid slot, clamped to 07.00 to 21.00 (11.15 gives 11.30; checked in the browser).
- [nit] copied comment in `LoginForm.tsx`: fixed, it now describes the login form.
- [nit] unknown role on `/kirjaudu` not signed out: fixed in `src/proxy.ts`, which now signs out every `unknown_role` session on any path. `resolveRoute` is unchanged.

### Re-review (after the fix)
Reviewed the full `git diff 4a7a5b8..HEAD` again, with focus on fix 7928ddf and tests 10ff490. Ran myself: lint clean, typecheck clean, `npm test` 15 files / 181 tests passed, `npm run build` succeeded. Re-ran two mutation checks on the fix: `parseScope` checking `DURATION_OPTIONS` instead of `durationOptionsFor(currentMinutes)` (2 off-grid tests failed), and `durationOptionsFor` returning only the grid (3 tests failed); file restored, `git diff --exit-code` clean, tests pass again.

All four earlier findings are resolved:
- should-fix (off-grid duration): `durationOptionsFor` offers the current length, the form defaults to it and marks it "(nykyinen)", `parseScope` accepts it and sends `null` when unchanged; another off-grid length is still rejected. Covered by 6 unit tests with recorded mutation checks.
- nit (start time default): `timeOptionFor` picks the nearest grid slot, clamped to 07.00 to 21.00.
- nit (LoginForm comment): reworded for the login form.
- nit (unknown role on `/kirjaudu`): `src/proxy.ts` now signs out every `unknown_role` session; `resolveRoute` unchanged, so its tests still hold.
Changelog has a Fixed entry for the duration and start-time default. No new bugs to log.

- [nit] src/features/change-requests/components/ChangeRequestForm.tsx:973 and src/features/bookings/format.ts:719: an off-grid length is labelled "6 h 20 min" in the duration select but "kesto 6,3 h" in the booking box above it (`formatHours` rounds to 0,1 h), so the same booking shows two formats on one page. → Optional: use one formatter for both (for example let `formatDuration` print "6 h 20 min" for off-grid lengths).

**Verdict: Approved**
