---
description: "Phase 1: write a plan for a new change (no code)"
argument-hint: <what to build or change>
---
You are in **Phase 1: Plan** for: $ARGUMENTS

**IMPORTANT: Do not write or change application code in this phase. The hook blocks it anyway.**

1. Get the next plan number: `node .claude/hooks/phase.mjs next`.
2. Copy `docs/plans/TEMPLATE.md` to `docs/plans/NNN-short-slug.md` and run
   `node .claude/hooks/phase.mjs set plan NNN`.
3. Create the branch `feature/NNN-short-slug` (if this is a git repo).
4. Read the code the change touches. Then fill in every section of the plan down to
   "Risks & open questions":
   - Acceptance criteria are numbered (AC1, AC2, …), concrete, observable and testable.
     They drive the tests and the review, so be precise.
   - The test plan says how each criterion is tested and lists the edge cases.
   - "Out of scope" is explicit.
5. If anything is ambiguous, ask the user instead of guessing.
6. Show the user a short summary (goal, acceptance criteria, risks) and **ask them to approve the plan.**
7. **Only after the user explicitly approves in chat:** set `**Status:** Approved` in the plan
   file, run `node .claude/hooks/phase.mjs set implement NNN`, then follow
   `.claude/commands/implement.md`. If they ask for changes, update the plan and ask again.
