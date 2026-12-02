# 006: Exception handling

**Status:** Done <!-- Draft → Approved (only after the user approves in chat) → In review → Done -->
**Branch:** feature/006-exception-handling

## Goal
The supervisor can see how each cleaner's points were given (an "i" button next to the points),
handle the case where nobody fits by overriding a near-match with a reason or rejecting the
request with a reason the customer sees, and follow every decision in a short event list on the
request page. A move request whose new time has passed can no longer be assigned (BUG-002).

## Scope
- **Score breakdown.** `matching` returns the parts of the score as well as the total. On the
  request page an "i" button next to "Pisteet 50/100" (eligible candidates and near-matches)
  opens that cleaner's breakdown and the weights for the request's urgency tier.
- **Override.** A near-match whose violations are all overridable (`canOverride`) gets a form:
  required reason (shown only in the event log, never to the customer) and "Määrää ohituksella".
  It calls `assign_shift(request, worker, reason)`. Near-matches that cannot be overridden show
  why instead of the form.
- **Reject.** Any open request (`new` or `awaiting_customer`, also when the booking has started)
  can be rejected with a required reason that the customer sees. New RPC `reject_request`.
- **Event log ("Tapahtumat").** The request page lists its `audit_log` rows, oldest first, in
  Finnish, with the cleaner's name and the override or reject reason.
- **BUG-002.** `assignBlockReason` and `assign_shift` refuse a request whose requested start is
  not in the future ("Pyydetty aika on jo mennyt").
- **Review nit from 005.** The confirmation compares the previous and new cleaner by id, not name.
- Near-matches now show their points too (needed for the breakdown).

## Out of scope
- Proposing 3 alternative times and the customer's slot pick with auto-assignment (decided with
  the user: too risky before the deadline). `findAlternativeSlots` stays unused in the UI.
- A global audit log page; editing or undoing a decision; notifying anyone.
- Overriding a non-overridable violation (missing skill or qualification, absence, overlap).
- Deploy and README/KUVAUS (007).

## Approach
**Score parts (pure, `features/matching/scoring.ts`).** New `scoreParts(evaluation, urgency):
ScorePart[]`, `ScorePart = { key: 'fairness' | 'familiarity' | 'continuity' | 'reserve'; points:
number; max: number; text: string }`, always four parts in that order. Points are integers:
fairness is `round(weight * share)`, the others are 0 or the full weight. `scoreEvaluation`
becomes the sum of the parts, which equals the current `round(total)` because only fairness can
be fractional, so existing scores do not change. `RankedCandidate` gets `scoreParts`. Texts:
- fairness: "Tasapuolisuus: sopimustunneista vapaana 60 % tällä viikolla", or "Tasapuolisuus: ei
  lasketa reserviläisille" (0 points);
