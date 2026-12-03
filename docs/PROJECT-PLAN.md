# Cleaning-company change-request demo: implementation plan

## Context
A browser demo for a cleaning company. Customers request a booking move or a scope change, the supervisor gets ranked, explained candidate cleaners, and the demo handles the "nobody fits" exception. The repo is empty apart from the Claude workflow (CLAUDE.md, hooks, `/plan > /implement > /write-tests > /review`). The user's brief is the source spec. This plan lists the changes to the brief that came out of reviewing it, maps the build onto the repo workflow, and gives phases, estimates and a folder layout.

## Decisions taken with the user
- **Workflow:** one repo plan (NNN) per build phase. Each one goes through `/plan`, `/implement`, a **hands-on checkpoint**, `/write-tests` (new session), `/review` (new session), and `/fix` if needed. Tests are never written by the session that wrote the code, so the brief's "matching logic + tests" becomes: implement in session A, tests in session B.
- **Hands-on checkpoint:** a new step in `.claude/commands/implement.md`, after the checks pass and before the commit. I start the dev server, say what to try and stop. The user tries the feature and asks for tweaks. I apply tweaks that stay in scope; larger ones go under "Deviations" or into a new plan. Only after the user says OK do I write the handoff and commit. The tweaks have to land before the test session, because it tests against the committed code.
- **Customer picks a proposed slot, then it is auto-assigned.** The pick calls `assign_shift` with the best fully qualified cleaner for that slot. If that cleaner was taken meanwhile (exclusion violation, or the slot no longer qualifies), the request goes back to the queue as `new` with an audit note ("asiakkaan valitsema aika ei enää vapaa").
- **Hours: volunteers are not penalised** (see "Working hours model" below).
- **Qualifications** are a separate hard constraint: `workers.qualifications text[]` and `sites.required_qualifications text[]`. They show up in explanations separately from skills.
- **Writing style:** no emojis, no em or en dashes in code, UI text, docs or commit messages. This gets added to CLAUDE.md.

## Working hours model
Two numbers per cleaner, so wanting extra work is never held against anyone:
- `contract_minutes_per_week`: the cleaner's agreed regular hours, for example 30 h.
- `HARD_WEEKLY_CAP_MINUTES = 48 h`: a single constant. It simplifies the Työaikalaki rule that total working time, overtime included, may average at most 48 h a week. The demo applies it per week. KUVAUS will say so.

Rules:
1. **Above the 48 h cap:** hard constraint. The cleaner only appears as a near-match, and only a supervisor override with a reason can assign them.
2. **Above contract hours, inside a reserve slot:** fully eligible, no penalty. The cleaner put themselves in the reserve, which counts as consent to extra work. The explanation says "lisätyö, ilmoittautunut reserviin, 34/30 h".
3. **Above contract hours, not in the reserve:** near-match ("ylittää sopimustunnit 1,5 h:lla, ei suostumusta"). The supervisor can override with a reason, for example "työntekijä suostui puhelimessa".
4. **The fairness score** ("fewer hours this week ranks higher") applies only to candidates who are not in a reserve slot for that time. Reserve volunteers get the reserve bonus instead and are never pushed down for having worked a lot.

## Research: site qualifications (verified further in plan 002, with sources in KUVAUS)
| Qualification | Legally required for cleaners? | Demo use |
|---|---|---|
| **Hygieniapassi** | The test is handling unpackaged, easily perishable food, not being in the kitchen (Ruokavirasto). Ruokavirasto's own example: a waiter who only carries a finished plate does not need one. A cleaner who cleans a commercial kitchen without touching food is most likely not legally required to have one. Employers and customers often require it for kitchen work anyway. | Commercial kitchen site; the explanation says "asiakkaan vaatimus" |
| **Turvallisuusselvitys** (perusmuotoinen, done by Supo) | Required by the site owner for sensitive premises. Cleaners are an explicit example role in a Turku city guideline. Needs written consent, is valid 5 years, and must be complete before work starts. | Fictional government office or data centre site |
| **Työturvallisuuskortti** | Not statutory. It is set by the client's own site rules: if a warehouse, plant or construction site requires it from everyone working there, the cleaner needs it too (for example, Kuusakoski requires it on all its sites, and YIT, Skanska and Hartela on their worksites). Validity is now checked from the open Työturvallisuuskorttirekisteri. | Construction site and a logistics warehouse whose rules require it |
| **Rokotussuoja (Tartuntatautilaki 48 §)** | Statutory in social and health care units. Applies to people who work mainly or repeatedly in patient and client areas where at-risk patients are treated (wards, outpatient and reception areas): measles (MPR), varicella and influenza. The hospital guidelines (HUS, Pirha) apply it by task, so a cleaner in those areas falls under it. Cleaners in office areas of the same building do not. | Care home and hospital ward sites; the qualification is stored only as "rokotussuoja 48 § kunnossa" |

