# Bug log

Bugs noticed but not fixed in the current change. Add new entries at the top.
When a bug is fixed, set its status to `Fixed (#NNN)` and keep the entry.

## BUG-001: `npm run format` rewrites files outside the current change
- **Found:** 2026-12-02, during #003 (implement)
- **Where:** `package.json` `format` script; files on `main` not in Prettier style (`.claude/hooks/*.mjs`, `.claude/workflow.config.json`, `src/app/page.tsx`, `src/shared/supabase/client.ts`, `src/shared/supabase/server.ts`)
- **Symptom:** running `npm run format` in any plan changes those unrelated files, including the hook scripts, which no session may edit.
- **Steps to reproduce:** 1. Check out `main`. 2. Run `npm run format`. 3. `git status` shows the files above as modified.
- **Expected:** a clean `main` is already formatted, or `.claude/` is in `.prettierignore`.
- **Severity:** low
- **Status:** Open

<!--
## BUG-001: <short title>
- **Found:** YYYY-MM-DD, during #NNN (<phase>)
- **Where:** path/to/file:line, or the screen/route
- **Symptom:** what goes wrong
- **Steps to reproduce:** 1. … 2. …
- **Expected:** …
- **Severity:** high | medium | low
- **Status:** Open
-->