- familiarity: "Kohde tuttu (3 aiempaa käyntiä)" / "Kohde ei tuttu";
- continuity: "Nykyinen siivooja" / "Ei nykyinen siivooja";
- reserve: "Reservissä tähän aikaan" / "Ei reservissä".
`SCORE_PART_LABELS` gives the short names for the weights line ("tasapuolisuus 10, kohde tuttu 20,
nykyinen siivooja 40, reservi 30").

**Info button (`assignment/components/ScoreInfo.tsx`, client).** A `<button>` "i" with
`aria-expanded`, `aria-controls` and the accessible name "Näytä pisteiden peruste: <nimi>". It
toggles a panel under the points line: one row per part ("+30/30 Reservissä tähän aikaan"), then
"Painotus (Lyhyt varoitusaika): ...". Rejected: hover-only tooltip (not keyboard or touch usable).

**Database (new migration `20261202000004_exceptions.sql`, then `npm run db:types`).**
- `create or replace function assign_shift(...)`: same body plus, after computing `v_start`,
  `if v_start <= now() then return {"ok": false, "error": "requested_time_passed"}`. Fixes BUG-002
  at the source; the TS check only hides the buttons.
- `reject_request(p_request_id uuid, p_reason text) returns jsonb`, `security definer`,
  `search_path = ''`: supervisor only (else `42501`); trimmed reason must be 1 to 1000 chars
  (else `reason_required`); locks the request; open statuses only (else `request_not_open`);
  sets `status = 'rejected'`, `decision_reason`, `decided_at = now()`; writes audit `rejected`
  with `{"reason": ...}`. Execute granted to `authenticated` only, like `assign_shift`.
Rejected: a direct `update` grant for supervisors (would need a column-level policy; an RPC keeps
the one-transaction, audit-included pattern from 002).

**Actions (`assignment/actions.ts`).** Both use `useActionState` forms (they have a text field),
submitted with `startTransition` in `onSubmit` like the 004 form, so the typed reason survives an
error. They return `{ error: string | null }` and redirect on success.
- `overrideAssign(requestId, prev, formData)`: `requireRole`; zod: uuids and reason trimmed 1 to
  1000 chars; reload, re-rank; the worker must still be eligible or an overridable near-match
  (`isOverridableWorker`), else `not_overridable`; `rpc('assign_shift', {..., p_override_reason})`.
  Success: `assignedPath(requestId, previousWorkerId, { override: true })` adds `&ohitus=1`.
- `rejectRequest(requestId, prev, formData)`: `requireRole`; zod reason; `rpc('reject_request')`;
  success redirect to the request page with `?hylatty=1`.
New messages in `assignErrorMessage`: `reason_required` "Kirjoita perustelu.", `not_overridable`
"Siivoojaa ei voi enää määrätä ohituksella. Ehdokkaat on päivitetty.", `requested_time_passed`
"Pyydetty aika on jo mennyt.". `assignBlockReason` adds `requestedStart <= now` with
"Pyydetty aika on jo mennyt" (checked after status and booking checks).

**Event log.** `assignment/queries.ts` `getRequestEvents(requestId)`: `audit_log` rows for the
request (supervisor RLS), oldest first. Pure `describeEvent(row, workerNames)` in
`assignment/events.ts` gives one Finnish line:
- `request_created`: "Asiakas lähetti pyynnön"
- `assigned`: "Määrätty: <nimi>"
- `override_assigned`: "Määrätty ohituksella: <nimi>. Perustelu: <syy>"
- `assign_conflict`: "Määräys epäonnistui, <nimi> ehdittiin varata"
- `rejected`: "Hylätty. Perustelu asiakkaalle: <syy>"
- `proposed`, `slot_chosen`: Finnish fallbacks ("Ajat ehdotettu", "Asiakas valitsi ajan").
Unknown worker id: "tuntematon siivooja". Each line shows `formatHelsinkiDateTime(created_at)`.

**Pages.** `/tyonjohto/pyynnot/[id]`:
- candidates: points line + `ScoreInfo`;
- near-matches: points + `ScoreInfo`; if `canOverride` and the request is assignable, the override
  form; otherwise "Ei ohitettavissa: <syy>" (for example a missing qualification);
- "Hylkää pyyntö" section for any open request: reason textarea labelled "Perustelu (näkyy
  asiakkaalle)", button "Hylkää pyyntö";
- `?hylatty=1` and status `rejected`: confirmation "Pyyntö hylätty. Asiakas näkee perustelun." with
  the reason; `RequestDetails` shows "Perustelu" for a rejected request (add `decisionReason` to
  `RequestDetail`);
- `?ohitus=1`: the assignment confirmation adds "Määrätty ohituksella. Perustelu kirjattiin
  tapahtumalokiin.";
- "Tapahtumat" list at the bottom.

## Files to touch
- `supabase/migrations/20261202000004_exceptions.sql` (new), `src/shared/supabase/database.types.ts`
  (regenerated).
- `src/features/matching/`: `scoring.ts` (`scoreParts`, `ScorePart`, `SCORE_PART_LABELS`),
  `rank.ts` (adds `scoreParts`), `types.ts`, `index.ts`.
- `src/features/assignment/`: `actions.ts` (`overrideAssign`, `rejectRequest`), `rules.ts`
  (messages, `assignBlockReason`, `isOverridableWorker`, `parseReason`, `assignedPath` option),
  `events.ts` (new, `describeEvent`), `queries.ts` (`getRequestEvents`), components `ScoreInfo`,
  `OverrideForm`, `RejectForm`, `EventList` (new), `CandidateList`, `NearMatchList`,
  `AssignmentConfirmation`, `index.ts`.
- `src/features/change-requests/`: `types.ts`, `queries.ts` (`decisionReason` in the detail),
  `components/RequestDetails.tsx`.
