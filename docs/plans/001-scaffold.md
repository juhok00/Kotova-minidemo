# 001: Project scaffold

**Status:** Done
**Branch:** feature/001-scaffold

(The overall project plan lives in `docs/PROJECT-PLAN.md`. Approved by the user in chat on 2026-12-01.)

## Goal
Give the repo a working, empty Next.js + Supabase app. Lint, typecheck, tests and build all pass. The hooks run real commands. A local Supabase stack starts with one command. The home page proves the app can reach the database. Every later plan builds on this.

## Steps before implementation (after approval)
1. Fast-forward merge `chore/project-decisions` into `main`. It only holds docs, and plan 001 must start from `main` with those decisions in it.
2. Create `feature/001-scaffold` from `main`.
3. Copy this plan to `docs/plans/001-scaffold.md` with `**Status:** Approved`.
4. Run `node .claude/hooks/phase.mjs set implement 001`.

## Scope
- Next.js 16 (App Router, `src/` dir, TypeScript strict, Tailwind v4, ESLint flat config, Turbopack default). The `@/*` alias points to `src/*`.
- Generate with `create-next-app` in a scratch directory and copy the files in. It refuses non-empty folders, and this repo already has CLAUDE.md, `.claude/` and `docs/`. Remove the boilerplate (SVGs, demo CSS, demo page).
- Supabase CLI as an npm dev dependency (`supabase`). Run `npx supabase init` to create `supabase/config.toml`, then set:
  - `[auth] enable_signup = false`
  - `site_url = "http://localhost:3000"`
- Supabase clients in `src/shared/supabase/`:
  - `server.ts`: `createServerClient`, using `cookies()`.
  - `client.ts`: `createBrowserClient`.
  - `session.ts`: an `updateSession()` helper that refreshes the auth cookie.
- `src/proxy.ts` calls `updateSession()`. Next 16 renamed `middleware.ts` to `proxy.ts`, so CLAUDE.md and PROJECT-PLAN.md get this rename too. Role routing comes in 004.
- `src/shared/env.ts` validates env vars with zod:
  - It reads `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (current Supabase naming; local `supabase status` prints it).
  - A missing or invalid value throws an error that names the variable.
- `src/shared/supabase/health.ts` has a `checkDatabaseConnection()` function.
  - It calls the Auth health endpoint (`{url}/auth/v1/health`, with the key).
  - It returns `{ ok: true }` or `{ ok: false, message }`, where the message is in Finnish.
  - It never throws.
- `src/app/layout.tsx`: `<html lang="fi">`, Finnish metadata ("Siivouksen muutospyynnöt (demo)"), a plain Tailwind shell.
- `src/app/page.tsx` is a temporary Finnish home page with the title, one sentence on what the demo is, and the connection status: "Tietokantayhteys toimii", or "Tietokantaan ei saada yhteyttä: ..." with a hint to run `npx supabase start`. Plan 004 replaces it with a redirect to login.
- `package.json`:
  - scripts: `dev`, `build`, `start`, `lint` (`eslint .`), `typecheck` (`tsc --noEmit`), `test` (`vitest run --passWithNoTests`), `test:watch`, `format` (`prettier --write .`), `db:start`, `db:stop`, `db:reset`, `db:test` (`supabase test db`)
  - `"engines": { "node": ">=22" }`, plus `.nvmrc` with `22`
- `vitest.config.ts`: node environment, `@` alias, includes `src/**/*.test.ts(x)`. jsdom is added later, only when component tests need it.
- Prettier with `eslint-config-prettier`. One small `.prettierrc`: single quotes, 100-character lines.
- `.env.example` with both variables and comments on where to get the local values. Extend `.gitignore` with `.next/`, `next-env.d.ts`, `*.tsbuildinfo`, `.vercel`, `supabase/.temp/` and `supabase/.branches/`.
- `.claude/workflow.config.json`: lint `npm run lint`, typecheck `npm run typecheck`, test `npm test`. DB tests stay out of the Stop hook, because they need Docker running. Reviewers run `npm run db:test`.
- CLAUDE.md commands table filled in. Short Finnish `README.md` with local setup (install, `npm run db:start`, copy env, `npm run dev`); plan 007 expands it.
- CHANGELOG entry (#001).

## Out of scope
- DB tables, migrations, RLS and seed (002).
- Login, roles, role routing (004).
- Feature folders: created by the plans that first use them. Git does not track empty folders.
- `date-fns` (003), Playwright (007), deploy (007).

## Approach
`create-next-app` defaults keep the setup standard and easy to explain. The health check uses the Auth health endpoint because it works before any table exists. It is a pure async function, given `fetch` and the env, so the test session can test it without a network. `env.ts` fails fast with a clear message, so a missing `.env.local` doesn't turn into a vague Supabase error. Session refresh in `proxy.ts` is the pattern Supabase documents for `@supabase/ssr`; doing it now means 004 only adds the role check.

Dependencies, each with a reason:
- `next`, `react`, `react-dom`, `tailwindcss` (+ `@tailwindcss/postcss`), `eslint-config-next`: the agreed stack.
- `@supabase/supabase-js`, `@supabase/ssr`: Supabase clients with cookie-based auth for the App Router.
- `zod`: validation at the boundary (env now, forms later).
- `supabase` (dev): the CLI, without a global install.
- `vitest` (dev): unit tests.
- `prettier`, `eslint-config-prettier` (dev): consistent formatting, so diffs stay readable for the reviewer.

## Files to touch
- New: `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.ts`, `.prettierrc`, `.nvmrc`, `.env.example`, `README.md`
- New: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/proxy.ts`
- New: `src/shared/env.ts`, `src/shared/supabase/{server,client,session,health}.ts`
- New: `supabase/config.toml` (from `supabase init`, edited)
- Edit: `.gitignore`, `.claude/workflow.config.json`, `CLAUDE.md` (commands table, `proxy.ts`), `docs/PROJECT-PLAN.md` (`proxy.ts`), `CHANGELOG.md`

