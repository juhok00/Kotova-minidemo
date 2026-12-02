# 007: Deploy and access code

**Status:** Done <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/007-delivery

## Goal
The demo runs on a public Vercel URL against its own hosted Supabase project, behind an access
code so only people who got the code can open it. A Playwright smoke test proves the main click
path works locally and on the deployed site, so every later change can be checked before it is
pushed. Full README and KUVAUS are written in a final plan, after the remaining features
(decided with the user).

## Scope
- **Access code gate.**
  - Server-only env var `DEMO_ACCESS_CODE` (never `NEXT_PUBLIC_`). When it is not set, the gate
    is off (local development, tests); when set, every page needs the code first.
  - New route `/paasy`: heading "Demon pääsykoodi", one labelled password field "Pääsykoodi",
    button "Jatka". Wrong or empty code: "Väärä pääsykoodi." Right code: an httpOnly, secure
    (in production), `SameSite=Lax` cookie `demo_access` for 30 days, then redirect to `/`
    (which goes on to the login page as today).
  - The proxy checks the cookie before the role routing: without a valid cookie every path
    except `/paasy` redirects to `/paasy`; with one, `/paasy` redirects to `/`.
  - The cookie value is a SHA-256 hash of the code (Web Crypto), not the code itself; changing
    the code in Vercel invalidates every old cookie. Comparison is constant-time.
- **Playwright smoke test setup:** `@playwright/test` dev dependency, `playwright.config.ts`
  (base URL from `E2E_BASE_URL`, default `http://localhost:3000`, Chromium only), env
  `E2E_ACCESS_CODE` for the gate, `npm run test:e2e`. The test (`tests/e2e/smoke.spec.ts`) is
  written by the test session. Vitest only includes `src/**`, so the two never mix.
- **Keep-alive:** `.github/workflows/keepalive.yml`, every 3 days and on manual run, one REST
  request to the hosted project with the publishable key (repository secrets `SUPABASE_URL`,
  `SUPABASE_PUBLISHABLE_KEY`), so the free project does not pause before the evaluation.
- **README: a short "Julkaistu demo" section** only: the live URL, that the access code comes
  with the submission (never in the repo), the demo accounts, "press Palauta demodata first", and
  the deploy steps below. `.env.example` documents `DEMO_ACCESS_CODE`.