Vaccination status is health data (a GDPR special category). The demo therefore stores only a yes/no qualification, never which vaccines a cleaner has, and KUVAUS explains why. KUVAUS also says these are illustrative examples, not legal advice, and lists the sources.

## Changes to the brief (already built into the plan)
1. **Urgency is computed at read time** as `min(original start, requested new start) - now`, so a request filed 30 h ahead becomes short-notice as time passes. The value at creation is stored only as `urgency_at_creation`, for history.
2. **Eligible time** means inside weekly availability or inside a reserve slot, and not inside an absence.
3. **Travel buffer** is checked on both sides of the new range, and only when the neighbouring shift is in a different area. It is one constant (30 min). A real travel-time matrix is listed as an extension.
4. **Tasks map to required skills** through a TS constant in `features/matching/tasks.ts`, for example `ikkunanpesu` needs `ikkunat`.
5. **The `assign_shift` RPC** runs in one transaction. It cancels the original shift, inserts the new one (the same cleaner is allowed), updates the request and writes the audit log. It catches `23P01` (exclusion violation) and returns a typed error, so the UI can show "Siivooja ehdittiin varata, ehdokkaat päivitetty".
6. **In the MVP, customers cannot request a change** on a booking that has already started (the in-progress tier is a stretch goal), is cancelled or done, or already has an open request. The UI tells them why.
7. **The role lives in `app_metadata.role`.** Users cannot edit it, and the proxy (`src/proxy.ts`, formerly middleware) reads it from the JWT without a DB query. RLS uses the SQL helpers `is_supervisor()` and `my_customer_id()`.
8. **The app always queries as the logged-in user,** so RLS really applies. No service-role key is used at runtime. `reset_demo()` is a `security definer` RPC that refuses anyone who is not a supervisor.
9. **Customers never see cleaner data** (privacy), with one exception decided in plan 013: a household sees its own regular cleaner's first name (through `my_regular_cleaners()` and `my_slot_offers()`, never the workers table). They see "Siivooja vahvistettu" and the time. Site experience already gets a soft-score bonus ("kohde tuttu"). Two items go on the extensions list in KUVAUS: graded experience (the bonus grows with the number of completed shifts at the site) and a customer's preferred cleaner as an extra soft bonus.
10. **The seed is a SQL function, `seed_demo(now)`.** It builds every row from offsets relative to `now()` in Europe/Helsinki, so the short-notice scenarios are really under 24 h away. Both `supabase/seed.sql` and `reset_demo()` call it. Demo auth users are created once: through seed.sql locally, and with `scripts/create-demo-users.ts` for the hosted project. Reset also restores the demo passwords, so one evaluator cannot lock the others out.
11. **Alternative slots** come from a pure function. It searches a 30 min grid between 07:00 and 21:00 Helsinki time, within 3 days either side of the requested start, never earlier than now + 2 h, and keeps the same duration. It keeps the slots where at least one cleaner passes every hard constraint and returns the 3 nearest distinct start times.
12. **Queue order:** in progress first, then short notice, then advance; within each tier, the earliest affected start first.
13. **Time handling** uses `date-fns` and `@date-fns/tz`. Weeks run Monday to Sunday in Helsinki time. The tests include a DST-change week.
14. **Free Supabase projects pause after about a week of inactivity.** Plan 007 adds a weekly GitHub Actions keep-alive ping, and the README gets a pre-submission check.
15. **Node:** pin `engines` to Node 22 LTS for Vercel. Your local Node is v26.
16. **Branches:** when a plan's review is Approved, I ask before merging `feature/NNN-*` into `main` locally. Nothing is pushed unless you ask.

## Plans and estimates
Each estimate covers the implement session only. The test and review sessions add about 1 to 2 h per plan.

