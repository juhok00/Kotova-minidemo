# CLAUDE.md

## Project

Browser demo for a cleaning company's supervisor and customers. Customers request a booking move or a
scope change (duration, tasks). The supervisor sees the situation, gets cleaners ranked with Finnish
explanations, and handles the exception where nobody meets the hard constraints. Separate demo
environment: fictional data only, no real personal data, no connections to real company systems.

The full approved project plan (decisions, research, phases, folder layout) is in
`docs/PROJECT-PLAN.md`. Read it before planning any phase.

**Stack:** Next.js (App Router) + TypeScript, Server Actions, zod, Tailwind CSS, Supabase (Postgres,
Auth email + password, RLS), Vitest, Playwright (one optional E2E test), `date-fns` + `@date-fns/tz`.
Deploy: Vercel + a separate free Supabase project used only for this demo. Node 22 LTS (`engines`).
Supabase CLI is an npm dev dependency: always run it as `npx supabase ...` (no global install).

**Commands** (the hooks run lint/typecheck/test from `.claude/workflow.config.json`; keep both in sync):

| Task       | Command |
|------------|---------|
| Install    | `npm install` |
| Local DB   | `npm run db:start` / `npm run db:stop` / `npm run db:reset` (Docker must be running) |
| Dev server | `npm run dev` (needs `.env.local`, see `.env.example`) |
| Lint       | `npm run lint` |
| Typecheck  | `npm run typecheck` |
| Tests      | `npm test` |
| DB types   | `npm run db:types` (regenerates `src/shared/supabase/database.types.ts` from the local DB) |
| DB tests   | `npm run db:test` (pgTAP, from plan 002; needs the local DB running, not run by the hook) |
| E2E smoke  | `npm run test:e2e` (Playwright, from plan 007; needs the app running, `E2E_BASE_URL` and `E2E_ACCESS_CODE` for the deployed site) |
| Format     | `npm run format` |
| Build      | `npm run build` |

Next.js 16 differs from older versions (e.g. `middleware.ts` is now `src/proxy.ts`). Read the bundled
docs in `node_modules/next/dist/docs/` before writing Next.js code (see `AGENTS.md`).

### Layout (by business domain)

- `src/app/`: thin routes only, Finnish URLs (`/kirjaudu`, `/asiakas`, `/tyonjohto`, `/tyonjohto/pyynnot/[id]`).
- `src/features/<domain>/`: `auth`, `access` (demo access code gate), `bookings`, `change-requests`, `matching`, `assignment`, `demo`, `supervisor` (dashboard shell and front page), `cleaners` (cleaners overview), `calendar` (week and month views).
  Each holds its own components, actions, queries, zod schemas and domain constants.
- `src/shared/`: `supabase/` clients, `time/` Helsinki helpers, `ui/` generic components.
- `supabase/`: `config.jsonc`, migrations, `seed.sql`, pgTAP tests. No manual changes in the Supabase dashboard.
- Rules: a feature imports from `shared/` and from another feature's `index.ts` only.
  `features/matching/` is pure TypeScript: no Supabase, no React, no I/O.

### Key decisions (details and reasons in `docs/PROJECT-PLAN.md`)

- **Language:** UI in Finnish. Code, identifiers and comments in English. README.md and KUVAUS.md in Finnish.
- **Time:** everything in Europe/Helsinki. Weeks are ISO Monday to Sunday. Shifts use `tstzrange`.
- **Roles:** `supervisor` | `customer`, stored in `app_metadata.role` (read from the JWT in `src/proxy.ts`, the Next 16 name for middleware).
  RLS helpers `is_supervisor()` and `my_customer_id()`. The app always queries as the logged-in user;
  no service-role key at runtime. Customers never see cleaner data.
- **Urgency** is computed at read time from `min(original start, requested start) - now`:
  advance (24 h or more), short notice (under 24 h), in progress (started; stretch goal).
- **Hard constraints:** available (weekly availability or reserve slot, no absence), no overlapping
  shift, 30 min travel buffer on both sides when the area differs, required skills (from tasks),
  required site qualifications, hours rules below.
- **Hours:** `contract_minutes_per_week` per cleaner plus `HARD_WEEKLY_CAP_MINUTES` = 48 h.
  Over contract hours inside a reserve slot is allowed with no penalty (consent to extra work).
  Over contract hours without reserve, or over 48 h, is a near-match that needs a supervisor override
  with a reason. The fairness score never applies to reserve volunteers.
- **Qualifications** (`hygieniapassi`, `turvallisuusselvitys`, `tyoturvallisuuskortti`,
  `rokotussuoja_48`) are a hard constraint separate from skills. Vaccination is stored only as yes/no.
- **Soft scoring** weights depend on the urgency tier. Every candidate gets a Finnish explanation.
- **Exception actions:** propose the 3 nearest qualifying slots (customer picks one, which auto-assigns),
  override with a mandatory reason, or reject with a mandatory reason. All go to `audit_log`.
