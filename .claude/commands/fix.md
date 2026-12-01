---
description: Address review findings for a plan (not in the reviewing session)
argument-hint: <plan number, e.g. 003>
---
You are fixing review findings for plan $ARGUMENTS.

1. Run `node .claude/hooks/phase.mjs set fix $ARGUMENTS`. (The session that reviewed this plan is blocked.)
2. Read the plan's `## Review`. Address every **blocker** and **should-fix**. Nits are optional;
   say which ones you skip and why.
3. **IMPORTANT: If a finding is about tests and you implemented this plan's code, do not change the
   tests yourself.** Note it in the fix log and tell the user to run `/write-tests $ARGUMENTS` in a
   new session after your commit.
4. Update `CHANGELOG.md` if the fix changes user-visible behaviour. Log any newly noticed bugs in `docs/BUGS.md`.
5. Record each finding and how you resolved it under "Fix log".
6. Lint, typecheck and tests must pass. Commit: `fix($ARGUMENTS): address review`.
7. Tell the user the next step: `/write-tests $ARGUMENTS` in a new session if tests need changes,
   then `/review $ARGUMENTS` in a **new** session.
