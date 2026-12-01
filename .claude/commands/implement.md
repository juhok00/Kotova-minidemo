---
description: "Phase 2: implement an approved plan"
argument-hint: <plan number, e.g. 003>
---
You are in **Phase 2: Implement** for plan $ARGUMENTS.

1. Run `node .claude/hooks/phase.mjs set implement $ARGUMENTS`. Read the plan file.
   **IMPORTANT: Its status must be `Approved` by the user. If it is not, stop and ask.**
2. Implement exactly what the plan describes. If you must deviate, write the reason under
   "Deviations" and tell the user.
3. **IMPORTANT: Do not write new tests. A separate session writes them.** Change an existing
   test only when the approved plan deliberately changes the behaviour it covers, and list each
   such change in the handoff.
4. Run lint, typecheck, the existing tests and the build. Open the running app and check the
   feature by hand when it has a UI.
5. Add an entry to `CHANGELOG.md` under `## [Unreleased]` with the plan number.
6. Add any unrelated bug you noticed to `docs/BUGS.md`. Do not fix it here.
7. Fill in "Handoff to test session" in the plan: the public interface only (routes, components,
   exported functions, how to run the app), not your internal reasoning.
8. Commit: `feat($ARGUMENTS): <summary>`.
9. Tell the user: "Implementation done. **Start a new session** and run `/write-tests $ARGUMENTS`."
