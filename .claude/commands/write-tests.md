---
description: "Phase 3: write tests for an implemented plan (must be a new session)"
argument-hint: <plan number, e.g. 003>
---
You are in **Phase 3: Tests** for plan $ARGUMENTS.

**IMPORTANT: This must be a different session from the one that implemented the plan.** The hook
blocks edits otherwise; if it does, tell the user to start a new session.

1. Run `node .claude/hooks/phase.mjs set tests $ARGUMENTS`. This records the implementation commit
   as the baseline, and fails if application code has uncommitted changes.
2. Read `docs/testing.md`, then the plan's acceptance criteria, test plan and handoff.
3. **Before reading the implementation**, write the list of test cases under "Test cases" in the
   plan. Derive them from the acceptance criteria and edge cases, not from the code.
4. Read only what you need to call the code: the public interface in the handoff.
5. Write the tests. Each one maps to an AC or an edge case, and the "Do NOT test" list applies.
6. Run the mutation check from `docs/testing.md` for every key test, at least one per AC.
   **After each one, confirm `git diff --exit-code -- <file>` is clean before you continue.**
   Fill in the "Mutation checks" table.
7. If a test exposes a real bug, follow "When a test finds a real bug" in `docs/testing.md`.
   Do not fix application code.
8. Run the full test suite. Then confirm that application code is identical to the baseline:
   `git diff --exit-code <baseline> -- . ':!**/*.test.*' ':!**/*.spec.*' ':!tests' ':!docs'`
   (get the baseline from `node .claude/hooks/phase.mjs status`).
9. Commit: `test($ARGUMENTS): <summary>`.
10. Tell the user: "Tests done. **Start a new session** and run `/review $ARGUMENTS`."