- `src/app/tyonjohto/pyynnot/[id]/page.tsx`.
- `docs/BUGS.md` (BUG-002 Fixed), `docs/BACKLOG.md` (score breakdown entry, marked done in #006),
  `CHANGELOG.md`.

## Acceptance criteria
1. AC1: `scoreParts` returns four parts in the order fairness, familiarity, continuity, reserve,
   with `max` equal to the tier's weight and integer points; their sum equals the candidate's
   `score` for every tier. A reserve volunteer's fairness part is 0 with "ei lasketa
   reserviläisille"; existing scores are unchanged (existing matching tests still pass untouched).
2. AC2: Every candidate and near-match on the request page shows "Pisteet N/100" and an "i" button
   named "Näytä pisteiden peruste: <nimi>" with `aria-expanded="false"`; activating it (mouse or
   keyboard) shows the four parts and the weights line for the urgency tier and sets
   `aria-expanded="true"`; activating again hides it.
3. AC3: In seed scenario 3, Laura's breakdown reads reserve +30/30, familiarity +20/20, continuity
   0/40, fairness 0/10 "ei lasketa reserviläisille" (total 50).
4. AC4: A near-match with `canOverride` shows the override form when the request is assignable;
   one with a non-overridable violation shows "Ei ohitettavissa" and no form. (Seed scenario 4:
   Pekka has the form, Elina does not.)
5. AC5: Submitting the override form without a reason (or only spaces) shows "Kirjoita perustelu."
   and makes no change. With a reason, Pekka in scenario 4 is assigned: the request is approved,
   the confirmation shows "Määrätty ohituksella. Perustelu kirjattiin tapahtumalokiin.", the audit
   row is `override_assigned` with the reason, and the customer sees "Hyväksytty" but never the
   override reason.
6. AC6: `overrideAssign` refuses (no RPC call) a worker who is neither eligible nor an overridable
   near-match after re-ranking, with "Siivoojaa ei voi enää määrätä ohituksella. Ehdokkaat on
   päivitetty."; the typed reason stays in the field after any error.
7. AC7: `reject_request`: supervisor only (`42501` for a customer); blank or over 1000 char reason
   gives `reason_required`; a closed request gives `request_not_open`; an open request becomes
   `rejected` with the trimmed reason and `decided_at`, plus one `rejected` audit row; shifts and
   the booking are unchanged.
8. AC8: Rejecting from the page with a reason shows "Pyyntö hylätty. Asiakas näkee perustelun."
   and the reason; the request leaves the queue; the customer view shows "Hylätty" and
   "Perustelu: <syy>". Without a reason the form shows "Kirjoita perustelu." and nothing changes.
9. AC9: The reject form is shown for `new` and `awaiting_customer` requests, including when the
   booking has started; not for approved, rejected or cancelled ones.
10. AC10 (BUG-002): `assignBlockReason` returns "Pyydetty aika on jo mennyt" for an open `new`
    request on a future booking whose requested start is at or before now; `assign_shift` returns
    `{"ok": false, "error": "requested_time_passed"}` in that case and changes nothing.
11. AC11: `describeEvent` gives the Finnish line for each audit action listed in Approach,
    including the reason for `override_assigned` and `rejected` and "tuntematon siivooja" for an
    unknown worker id. The request page lists the request's events oldest first with their time.
12. AC12: The assignment confirmation says "Sama siivooja jatkaa..." only when the previous and
    new cleaner ids are equal (not names).
13. AC13: All new text Finnish, no emojis or em/en dashes; forms have labels, buttons are keyboard
    usable, errors are announced (`role="alert"`).

## Test plan
| AC | Test type | Edge cases |
|----|-----------|------------|
| AC1, AC3 | unit (`scoreParts`, `rankCandidates`) | every tier, reserve volunteer, contract 0, fairness share 0.5 rounding, total equals sum |
| AC2, AC4, AC5, AC8, AC9 | manual at the checkpoint on a fresh reset | keyboard toggle, empty reason, started booking |
| AC5, AC7, AC10 (DB) | pgTAP: new `07_reject_request.test.sql`, extend `04_assign_shift.test.sql` | customer calls the RPC, whitespace reason, 1001 chars, closed request, requested start exactly now, override reason in audit |
| AC6, AC10 (TS) | unit (`isOverridableWorker`, `parseReason`, `assignBlockReason`, `assignErrorMessage`) | eligible worker, non-overridable near-match, unknown worker, reason of spaces |
| AC11 | unit (`describeEvent`) | every action, missing reason, unknown worker, unknown action |
| AC12 | unit if extracted as a helper, else manual | same name different id |
| AC13 | review | |

## Risks & open questions
- Replacing `assign_shift` with `create or replace` must keep its grants and signature; the
  existing pgTAP tests for it must still pass (run `npm run db:test`).
- The hosted deploy (007) must apply this migration; noted for 007.
- The demo has 4 scenarios; after an override or reject the data changes, so "Palauta demodata"
  is the way back (already there).
- `useActionState` forms: the React 19 form reset issue from 004 applies; use the same
  `startTransition` pattern.

---
<!-- Sections below are filled in by later phases. -->

## Deviations
<!-- Phase 2: any change from the approved plan, and why. -->
- Both reason forms share one client component, `assignment/components/ReasonForm.tsx`; `OverrideForm` and `RejectForm` are thin wrappers.
- The event list and the confirmation get cleaner names from a new `getWorkerNames()` query (one map for the whole page) instead of `getWorkerName(id)`, which stays exported but is no longer used by the page.
- `assignBlockReason` takes `requestedStart` as an optional field, so callers that only know status and booking still type-check.
- `isSameWorker(previousId, currentId)` was added to `rules.ts` for AC12 (the confirmation now compares ids).
- Two existing test fixtures got the new required fields (`scoreParts: []` in `rules.test.ts`, `decisionReason: null` in `context.test.ts`). Only fixtures changed, no assertions.
- Checkpoint tweak (user): the supervisor role is called "Työvuorosuunnittelija" in the UI (page header, heading and the login demo button). Routes (`/tyonjohto`), code identifiers and the demo account email stay as they are.
- Checkpoint requests outside this plan (same-area bonus in scoring, regular cleaner per site with recurring bookings) are in `docs/BACKLOG.md`.
- The "i" breakdown backlog entry was never written to `docs/BACKLOG.md` (a hook blocked edits during the 005 test phase), so there is no entry to mark done.

## Handoff to test session
<!-- Phase 2: public interface only (routes, components, exported functions, how to run the app).
     No internal reasoning. Also list existing tests that were changed and why. -->
**Lighter process (deadline):** unit tests for the pure functions below, pgTAP for the two RPCs,
mutation checks only for the core logic (`scoreParts`, `isOverridableWorker`, `parseReason`,
`assignBlockReason` requested-time check, `describeEvent`, `reject_request` status/reason checks,
the `requested_time_passed` check in `assign_shift`). Pages and forms were checked by hand at the
checkpoint.

**How to run:** `npm run db:start`, `npm run db:reset`, `npm run dev`, log in with the
"Työvuorosuunnittelija" demo button. DB tests: `npm run db:test`.

**Database (migration `supabase/migrations/20261202000004_exceptions.sql`)**
- `assign_shift(p_request_id, p_worker_id, p_override_reason default null)`: as before, plus
  returns `{"ok": false, "error": "requested_time_passed"}` (no changes made) when the new start
  (requested start, or the booking start) is at or before `now()`.
- `reject_request(p_request_id uuid, p_reason text) returns jsonb`: supervisor only (else SQLSTATE
  `42501`); trimmed reason 1 to 1000 chars else `{"ok": false, "error": "reason_required"}`;
  unknown id `request_not_found`; status not `new`/`awaiting_customer` gives `request_not_open`;
  success `{"ok": true}`: status `rejected`, `decision_reason` = trimmed reason, `decided_at` set,
  one audit row `rejected` with `details.reason`. Execute granted to `authenticated` only.

**Pure functions**
- `@/features/matching`: `scoreParts(evaluation, urgency): ScorePart[]` (internal input; test
  through `rankCandidates`, whose candidates and near-matches now carry `scoreParts`),
  `SCORE_PART_LABELS`, types `ScorePart`, `ScorePartKey`. `score` equals the sum of
  `scoreParts[].points`.
- `@/features/assignment`: `isOverridableWorker(ranking, workerId)`, `parseReason(value)` (trimmed
  string or null; max `REASON_MAX_LENGTH` = 1000), `isSameWorker(previousId, currentId)`,
  `assignBlockReason(detail, now)` (now also "Pyydetty aika on jo mennyt" when `requestedStart <=
  now`, checked after status, cancelled and started), `assignErrorMessage(code)` (new codes
  `reason_required`, `not_overridable`, `requested_time_passed`), `assignedPath(requestId,
  previousWorkerId, { override })` (adds `&ohitus=1`), `rejectedPath(requestId)`,
  `describeEvent(event, workerNames)` with `AuditEvent = { id, createdAt, action, details }`.

**Server code (checked by hand)**
- Actions: `overrideAssign(requestId, prevState, formData)` and `rejectRequest(requestId,
  prevState, formData)` (return `{ error }` or redirect), `assignWorker` unchanged in behaviour.
- Queries: `getRequestEvents(requestId)`, `getWorkerNames()`.
- Components: `ScoreInfo`, `ReasonForm`, `OverrideForm`, `RejectForm`, `EventList`, updated
  `CandidateList`, `NearMatchList`, `AssignmentConfirmation`, `RequestDetails` (rejection reason).
- Route `/tyonjohto/pyynnot/[id]` query params: `maaratty=1&aiempi=<id>&ohitus=1`, `hylatty=1`.

**Existing tests changed:** fixtures only, no assertions: `scoreParts: []` added in
`src/features/assignment/rules.test.ts` and `decisionReason: null` in
`src/features/assignment/context.test.ts` (new required fields on `RankedCandidate` and
`RequestDetail`).

## Test cases
<!-- Phase 3: list written from the acceptance criteria BEFORE reading the implementation. -->
Unit (`src/features/matching/scoring.test.ts` or `rank.test.ts`, through `rankCandidates`):
- AC1: for every urgency tier, each candidate has four parts in order fairness, familiarity,
  continuity, reserve, each `max` equals the tier weight, points are integers in 0..max, sum equals `score`.
- AC1: near-matches also carry parts whose sum equals their score.
- AC1: a reserve volunteer's fairness part is 0 with text "ei lasketa reserviläisille".
- AC1: fairness share 0.5 with an odd weight rounds to an integer and the sum still equals `score`.
- AC1: contract 0 cleaner gets an integer fairness part and sum equals `score`.
- AC3: scenario-3 like case: reserve, familiar, not current, reserve volunteer gives 30/30, 20/20, 0/40, 0/10, total 50.

Unit (`src/features/assignment/rules.test.ts`):
- AC6: `isOverridableWorker` true for an eligible worker, true for a near-match with `canOverride`,
  false for a non-overridable near-match, false for an unknown worker id.
- AC5/AC7: `parseReason` trims; returns null for empty, only spaces, non-string, and over 1000 chars;
  exactly 1000 chars is accepted.
- AC10: `assignBlockReason` returns "Pyydetty aika on jo mennyt" when requested start equals now
  and when it is in the past; null when it is in the future; status and started checks still win.
- AC6/AC10: `assignErrorMessage` maps `reason_required`, `not_overridable`, `requested_time_passed`.
- AC5: `assignedPath` adds `ohitus=1` only with `{ override: true }`.
- AC12: `isSameWorker` compares ids (same id true, different ids false, null previous false).

Unit (`src/features/assignment/events.test.ts`):
- AC11: one test per action (`request_created`, `assigned`, `override_assigned` with reason,
  `assign_conflict`, `rejected` with reason, `proposed`, `slot_chosen`); unknown worker id gives
  "tuntematon siivooja"; missing reason and unknown action do not crash.

pgTAP (`supabase/tests/07_reject_request.test.sql`):
- AC7: customer call raises 42501; blank and whitespace reason and 1001 chars give `reason_required`;
  unknown id `request_not_found`; approved request gives `request_not_open`; open request becomes
  `rejected` with trimmed reason and `decided_at`, one `rejected` audit row with the reason;
  shifts and booking unchanged; works for `awaiting_customer`.

pgTAP (`supabase/tests/04_assign_shift.test.sql`, extended):
- AC10: requested start in the past and exactly now give `requested_time_passed` with no change.
- AC5: override reason ends up in the `override_assigned` audit row.

## Mutation checks
| Test | Mutation made | Failed as expected? | Restored & `git diff` clean? |
|------|---------------|---------------------|------------------------------|
| `scoring.test.ts` AC1 four parts per tier (integer points) | `scoring.ts`: drop `Math.round` on fairness points | Yes, 3 tier cases fail (fractional points) | Yes |
| `scoring.test.ts` AC3 Laura breakdown | `scoring.ts` `fairnessShare`: drop the `inReserve` check | Yes, fairness not 0, total not 50 | Yes |
| `rules.test.ts` AC6 non-overridable near-match | `rules.ts` `isOverridableWorker`: drop `&& match.canOverride` | Yes | Yes |
| `rules.test.ts` parseReason only spaces | `rules.ts` reason schema: drop `.trim()` | Yes | Yes |
| `rules.test.ts` AC10 requested start exactly now | `rules.ts` `assignBlockReason`: `<=` to `<` | Yes | Yes |
| `events.test.ts` AC11 override reason | `events.ts`: read `details.reason` instead of `override_reason` | Yes | Yes |
| `events.test.ts` AC11 unknown worker | `events.ts`: fall back to the raw id instead of "tuntematon siivooja" | Yes | Yes |
| `04_assign_shift` AC10 exactly now | `assign_shift`: `v_start <= now()` to `<` (applied to the local DB function, migration file untouched) | Yes, tests 32 to 34 fail | Yes: DB function definition identical to the saved original, migrations clean |
| `04_assign_shift` AC10 past and now | `assign_shift`: check replaced with `if false` | Yes, 4 tests fail | Yes, same as above |
| `07_reject_request` AC7 approved gives request_not_open | `reject_request`: allow status `approved` | Yes, tests 8 and 9 fail | Yes, same as above |
| `07_reject_request` AC7 spaces only | `reject_request`: drop `btrim` | Yes, test 4 (and the trimmed reason tests) fail | Yes, same as above |
| `07_reject_request` AC7 1001 chars | `reject_request`: limit 1000 to 1001 | Yes, test 6 fails | Yes, same as above |

## Review
<!-- Phase 4: findings as `[blocker|should-fix|nit] file:line: problem → suggestion`, then a verdict. -->
Lighter review agreed with the user (deadline): blockers, real bugs and should-fix items first, few nits.

Checks run by the reviewer on `d075449`: `npm run lint` clean, `npm run typecheck` clean, `npm test`
278 passed (21 files), `npm run build` OK, `npm run db:reset` applies all four migrations and the
seed, `npm run db:test` 338 pgTAP tests pass (7 files). Execute privileges checked in the local DB:
`assign_shift` and `reject_request` are executable by `authenticated` only, not `anon`.
Mutation re-run: `rules.ts` `assignBlockReason` `<=` to `<` made "a requested start exactly now
blocks assignment" fail; restored, `git diff --exit-code` clean.

What was verified against the code:
- `assign_shift` in `20261202000004` is identical to the 003 version except for `create or replace`
  and the `requested_time_passed` check after `v_start` (diffed); signature and grants unchanged.
- `reject_request`: `security definer` with `search_path = ''`, supervisor check first (`42501`),
  trimmed reason 1 to 1000, row lock, open statuses only, audit row in the same transaction.
  Concurrent reject and assign both lock the request row, so they serialize and the second gets
  `request_not_open`.
- Override reason privacy: it is stored only in `audit_log.details.override_reason`;
  `audit_log` is readable by supervisors only (`audit_log_select` policy) and `decision_reason`
  is not set by an override, so the customer never sees it. The reject reason goes to
  `decision_reason`, which the customer list shows ("Perustelu: ...").
- `overrideAssign` re-ranks on fresh data and calls the RPC only for an eligible or overridable
  worker; the RPC still checks status, booking, requested time and double booking.
- Reason forms keep the typed text after an error (controlled textarea + `startTransition`); errors
  use `Banner` with `role="alert"`. `ScoreInfo` is a real button with `aria-expanded`/`aria-controls`.
- All user text is React-escaped (no `dangerouslySetInnerHTML`); no emojis or em/en dashes in the diff.

Findings:
- [nit] src/features/assignment/actions.ts:86: an eligible (not near-match) worker submitted through `overrideAssign` is logged as `override_assigned` although nothing was overridden → acceptable as the plan allows it; the UI only shows the form for near-matches, so leave as is.
- [nit] supabase/migrations/20261202000004_exceptions.sql: the hosted Supabase project must get this migration before the demo (plan risk) → make sure 007's deploy checklist applies `20261202000004` and runs `reset_demo()` afterwards.

No blockers, no should-fix items. Every AC is implemented; AC1, AC3, AC6, AC7, AC10, AC11, AC12
have unit or pgTAP tests, the UI ACs (AC2, AC4, AC5, AC8, AC9, AC13) were checked by hand at the
implementation checkpoint as the plan's test table says. Changelog and BUG-002 status are accurate.

**Verdict: Approved**

## Fix log
<!-- /fix: each finding and how it was resolved. -->