## Acceptance criteria
1. AC1: After `npm install`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` each exit with code 0 on a clean checkout. `npm test` passes even with no test files.
2. AC2: `npm run dev` serves `/`. The HTML has `lang="fi"` and the page shows the Finnish title and description.
3. AC3: With the local stack running (`npm run db:start`) and `.env.local` filled in from `.env.example`, `/` shows "Tietokantayhteys toimii".
4. AC4: With the stack stopped, `/` still renders (no error page) and shows "Tietokantaan ei saada yhteyttä" with a hint to run `npx supabase start`.
5. AC5: `checkDatabaseConnection()` returns `{ ok: true }` for a 200 response. It returns `{ ok: false, message }` with a Finnish message for a non-2xx response and for a network error, and never throws.
6. AC6: The env parser accepts valid values. It throws an error naming the variable when `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is missing, empty, or (for the URL) not a valid URL.
7. AC7: `supabase/config.toml` has `enable_signup = false` under `[auth]`. On the running local stack, a sign-up attempt through the API is rejected.
8. AC8: The Stop hook runs `npm run lint`, `npm run typecheck` and `npm test` (from `.claude/workflow.config.json`). No `.env.local` or keys are committed; `.env.example` exists.
9. AC9: Requests to `/` pass through `src/proxy.ts` without errors when there is no session.

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1 | Command run (review) | Fresh `npm ci` |
| AC2 | Manual / review: curl the page | |
| AC3, AC4 | Manual (checkpoint) | Stack stopped, wrong key |
| AC5 | Unit (Vitest, injected `fetch`) | 200, 500, 401, fetch rejects |
| AC6 | Unit (Vitest, pure parser taking an env object) | Missing, empty string, malformed URL |
| AC7 | Manual / review: curl `auth/v1/signup` against the local stack | |
| AC8 | Review: inspect the config, `git ls-files` | |
| AC9 | Manual: load `/` logged out | |

## Risks & open questions
- Node 26 locally vs 22 on Vercel: `engines: >=22` allows both. Plan 007 sets Vercel to Node 22.
- Supabase key naming (publishable vs anon) differs between older docs and the current CLI. The implementation follows what `npx supabase status` prints and documents it in `.env.example`.
- The first `npx supabase start` downloads Docker images (a few GB, several minutes).