- **Deploy (together at the checkpoint, each step on the user's accounts only after their yes):**
  1. Hosted Supabase project (created by the user, linked to the GitHub repo): apply the four
     migrations (GitHub integration on push to `main`, or `npx supabase link` + `npx supabase db
     push`); then once, in the SQL editor: `select public.ensure_demo_users(); select
     public.seed_demo(now());`.
  2. Dashboard auth settings: sign-ups off, Site URL = the Vercel URL.
  3. Push `main` to GitHub (only when the user says so).
  4. Vercel project from the repo, Node 22, env vars `NEXT_PUBLIC_SUPABASE_URL`,
     `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `DEMO_ACCESS_CODE` (chosen by the user).
  5. Smoke test against the Vercel URL, then "Palauta demodata" (BUG-003).

## Out of scope
- Full README rewrite and KUVAUS.md: a final plan after the remaining features.
- New app features (backlog items, regular cleaner etc.): their own plans after this one.
- Rate limiting of code attempts, several codes, expiring codes, per-person access.
- `scripts/create-demo-users.ts` from the project plan: `ensure_demo_users()` creates the users
  with SQL on the hosted project too.
- Custom domain, analytics, monitoring, CI running the full test suite.

## Approach
**Access feature (`src/features/access/`).**
- `gate.ts` (pure): `accessRedirect(pathname, hasAccess): string | null`: `/paasy` when there is
  no access and the path is not `/paasy`, `/` when there is access and the path is `/paasy`, else
  null. `ACCESS_PATH`, `ACCESS_COOKIE`, `ACCESS_MAX_AGE_SECONDS`.
- `token.ts`: `accessToken(code)` (hex SHA-256 of `"kotova-demo:" + code` with
  `crypto.subtle`), `tokensMatch(a, b)` (constant-time over equal-length hex).
- `actions.ts`: `submitAccessCode(prev, formData)`: compares the typed code's token with the
  configured one; on success sets the cookie and redirects to `/`; else `{ error: 'Väärä
  pääsykoodi.' }`. When the gate is off it just redirects to `/`.
- `components/AccessForm.tsx` (client, `useActionState`), `src/app/paasy/page.tsx` (thin).
- `src/shared/env.ts`: `getAccessCode(): string | null` (trimmed, empty means off), separate from
  the required Supabase vars so a missing code never breaks local development.
- `src/proxy.ts`: first `accessRedirect`; if it redirects, return that response; otherwise the
  existing session and role routing. Server actions go through the proxy too, so the login action
  also needs the cookie.
Rejected: Vercel password protection (paid plan only); HTTP basic auth (browser dialog, no way to
explain it in Finnish, awkward on phones).

**Playwright.** One config, no global setup. The test enters the access code if the gate shows,
logs in with the demo buttons (the evaluator's path), presses "Palauta demodata" first so it can
start from any state, and again at the end.

**Keep-alive.** `GET /rest/v1/customers?select=id&limit=1` as anon. Anon has no grants, so the
answer is a permission error, but the request reaches Postgres, which is what counts as activity.
The job fails only if the host does not answer. Rejected: a Vercel cron (needs a route and a
secret key).

**Deploy safety.** Commands that need credentials (Supabase login, DB password, Vercel, git push)
are run by the user or after their explicit yes. The unrelated "marketplace" project is never
touched.

## Files to touch
- `src/features/access/` (new): `gate.ts`, `token.ts`, `actions.ts`, `components/AccessForm.tsx`,
  `index.ts`; `src/app/paasy/page.tsx` (new); `src/proxy.ts`; `src/shared/env.ts`.
- `package.json`, `package-lock.json` (`@playwright/test`, `test:e2e`), `playwright.config.ts`
  (new), `.gitignore` (`test-results/`, `playwright-report/`).
- `.github/workflows/keepalive.yml` (new).
- `README.md` (short "Julkaistu demo" section), `.env.example`, `CLAUDE.md` (commands table:
  `npm run test:e2e`; layout: `features/access`), `CHANGELOG.md`, `docs/BUGS.md` (BUG-003
  mitigation).

## Acceptance criteria
1. AC1: `accessRedirect` returns `/paasy` for any path except `/paasy` (and `/paasy/`) when there
   is no access, `/` for `/paasy` with access, and null otherwise.
2. AC2: `accessToken` is deterministic, differs for different codes, and is not the code itself;
   `tokensMatch` is true only for equal tokens (false for different length or content).
3. AC3: With `DEMO_ACCESS_CODE` set: opening `/`, `/kirjaudu`, `/asiakas` or
   `/tyonjohto/pyynnot/<id>` without the cookie redirects to `/paasy`; a wrong or empty code shows
   "Väärä pääsykoodi." and sets no cookie; the right code sets `demo_access` (httpOnly, 30 days)
   and lands on the login page; after that the app works exactly as before.
4. AC4: Without `DEMO_ACCESS_CODE` (or empty), the gate is off: every route behaves as before and
   `/paasy` redirects to `/`.
5. AC5: The code never appears in the cookie, the HTML, the client bundle or the repo.
6. AC6: `npm run test:e2e` runs Playwright (Chromium) against `E2E_BASE_URL` or
   `http://localhost:3000`; `npm test` still runs only Vitest.
7. AC7 (test written by the test session): the smoke test passes locally with the gate on: access
   code; reset; supervisor login; 4 open requests; scenario 3, Laura's "i"; assign Laura and see
   the confirmation; customer 2 sees "Hyväksytty" and no cleaner name; reset.
8. AC8: The same smoke test passes against the Vercel URL.
9. AC9: On the hosted project: sign-ups are disabled, the demo accounts log in, a customer cannot
   see the other customer's data or cleaner data, and the app uses only the publishable key.
10. AC10: The keep-alive workflow finishes green on manual dispatch.
11. AC11: README has the "Julkaistu demo" section (URL, accounts, where the code comes from,
    reset first, deploy steps); `.env.example` documents `DEMO_ACCESS_CODE`; no emojis or em/en
    dashes; `git grep` finds no secret key or access code value.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1 | unit (`accessRedirect`) | trailing slash, `/paasyX`, `/` , nested paths |
| AC2 | unit (`accessToken`, `tokensMatch`) | empty code, unicode, different lengths |
| AC3, AC4 | manual at the checkpoint (dev server with and without the env var); E2E covers the gate | server action POST without cookie, code with spaces |
| AC5 | review + manual (cookie value, page source) | |
| AC6 | manual run of both commands | no server running |
| AC7, AC8 | E2E (Playwright), local and Vercel | starts from a changed state |
| AC9 | manual on the hosted URL | wrong password, customer 1 vs 2 |
| AC10 | manual dispatch in GitHub Actions | |
| AC11 | review, `git grep` | |

## Risks & open questions
- The new Supabase project is not visible to the Supabase connector in this session (it lists
  only "marketplace" in org "Kudos"). The project ref and URL are needed at the checkpoint; the
  CLI path works either way.
- `ensure_demo_users()` writes to `auth.users` directly; this works as `postgres` on hosted
  Supabase. If the hosted auth schema refuses it, the fallback is a one-off local call to the Auth
  admin API with the secret key, run by the user and never committed.
- No rate limiting on `/paasy`: a guessable code could be brute-forced. The README tells the
  user to choose a long code (for example three random words); the data is fictional either way.
- The proxy runs before every request, so a bug in the gate locks everyone out; the gate-off
  default and the unit tests for `accessRedirect` reduce that risk, and the smoke test runs with
  the gate on.
- GitHub integration applies migrations only on push to the production branch; seed is not run
  there, hence the one-time SQL step.
- BUG-003: short-notice scenarios go stale hours after a reset; README says reset first.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- The access page skips the role routing when the gate is on (`/paasy` must be reachable before login), and with the gate off the proxy redirects `/paasy` to `/` itself. `isAccessPath(pathname)` was added to `gate.ts` for that.
- `getAccessCode()` lives in `src/shared/env.ts` next to `getEnv()`, as planned; it reads `process.env.DEMO_ACCESS_CODE` at request time, so changing the code in Vercel needs only a redeploy, not a code change.
- Hosted Supabase setup was done at the checkpoint with the user: project `kcshynvrultfxvrfsdfx` linked with `npx supabase link`, the four migrations applied with `npx supabase db push --remote` (this CLI version targets the local stack unless `--remote` is given), `ensure_demo_users()` and `seed_demo(now())` run in the SQL editor (result: 3 demo users, 9 cleaners, 4 open requests), sign-ups turned off. The README deploy step 1 now says `--remote`.
- Vercel, the GitHub push, the keep-alive secrets and the smoke test against the live URL (AC8 to AC10) happen after the review and merge, because Vercel builds from `main` on GitHub.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->
**Lighter process (deadline):** unit tests for `accessRedirect`, `isAccessPath`, `accessToken`,
`tokensMatch`; the Playwright smoke test `tests/e2e/smoke.spec.ts` (AC7); mutation checks only for
the gate logic. AC8 to AC10 are run after the merge and deploy, not by the test session.

**How to run:** `npm run db:start`, `npm run db:reset`. Gate on locally: put
`DEMO_ACCESS_CODE=<any code>` in `.env.local` (remove it afterwards) and run `npm run dev`; then
`E2E_ACCESS_CODE=<same code> npm run test:e2e`. Only one `next dev` may run per folder; if one is
already running on port 3000, use it (gate off) or `npm run build` and
`DEMO_ACCESS_CODE=<code> npx next start -p 3100` with `E2E_BASE_URL=http://localhost:3100`.

**Pure functions**
- `@/features/access`: `ACCESS_PATH` ('/paasy'), `ACCESS_COOKIE` ('demo_access'),
  `ACCESS_MAX_AGE_SECONDS` (30 days), `isAccessPath(pathname)` (trailing slash ignored),
  `accessRedirect(pathname, hasAccess)` ('/paasy' | '/' | null), `accessToken(code):
  Promise<string>` (64 hex chars), `tokensMatch(a, b)`.
- `@/shared/env`: `getAccessCode()` (trimmed `DEMO_ACCESS_CODE` or null).

**Routes and UI for the smoke test**
- `/paasy`: heading "Demon pääsykoodi", password field labelled "Pääsykoodi", button "Jatka",
  error "Väärä pääsykoodi." (role alert). Right code goes to `/` and on to `/kirjaudu`.
- Login: demo buttons "Työvuorosuunnittelija", "Asiakas 1", "Asiakas 2" fill the form, then the
  "Kirjaudu" submit button; logout button "Kirjaudu ulos".
- `/tyonjohto`: "Palauta demodata" (browser `confirm`, accept it), banner "Demodata palautettu.",
  queue links named "Avaa pyyntö: <kohde>" (4 after a reset; scenario 3 is "Toimitalo Länsi").
- Request page: button "Näytä pisteiden peruste: Laura Salo", button "Valitse Laura Salo",
  confirmation heading "Pyyntö hyväksytty ja siivooja määrätty".
- `/asiakas` (Asiakas 2): the request for "Toimitalo Länsi" shows "Hyväksytty"; no cleaner name
  appears anywhere on the customer page.

**Config:** `playwright.config.ts` (testDir `tests/e2e`, Chromium, one worker, base URL from
`E2E_BASE_URL`, locale fi-FI, time zone Europe/Helsinki); `npm run test:e2e`.

**Existing tests changed:** none.

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
Unit, `src/features/access/gate.test.ts`:
- AC1: without access, `/`, `/kirjaudu`, `/asiakas`, nested `/tyonjohto/pyynnot/<id>` redirect to `/paasy`.
- AC1: without access, `/paasy` and `/paasy/` give null (no redirect loop).
- AC1: `/paasyX` and `/paasy-foo` are not the access page: redirect without access, null with access.
- AC1: with access, `/paasy` and `/paasy/` redirect to `/`; other paths give null.
- AC1 (deviation): `isAccessPath` true for `/paasy` and `/paasy/`, false for `/paasyX`, `/`, `/paasy/x`.

Unit, `src/features/access/token.test.ts`:
- AC2: same code gives the same token; it is 64 lowercase hex chars.
- AC2: different codes (including case and whitespace differences) give different tokens.
- AC2: the token does not contain the code (also for a 64-hex-like code) and is not plain SHA-256 of the code alone.
- AC2: empty and unicode codes give valid 64-hex tokens, unicode distinct from its ASCII lookalike.
- AC2: `tokensMatch` true for equal tokens; false for one differing char (first and last), different length, empty vs token.

E2E, `tests/e2e/smoke.spec.ts` (AC3 gate part, AC7):
- AC3: opening `/` without the cookie lands on `/paasy`; a wrong code shows "Väärä pääsykoodi."; the right code goes to the login page (skipped when `E2E_ACCESS_CODE` is not set and the gate is off).
- Found while running: after the right code the login page shows but the URL stays at `/` (BUG-004, low). The E2E asserts the login heading instead of the URL; not skipped, since AC3 only asks to land on the login page.
- Run results: `E2E_BASE_URL=http://localhost:3100 E2E_ACCESS_CODE=<code> npm run test:e2e` against `next start` with `DEMO_ACCESS_CODE` set (no `.env.local` change): 2 passed, twice in a row. Gate off against `npm run dev` on 3000: AC3 skipped, AC7 passed.
- AC7: supervisor login with the demo button; "Palauta demodata" first (starts from any state); 4 open requests; open "Toimitalo Länsi"; Laura Salo's score explanation opens; assign Laura and see the confirmation; customer 2 sees "Hyväksytty" for Toimitalo Länsi and no "Laura Salo" on the page; supervisor resets again.

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| gate.test: no loop on /paasy | `if (!hasAccess) return ACCESS_PATH;` | yes (1 test) | yes |
| gate.test: access page redirects to / | with access `return null;` | yes (1 test) | yes |
| gate.test: trailing slash | trailing slash regex made a no-op | yes (3 tests) | yes |
| gate.test: /paasyX not the access page | `isAccessPath` uses `startsWith` | yes (2 tests) | yes |
| gate.test: no access redirects every path | without access `return null;` | yes (2 tests) | yes |
| token.test: not a plain hash of the code | prefix dropped from the hashed input | yes (1 test) | yes |
| token.test: 64 lowercase hex | `padStart` removed | yes (2 tests) | yes |
| token.test: different lengths false | length check removed | yes (1 test) | yes |
| token.test: one differing char false | `return true;` | yes (1 test) | yes |
| token.test: last char differs | loop skips the last character | yes (1 test) | yes |

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->
Lighter review (agreed deadline process): blockers, real bugs, gate/proxy safety, secrets, keep-alive. AC8 to AC10 happen after the merge and are not judged here.

What I ran: `npm run lint`, `npm run typecheck`, `npm test` (23 files, 291 passed), `npm run build` (ok, `/paasy` static, proxy built). Gate probe with `DEMO_ACCESS_CODE` set on `next start`: `/`, `/kirjaudu`, `/asiakas`, `/tyonjohto/pyynnot/x` and a server action POST to `/kirjaudu` without the cookie all 307 to `/paasy`; `/paasy` 200; `/paasy/` 308 to `/paasy` (no loop); right cookie: `/` goes on to `/kirjaudu` and `/paasy` to `/`; a forged cookie goes to `/paasy`. The code value is not in `.next/static` nor in the `/paasy` HTML. Re-ran one mutation (`tokensMatch` length check returns true): 1 test failed as expected; restored, `git diff --exit-code` clean.

Gate safety: no lock-out path found (gate off when the env var is blank, `/paasy` excluded from its own redirect, the action route skips role routing); the code stays server-only (`getAccessCode` reads a non-`NEXT_PUBLIC_` var, only imported by the proxy and the server action); the cookie holds a prefixed SHA-256, compared in constant time; trimming is the same on both sides. Keep-alive workflow is correct: secrets via env, missing secrets fail loudly, only 000 or 5xx fail. No secret keys in the repo (`git grep` for `sb_secret` and `service_role` finds only comments).

- [nit] .claude/launch.json:18: a literal local test code `testi-portti-koodi` is committed. Harmless as a local value, but AC11 asks that no access code value is in the repo → never use that value on Vercel (or read it from the shell env instead of hard-coding it).
- [nit] src/proxy.ts:42: the gate protects the Next app only. The Supabase URL and publishable key are in the static chunks (excluded from the matcher, as they must be) and the demo passwords are in the README, so someone without the code could talk to Supabase directly as a demo user. Accepted for fictional data → name it as a known limitation in KUVAUS.md in the final plan.
- BUG-004 (URL stays at `/` after the right code) is logged as low; agreed, the fix (redirect the action straight to `/kirjaudu`) can wait.

**Verdict: Approved**

## Fix log
<!-- /fix: each finding and how it was resolved. -->