- **Double booking** is prevented by a `btree_gist` exclusion constraint. All assignments go through the
  `assign_shift` RPC in one transaction; a `23P01` conflict becomes a friendly message.
- **Seed** is `seed_demo(now)`, relative to now. The supervisor's "Palauta demodata" calls `reset_demo()`.

## Writing style

- **No emojis** anywhere: code, comments, UI text, docs, commit messages.
- Time ranges in the UI use a plain hyphen with spaces, for example "8.00 - 10.30" (decided
  2026-12-02; the earlier no-dash rule was dropped).
- Keep it simple and readable over clever. Every decision must be explainable in an interview.

---

## IMPORTANT rules

- **IMPORTANT: Every change that is not a small change goes through all four phases below, in order. Never skip or merge phases.**
- **IMPORTANT: Never write or change application code before the user has explicitly approved the plan in chat.**
- **IMPORTANT: Never write tests for code you implemented, and never review code or tests you wrote. Tests are written in a separate session; the review is done in another separate session that wrote neither.**
- **IMPORTANT: After any temporary change (e.g. breaking code to prove a test fails), verify the code is back in its original state with `git diff` before doing anything else.**
- **IMPORTANT: Never say something works unless you ran it. Report failures honestly, with the output.**
- **IMPORTANT: Never edit `.claude/state/`, never bypass or weaken a hook. If a hook blocks you, fix the cause. If you believe the hook is wrong, stop and tell the user.**
- Record every user-visible change in `CHANGELOG.md` under `## [Unreleased]`.
- Record every bug you notice but do not fix in `docs/BUGS.md`. Never silently ignore a bug, and never silently fix one that is outside the current scope.

## Workflow

| Phase | Command | Session | Produces |
|-------|---------|---------|----------|
| 1. Plan | `/plan <what>` | A | `docs/plans/NNN-slug.md`, approved by the user |
| 2. Implement | `/implement NNN` | A | code, **hands-on checkpoint with the user**, changelog entry, commit |
| 3. Tests | `/write-tests NNN` | **new session B** | tests, mutation checks, commit |
| 4. Review | `/review NNN` | **new session C** | `## Review` with a verdict |
| Fix (if needed) | `/fix NNN` | any session except C | fixes, then `/review NNN` again in a **new** session |

- The plan file is the single source of truth and the only handoff between sessions.
  Do not rely on chat history from other sessions.
- Each command file in `.claude/commands/` has the detailed steps. **Follow it exactly.**
- At the end of each phase, tell the user exactly which command to run next and whether it
  needs a new session.
- A change is **done** only when the review verdict is **Approved**.
- After an Approved review, ask the user before merging the feature branch into `main` locally,
  so the next plan starts from `main`.

### Build phases (one plan each, in this order)

001 scaffold, 002 DB + RLS + seed, 003 matching logic, 004 auth + customer view,
005 supervisor view, 006 exception handling, 007 README/KUVAUS + deploy. Stretch goals
(in-progress split, auto-approval) only after 007 is Approved.

### Small changes

Use `/small <what>` instead of the four phases **only if all** of these hold:
- no new behaviour or logic (e.g. copy/text, styling, typo, config value, dependency patch bump);
- about 20 changed lines or fewer, in one area;
- no new dependency, no API, route or data-model change.

Small changes still need passing checks and a changelog entry. **When in doubt, it is not small: use `/plan`.**

## Enforcement (hooks)

`.claude/settings.json` runs the scripts in `.claude/hooks/`. Workflow state lives in
`.claude/state/workflow.json` and is changed only through `node .claude/hooks/phase.mjs`.

- Code edits are blocked during plan and review, and before the plan is marked Approved.
- New test files cannot be created by the implementing session; the test and review phases
  are blocked for sessions that already worked on that plan.
- When Claude finishes a turn with code changes: lint, typecheck and tests must pass, and
  `CHANGELOG.md` must be updated. In the test phase, application code must be identical
  to the implementation commit.

## Engineering standards

- Read existing code first and follow its patterns. Keep changes focused: no unrelated refactors.
- Small, single-purpose functions and components; clear names over comments; comment the *why*.
- Handle errors explicitly and show the user a useful message. Validate external input at the boundary.
- No secrets in code or commits: use env vars and commit only `.env.example`.
- Accessibility basics: semantic HTML, labelled inputs, keyboard-usable controls.
- No new dependency without a reason in the plan.

## Git

- One branch per plan: `feature/NNN-short-slug`. Small changes: `chore/short-slug`.
- Commit messages: `feat(NNN): …`, `test(NNN): …`, `fix(NNN): …`, `chore: …`.
- Do not push or open pull requests unless the user asks.

## Reference

- `docs/testing.md`: what to test, what not to test, and the mutation-check procedure
- `docs/plans/TEMPLATE.md`: plan file template
- `CHANGELOG.md`, `docs/BUGS.md`
