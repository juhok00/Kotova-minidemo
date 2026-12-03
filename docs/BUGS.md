# Bug log

Bugs noticed but not fixed in the current change. Add new entries at the top.
When a bug is fixed, set its status to `Fixed (#NNN)` and keep the entry.

## BUG-005: `eventFilterKey` accepts inherited object keys such as `toString`
- **Found:** 2026-12-02, during #008 (tests)
- **Where:** `src/features/assignment/events.ts` (`eventFilterKey` uses `value in EVENT_FILTERS`)
- **Symptom:** `/tyonjohto/tapahtumat?tyyppi=toString` (also `constructor`, `__proto__`) is treated
  as a known filter. `EVENT_FILTERS[key].actions` is then `undefined`, so the page happens to show
  all events, but no filter link is marked active and the function breaks its contract
  ("anything unknown shows all events" should return `'kaikki'`).
- **Steps to reproduce:** 1. Log in as the supervisor. 2. Open `/tyonjohto/tapahtumat?tyyppi=toString`.
  3. No filter button is highlighted.
- **Expected:** `eventFilterKey('toString')` returns `'kaikki'` (use `Object.hasOwn`), and "Kaikki" is highlighted.
- **Severity:** low (only reachable by editing the URL; no crash, no data exposure)
- **Status:** Fixed (#009)

## BUG-004: after the right access code the address bar stays at `/`
- **Found:** 2026-12-02, during #007 (tests)
- **Where:** `src/features/access/actions.ts` (`submitAccessCode` redirects to `/`), `src/proxy.ts`
- **Symptom:** the login page is shown, but the browser URL is `http://.../` instead of `/kirjaudu`. The server action's redirect to `/` is followed by the proxy's redirect to `/kirjaudu` inside the action response, so the client never updates the URL.
- **Steps to reproduce:** 1. Run with `DEMO_ACCESS_CODE` set. 2. Open `/`, enter the right code, press "Jatka". 3. Look at the address bar.
- **Expected:** the URL is `/kirjaudu` (for example, redirect straight to `/kirjaudu` from the action).
- **Severity:** low (cosmetic; the right page is shown and a reload works)
- **Status:** Fixed (small change, 2026-12-03)

## BUG-003: seeded short-notice scenarios go stale on the hosted demo
- **Found:** 2026-12-02, during #005 (review)
- **Where:** `seed_demo(now)` / `reset_demo()`, `/tyonjohto`
- **Symptom:** scenarios 2 and 3 start a few hours after the last reset. If the hosted DB was reset long before evaluators log in, those bookings have started: the queue shows "Käynnissä" and the detail page has no "Valitse" buttons.
- **Steps to reproduce:** 1. `npm run db:reset`. 2. Wait until the scenario 2 booking start has passed (or move the clock). 3. Open `/tyonjohto`.
- **Expected:** evaluators see the four scenarios as designed: reset right before the evaluation and tell evaluators to press "Palauta demodata" first (plan 007 README/KUVAUS), or reseed on deploy.
- **Mitigation (#007):** the README tells evaluators to press "Palauta demodata" first, and the deploy ends with a reset. Still open as a known limitation.
- **Severity:** medium
- **Status:** Fixed (#014): the demo resets itself at login when the data is stale (`reset_demo_if_stale()`).

## BUG-002: a move request whose requested start has passed can still be assigned
- **Found:** 2026-12-02, during #005 (review)
- **Where:** `src/features/assignment/rules.ts:63` (`assignBlockReason`), `assign_shift` in `supabase/migrations/20261202000003_functions.sql`
- **Symptom:** only the booking's current start is checked. A move request to a time that has already passed still shows "Valitse", and `assign_shift` creates a shift in the past.
- **Steps to reproduce:** 1. As a customer, request moving a cleaning to a time a few minutes ahead (earlier than the booking). 2. Wait until that time passes. 3. As the supervisor, open the request and click "Valitse".
- **Expected:** the request is blocked ("Pyydetty aika on jo mennyt") in the page and in the RPC.
- **Severity:** low (not reachable with the seeded scenarios)
- **Status:** Fixed (#006)

## BUG-001: `npm run format` rewrites files outside the current change
- **Found:** 2026-12-02, during #003 (implement)
- **Where:** `package.json` `format` script; files on `main` not in Prettier style (`.claude/hooks/*.mjs`, `.claude/workflow.config.json`, `src/app/page.tsx`, `src/shared/supabase/client.ts`, `src/shared/supabase/server.ts`)
- **Symptom:** running `npm run format` in any plan changes those unrelated files, including the hook scripts, which no session may edit.
- **Steps to reproduce:** 1. Check out `main`. 2. Run `npm run format`. 3. `git status` shows the files above as modified.
- **Expected:** a clean `main` is already formatted, or `.claude/` is in `.prettierignore`.
- **Severity:** low
- **Status:** Fixed (small change, 2026-12-03)

<!--
## BUG-001: <short title>
- **Found:** YYYY-MM-DD, during #NNN (<phase>)
- **Where:** path/to/file:line, or the screen/route
- **Symptom:** what goes wrong
- **Steps to reproduce:** 1. … 2. …
- **Expected:** …
- **Severity:** high | medium | low
- **Status:** Open
-->
