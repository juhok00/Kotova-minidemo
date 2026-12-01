# CLAUDE.md

## Project

Minidemo web app. <!-- TODO: one paragraph: what it does, who it is for. -->

**Stack:** TODO <!-- e.g. React + Vite + TypeScript, Vitest, Playwright -->

**Commands** (the hooks run lint/typecheck/test from `.claude/workflow.config.json`; keep both in sync):

| Task       | Command |
|------------|---------|
| Install    | `TODO`  |
| Dev server | `TODO`  |
| Lint       | `TODO`  |
| Typecheck  | `TODO`  |
| Tests      | `TODO`  |
| Build      | `TODO`  |

<!-- TODO: add a short "Layout" section (main folders and what lives where) once the app exists. -->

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
| 2. Implement | `/implement NNN` | A | code, changelog entry, commit |
| 3. Tests | `/write-tests NNN` | **new session B** | tests, mutation checks, commit |
| 4. Review | `/review NNN` | **new session C** | `## Review` with a verdict |
| Fix (if needed) | `/fix NNN` | any session except C | fixes, then `/review NNN` again in a **new** session |

- The plan file is the single source of truth and the only handoff between sessions.
  Do not rely on chat history from other sessions.
- Each command file in `.claude/commands/` has the detailed steps. **Follow it exactly.**
- At the end of each phase, tell the user exactly which command to run next and whether it
  needs a new session.
- A change is **done** only when the review verdict is **Approved**.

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