## Verification
1. Run `npm ci`, then lint, typecheck, test and build. All exit 0.
2. Run `npm run db:start`, copy `.env.example` to `.env.local` with the values from `npx supabase status`, then `npm run dev`. `/` shows "Tietokantayhteys toimii".
3. Run `npm run db:stop` and reload. The Finnish error is shown and nothing crashes.
4. Curl `/auth/v1/signup` on the local stack. Sign-up is disabled.
5. Hands-on checkpoint with the user (steps 2 and 3 in the browser pane). Then the changelog, the handoff and the commit `feat(001): scaffold Next.js and Supabase`.
---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- Supabase CLI 3.5 writes `supabase/config.jsonc` (JSON with comments), not `config.toml`. The setting is `"enable_signup": false` inside `"auth"`. AC7 applies to that file.
- No `postcss.config.mjs`: Next 16.4's template wires Tailwind v4 through `@tailwindcss/turbopack` in `next.config.ts`. Kept the template default.
- The template enabled `cacheComponents` and `partialPrefetching`. Turned both off: every page depends on the logged-in user and live data, so request-time rendering is simpler to reason about and explain.
- `@types/node` raised from the template's `^20` to `^22` (matches the Node 22 target, and Vitest 5 needs it as a peer).
- `typecheck` script is `next typegen && tsc --noEmit`: Next 16 generates global route types (`LayoutProps`) that plain `tsc` cannot see otherwise.
- Added `.prettierignore` (Markdown, lockfile, Supabase config are not reformatted) and `.claude/launch.json` (dev server preview config).
- Local Supabase ports moved from 543xx to 553xx (API on 55321) in `supabase/config.jsonc` and `.env.example`, so this project can run alongside another local Supabase project that uses the defaults.
- Kept Next's generated `AGENTS.md` (points agents at the bundled Next 16 docs; `next dev` re-creates it anyway).

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->

**Exported functions (unit-testable, no network needed):**
- `parseEnv(source: Record<string, string | undefined>): Env` in `src/shared/env.ts`.
  Returns `{ NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY }` or throws an `Error`
  whose message names every missing or invalid variable. (`getEnv()` calls it with `process.env`.)
- `checkDatabaseConnection({ url, key, fetchFn?, timeoutMs? }): Promise<ConnectionStatus>` in
  `src/shared/supabase/health.ts`. `ConnectionStatus` is `{ ok: true } | { ok: false; message: string }`.
  `fetchFn` defaults to global `fetch`; pass a fake to test. Requests `GET {url}/auth/v1/health` with
  header `apikey: key`. The failure message is Finnish and starts with "Tietokantaan ei saada yhteyttä".

**Routes:** `/` (Finnish home page with the connection status). `src/proxy.ts` runs on every page request.

