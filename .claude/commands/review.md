---
description: "Phase 4: independent review of a plan's implementation and tests (must be a new session)"
argument-hint: <plan number, e.g. 003>
---
You are in **Phase 4: Independent review** of plan $ARGUMENTS.

**IMPORTANT: You must not have written any code or tests for this plan (the hook enforces this).
You do not fix anything: you only report.** You may write only to the plan file and `docs/BUGS.md`.

1. Run `node .claude/hooks/phase.mjs set review $ARGUMENTS`, then `node .claude/hooks/phase.mjs status`
   to get the plan's starting commit.
2. Read `CLAUDE.md`, `docs/testing.md` and the plan file. Read the **full** diff with
   `git diff <plan start commit>..HEAD`. Verify everything against the code, not the handoff.
3. Run lint, typecheck, the full test suite and the build yourself.
4. Check:
   - **Plan conformance:** every AC is implemented; nothing out of scope was added; deviations are justified.
   - **Correctness:** bugs, unhandled edge cases, error handling, race conditions.
   - **Security:** input validation, injection/XSS, secrets, auth checks.
   - **Tests:** every AC is covered; the mutation checks are recorded and believable (re-run one or
     two yourself, and **restore and verify with `git diff --exit-code`** afterwards); there are no
     irrelevant tests (see the "Do NOT test" list); edge cases are not missing; there are no skipped tests without a BUGS entry.
   - **Docs:** the changelog entry is accurate; noticed bugs are logged in `docs/BUGS.md`.
   - **Code quality:** readability, duplication, naming, consistency with the codebase.
5. Write the findings under `## Review` in the plan, one per line:
   `[blocker|should-fix|nit] file:line: problem → concrete suggestion`.
   End with **Verdict: Approved** or **Verdict: Changes requested**.
6. If approved: set `**Status:** Done`, run `node .claude/hooks/phase.mjs set idle`, and tell the user.
   If changes are requested, tell the user to run `/fix $ARGUMENTS` in another session (not this one),
   then `/review $ARGUMENTS` again in a **new** session.
