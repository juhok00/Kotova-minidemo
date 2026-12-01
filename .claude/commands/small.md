---
description: Make a small change without the four-phase workflow
argument-hint: <the small change>
---
Small change requested: $ARGUMENTS

1. Check the small-change criteria in `CLAUDE.md`. **If the change does not meet all of them, stop,
   say why, and suggest `/plan` instead.** When in doubt, it is not small.
2. Run `node .claude/hooks/phase.mjs set idle`.
3. Make the change. Lint, typecheck and tests must still pass.
4. Add a line to `CHANGELOG.md` under `## [Unreleased]`. Log any bug you notice in `docs/BUGS.md`.
5. Commit: `chore: <summary>` (or `fix: <summary>` for a tiny bug fix).
