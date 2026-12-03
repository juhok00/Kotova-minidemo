# Backlog

Ideas and requests that are outside the plan they came up in. Each becomes its own plan
(`/plan`) when picked up. Add new entries at the top. Entries are removed once delivered; the
plan files and `CHANGELOG.md` keep the history.

## Customers can request a cancellation
- **Status:** open. Skipping one regular visit was delivered in #013 (request kind `skip`);
  cancelling a one-off booking is still open.
- **Raised:** 2026-12-03, by the user at the plan 011 checkpoint: "The home client should be
  able to request a cancellation for an appointment."
- **Why:** customers can only move a cleaning or change its scope today; skipping one visit (for
  example a holiday) is a normal home-cleaning need.
- **Open questions for the plan:** a new request kind `cancel` handled by the supervisor
  (approve cancels the booking and its shift, reject with a reason), or cancelled directly when
  far enough ahead; the notice period (for example 24 h, like the short-notice tier); whether
  business customers get it too; how a cancelled regular-visit date shows to the customer and in
  Kalenteri; the audit log entry.

## Profile pages for sites, customers and cleaners, with messaging
- **Raised:** 2026-12-02, while choosing layout D
- **What:** every site, customer and cleaner has its own information page (contact details,
  skills and qualifications, regular cleaner, history of visits and requests), reachable by
  clicking their name anywhere in the supervisor view. Later, messaging from the profile (for
  example asking a cleaner to take an extra shift, or telling a customer about a change).
- **Likely touches:** new routes under `/tyonjohto`, queries, a messages table with RLS, possibly
  a cleaner role and view (shares ground with the invites entry below).

## Extra one-off cleaning (Lisäsiivous)
- **Raised:** 2026-12-02 as point 4 of the regular cleaner entry (points 1 to 3 and 5 were
  delivered in #011 to #014). Planned in #014 and dropped by the user on approval as not needed
  for the demo.
- **What:** customers can only change an existing booking today. Add a request kind "Lisäsiivous"
  (for example a party cleanup): the customer picks the site, time, duration and tasks. Matching
  treats it like any request, so the regular cleaner comes first; if they are busy, the
  supervisor proposes their free times with the #013 flow.
- **Design sketch (from #014):** a customer RPC creates a `kertasiivous` booking with no shift
  and a change request of kind `extra` with the same start, duration and tasks; the customer sees
  "Odottaa vahvistusta" until assigned; `assign_shift` and `choose_slot` work unchanged;
  `reject_request` also cancels the booking for `extra`.

## Assign a single booking without a request
- **Raised:** 2026-12-03, during plan 013 (risk noted in the plan).
- **What:** after "Vaihda vakiosiivooja", visits the new cleaner could not take stay with the old
  cleaner and are listed as "Ennallaan". The supervisor has no way to give one booking to
  another cleaner unless a change request exists. Add "Vaihda siivooja" on the booking page,
  using the same ranking and the `assign_shift` RPC.
- **Likely touches:** booking page, an assign action without a request, audit log action,
  `assign_shift` (request id optional).

## Same-area bonus in scoring
- **Raised:** 2026-12-02, at the #006 checkpoint
- **What:** a cleaner who already works in the same area that day and is free around the new time
  scores higher (less travel). Today the area is only used for the hard 30 min travel buffer.
- **Likely touches:** `features/matching/scoring.ts` (a fifth part, e.g. "Samalla alueella
  samana päivänä"), `SCORE_WEIGHTS` for every tier (each still sums to 100), explanations, the
  "i" breakdown, matching tests and the seed scenario expectations.

## Invite cleaners to a gig instead of assigning directly
- **Raised:** 2026-12-02, at the #005 checkpoint
- **What:** from the ranked list the supervisor sends invites to one or more cleaners; a cleaner
  who accepts gets the shift. The current reserve slots (cleaners who agreed in advance to take
  extra work in a time window, and can be assigned without asking) stay, and could rank above
  invited cleaners.
- **Likely touches:** new tables (invites), a cleaner role and view, assign flow, audit log,
  scoring weights.

## Shift details from the day timeline
- **Raised:** 2026-12-02, at the #005 checkpoint
- **What:** hovering or clicking a block in "Päivän vuorot" shows its details: exact start and end
  time, site and address, tasks, and a link to the booking's request if it has one. Today a block
  only has a native browser tooltip with site, start and duration.
- **Likely touches:** `features/bookings/components/DayTimeline.tsx` and its query (needs tasks
  and address), keyboard-accessible popover.