| # | Plan | Contents | Est. |
|---|---|---|---|
| 0 | (no plan, docs and config only) | Update CLAUDE.md with the stack, decisions, writing style and commands; add the checkpoint step to `implement.md` | 0.5 h |
| 001 | Scaffold | Next.js App Router with TS and Tailwind, ESLint, Vitest, Supabase CLI as an npm dev dependency (`supabase`, run with `npx supabase`) and `npx supabase init`, `@supabase/ssr` clients, `.env.example`; fill in the lint, typecheck and test commands in `.claude/workflow.config.json` and in the CLAUDE.md table | 2 to 3 h |
| 002 | DB, RLS and seed | Migrations (tables, `btree_gist` exclusion constraint, RLS policies, helpers), `assign_shift`, `reset_demo`, `seed_demo`; pgTAP tests for overlap and RLS via `npx supabase test db`; qualification research write-up | 6 to 8 h |
| 003 | Matching logic | `features/matching/`: urgency, hard constraints, the hours model above, per-tier scoring weights, Finnish explanations, near-matches with violation text, alternative slots. Pure functions only | 5 to 6 h |
| 004 | Auth and customer view | Login page with demo-fill buttons, role routing in `src/proxy.ts`, `/asiakas`: sites, bookings, request form (zod), statuses, slot picking | 5 to 6 h |
| 005 | Supervisor view | `/tyonjohto`: urgency queue, day timeline per cleaner, request detail with ranked candidates, assignment through the RPC with conflict handling, reset button | 7 to 9 h |
| 006 | Exception handling | Near-match list, propose 3 slots (status `awaiting_customer`), override with a reason, reject with a reason (shown to the customer), audit entries | 4 to 6 h |
| 007 | Delivery | README (fi), KUVAUS (fi), manual test checklist, optional Playwright happy path, deploy to Vercel and hosted Supabase, keep-alive workflow | 3 to 5 h |
| 008+ | Stretch | In-progress split with a continuation shift; auto-approval setting | later |

The hour figures above are what a human developer would need. They are not Claude Code time. Realistic wall-clock per plan with Claude Code: implement 15 to 45 min, tests 15 to 30 min, review 10 to 20 min. The real bottlenecks are your hands-on checkpoint, starting the new sessions, and the account and deploy setup in 007. Realistic calendar time for the MVP: about 1 to 3 working days, depending mostly on how long the checkpoints take.

## Folder structure (by business domain)
Code is grouped by business domain (feature folders), not by technical layer. This is the usual recommendation for Next.js App Router projects of this size. Everything about one domain lives in one folder, so the domain is easy to find, explain and test. `app/` holds thin routes only: they read params, call the domain and render its components.

```
src/
  app/                          routes only (Finnish URLs)
    kirjaudu/page.tsx
    asiakas/page.tsx, asiakas/pyynnot/uusi/page.tsx
    tyonjohto/page.tsx, tyonjohto/pyynnot/[id]/page.tsx
    layout.tsx
  features/
    auth/            login form, demo-fill buttons, role helpers, actions.ts
    bookings/        sites, shifts, day timeline: queries.ts, components/
    change-requests/ request form, queue, statuses, slot picking: schemas.ts (zod), actions.ts, queries.ts, components/
    matching/        pure domain logic, no DB: urgency.ts, constraints.ts, hours.ts, qualifications.ts, scoring.ts, explain.ts, alternatives.ts, types.ts, index.ts
    assignment/      assign, override, reject, propose slots (calls the RPCs), audit display: actions.ts, components/
    demo/            reset button and action
  shared/
    supabase/        server.ts, client.ts, session.ts (proxy session refresh), health.ts
    time/            Helsinki helpers, ISO weeks
    ui/              generic components (Button, Badge, Card)
  proxy.ts         (Next 16 name for middleware)
supabase/ config.toml, migrations/*.sql, seed.sql, tests/*.sql (pgTAP)
scripts/create-demo-users.ts
tests/e2e/ (Playwright, optional)
.github/workflows/keepalive.yml
README.md, KUVAUS.md, CHANGELOG.md, docs/
```
Rules:
- A feature imports from `shared/` and from another feature's `index.ts` only, never from its internals.
- `matching/` imports nothing from Supabase or React.
- Domain constants live in their feature, for example the task-to-skill map in `matching/`.
- The test sessions write unit tests next to the code they cover (`*.test.ts`).

## Prerequisites for the user
- Supabase CLI comes from npm as a project dev dependency (`npx supabase ...`), so no Homebrew install is needed (Homebrew failed on outdated Command Line Tools). Only Docker is required, and it is installed.
- Before plan 007: create a free Supabase project and a Vercel account linked to the GitHub repo. You do this yourself.

## Verification
- **Every plan:** lint, typecheck and `npm test` (the Stop hook runs these), plus `npm run build`. From plan 002 on, also `npx supabase test db`. The hands-on checkpoint runs in the browser against the local Supabase stack.
- **After 006,** an end-to-end manual run on a fresh `supabase db reset`:
  - customer 1 cannot see customer 2's data;
  - all four seeded scenarios behave as the brief describes;
  - a reserve volunteer above contract hours ranks without penalty;
  - a concurrent assignment shows a friendly conflict message;
  - reset restores the seed.
- **After deploy:** the same checklist against the Vercel URL with the demo credentials.

## First steps after approval
1. Update CLAUDE.md (including the no-emoji, no-dash rule) and `implement.md`. These are docs and config only, committed as `chore:` on `chore/project-decisions`.
2. You then run `/plan scaffold` (plan 001).