**How to run:**
- Docker running, then `npm run db:start` (API on http://127.0.0.1:55321).
- `.env.local` from `.env.example`, values from `npx supabase status` (`API_URL`, `PUBLISHABLE_KEY`).
- `npm run dev` (http://localhost:3000). `npm run db:stop` to see the failure state.
- Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
- Vitest picks up `src/**/*.test.{ts,tsx}` in a node environment; `@/` maps to `src/`.

**Supabase config:** `supabase/config.jsonc`, `auth.enable_signup` is `false`.
Sign-up check: `POST {API_URL}/auth/v1/signup` with the publishable key returns 422 `signup_disabled`.

**Existing tests changed:** none (there were none).

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
Unit tests (Vitest). AC1 to AC4 and AC7 to AC9 are command runs or manual checks for the review, not unit tests.

`src/shared/supabase/health.test.ts` (AC5, injected fake `fetch`):
- AC5: 200 response returns `{ ok: true }`.
- AC5: requests `GET {url}/auth/v1/health` with the `apikey` header set to the key.
- AC5: 500 response returns `{ ok: false }` with a Finnish message starting "Tietokantaan ei saada yhteyttä".
- AC5: 401 response (wrong key) returns `{ ok: false }` with the Finnish message.
- AC5: `fetch` rejects (network error): resolves to `{ ok: false }` with the Finnish message, does not throw.
- AC5 edge: `fetch` never answers: resolves to `{ ok: false }` after `timeoutMs` instead of hanging.

`src/shared/env.test.ts` (AC6, pure `parseEnv`):
- AC6: valid URL and key are accepted and returned.
- AC6: missing URL throws an error naming `NEXT_PUBLIC_SUPABASE_URL`.
- AC6: empty-string URL throws naming `NEXT_PUBLIC_SUPABASE_URL`.
- AC6: malformed URL (`not-a-url`) throws naming `NEXT_PUBLIC_SUPABASE_URL`.
- AC6: missing key throws naming `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- AC6: empty-string key throws naming `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- AC6 edge: both missing: the error names both variables.

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| AC5: returns { ok: true } for a 200 response | `health.ts`: `if (response.ok)` to `if (!response.ok)` | Yes (got ok: false) | Yes |
| AC5: requests the Auth health endpoint with the apikey header | `health.ts`: path `/auth/v1/health` to `/auth/v1/status` | Yes (URL mismatch) | Yes |
| AC5: Finnish failure message for a 500 response | `health.ts`: always `return { ok: true }` | Yes (ok was true) | Yes |
| AC5: does not throw when fetch rejects | `health.ts`: `catch` rethrows the error | Yes (rejected) | Yes |
| AC5 edge: failure after timeoutMs when the server never answers | `health.ts`: removed `signal: AbortSignal.timeout(timeoutMs)` | Yes (test timed out) | Yes |
| AC6: accepts a valid URL and key | `env.ts`: return `{}` instead of `result.data` | Yes (got {}) | Yes |
| AC6: throws naming the URL variable when malformed | `env.ts`: `z.url()` to `z.string().min(1)` | Yes (did not throw) | Yes |
| AC6: throws naming the key variable when empty | `env.ts`: key `z.string().min(1)` to `z.string()` | Yes (did not throw) | Yes |
| AC6 edge: names both variables when both are missing | `env.ts`: message uses `names[0]` instead of `names.join(', ')` | Yes (only one name) | Yes |

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->
Reviewed 2026-12-01 against `git diff 56339ec..HEAD`. What I ran:
- Fresh clone + `npm ci` (Node 26.14): `lint`, `typecheck`, `test` (13 passed), `build` all exit 0 (AC1).
- Running `next dev` with the local stack up: `/` returns 200, `<html lang="fi">`, title, description, "Tietokantayhteys toimii." (AC2, AC3). A garbage `sb-*-auth-token` cookie also returns 200 (AC9).
- `npm run db:stop`, reload: 200 with "Tietokantaan ei saada yhteyttä: palvelin ei vastaa. Käynnistä paikallinen Supabase komennolla npx supabase start." Then `db:start` again (AC4).
- `POST /auth/v1/signup` with the publishable key: 422 `signup_disabled`. `auth.enable_signup` is `false` in `supabase/config.jsonc` (AC7, deviation from `.toml` justified).
- `.claude/workflow.config.json` runs the three npm commands; `git ls-files` shows only `.env.example`, no `.env.local` or keys (AC8).
- Mutation checks re-run in a scratch clone (each restored, `git diff --exit-code` clean, full suite green after): `names.join` to `names[0]` fails the AC6 edge test; removing `AbortSignal.timeout` makes the AC5 timeout test time out; `/auth/v1/health` to `/auth/v1/healthz` fails the endpoint test. All match the table.

Findings:
- [nit] src/shared/supabase/health.ts:25: the local gateway does not validate `apikey` (verified: `/auth/v1/health`, `/auth/v1/settings` and `/rest/v1/` all return 200 with `apikey: wrong`), so a wrong key still shows "Tietokantayhteys toimii", and the AC5 test "401 response (wrong key)" describes a case that does not happen locally → add one line to the doc comment that the check proves reachability only, not a valid key; a wrong key surfaces at login in 004.
- [nit] src/shared/supabase/health.ts:33: a 401/403 response also gets the "start Supabase" hint, which points at the wrong fix → for 401/403 hint at checking `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` instead (only if cheap; low value given the item above).
- [nit] AGENTS.md:5,7 and supabase/config.jsonc:461-462: contain em dashes, against the writing-style rule. Both are tool-generated (`next dev` re-adds AGENTS.md) → add a one-line exemption for generated files to the CLAUDE.md writing-style section rather than editing them.
- [nit] vitest.config.ts:1: Vitest prints a Vite warning ("ESM syntax in a file loaded as CommonJS") on every run → rename to `vitest.config.mts`.

Plan conformance: all nine ACs implemented and checked; nothing out of scope (`.claude/launch.json`, `.prettierignore`, `AGENTS.md`, port change and config changes are all listed under Deviations with reasons). Security: no secrets committed, env validated at the boundary, only the publishable key is used, sign-up disabled. Tests cover AC5 and AC6 including edge cases, no irrelevant or skipped tests. Changelog entry is accurate. No bugs found that need a BUGS.md entry.

**Verdict: Approved**

## Fix log
<!-- /fix: each finding and how it was resolved. -->
