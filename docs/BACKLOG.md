# Backlog

Ideas and requests that are outside the plan they came up in. Each becomes its own plan
(`/plan`) when picked up. Add new entries at the top. Entries are removed once delivered; the
plan files and `CHANGELOG.md` keep the history.

MY ADDITIONS:
- (done in #014) "Takaisin" at the top left of the customer change view, with a confirm on unsaved changes.
- the information button is now the "Project introduction" priority below.

## Priorities (set by the user on 2026-12-03)

Status 2026-12-03: 1 done except Lisäsiivous (#013, #014; Lisäsiivous dropped for the demo),
2 done (BUG-001, BUG-004 small changes; BUG-003 in #014), 3 and 4 done in #014.

Pick up in this order:

1. **Regular cleaner, remaining parts** (the "Regular cleaner per site" entry below, points 3 to
   5, skipping single dates and its open questions).
2. **Open bugs** in `docs/BUGS.md`: BUG-001, BUG-003, BUG-004.
3. **Project introduction popup** (entry below).
4. **Guided demo** (entry below).

## Project introduction popup
- **Priority:** 3. **Raised:** 2026-12-03, by the user.
- **What:** a popup with the author's text on the thought process behind the project opens when
  a visitor first opens the demo. The user has a draft; it needs to be rewritten cleanly (the
  user supplies the draft when the plan starts). The text says it can be reopened from the
  sidebar, and a sidebar item reopens it.
- **Open questions for the plan:** "first time" per browser (cookie or localStorage) or every
  visit; where it shows for customers, who have no sidebar today (login page, customer header);
  Finnish only or also English; keyboard and screen reader use (a proper dialog with focus trap
  and Escape).

## Guided demo
- **Priority:** 4. **Raised:** 2026-12-03, by the user.
- **What:** a step-by-step click-through tour of the main points. Each step highlights a
  specific button or area with an explanation, and the visitor presses the highlighted button to
  move on. The visitor can skip the tour at any step and restart it from the sidebar.
- **Open questions for the plan:** which steps (for example: customer makes a request, the
  supervisor sees it in the queue, the ranked cleaners and their points, the regular cleaner
  first, an exception with an override or rejection, Kalenteri); whether it switches between the
  customer and supervisor logins; whether it starts from fresh demo data ("Palauta demodata");
  a small own implementation or a tour library (a new dependency needs a reason in the plan);
  how it is offered after the introduction popup.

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

## Regular cleaner per site (vakiosiivooja) and recurring bookings
- **Priority:** 1.
- **Status (2026-12-03):** partly done. #011 delivered the recurring visits (table
  `regular_visits`, the generator, household visits in the seed, the "vakiokäynti" labels; every
  4 weeks instead of monthly; no skip table). #012 delivered point 2 (regular cleaner first) and
  showing the regular cleaner to the supervisor. #013 delivered point 3 (propose times, with the
  regular cleaner's free times first), skipping a single visit (customer request, supervisor
  approves), the customer seeing the regular cleaner's first name, and changing a regular
  cleaner from a date. #014 delivered point 5 (same-area times first when proposing). Point 4
  (Lisäsiivous) was dropped for the demo by the user and is still open.
- **Raised:** 2026-12-02, at the #006 checkpoint. The user rates this **very important**: the
  regular cleaner must always come first in the suggestions.
- **Why:** customers, especially households, want the same cleaner every time: they know the
  place, where things are kept and how the customer wants it done. It also saves travel when the
  cleaner is in the area every week anyway.
- **Today:** "Kohde tuttu" gives a bonus for past visits at the site (30 points booked ahead, 20
  at short notice). That only partly covers it: a regular cleaner can still lose to someone with
  a higher fairness or reserve score.

### Proposed design (not decided yet)
1. **Data.** A recurring agreement per site: `regular_visits(site_id, worker_id, recurrence
   'weekly' | 'biweekly' | 'monthly', weekday, start_local, duration_minutes, starts_on,
   ends_on)`, plus `regular_visit_skips(regular_visit_id, date)` for left-out occurrences. The
   site's regular cleaner is the worker of its active agreement. Bookings for the coming weeks
   are generated from the agreements (a SQL function, also called by `seed_demo`), skipping the
   skipped dates.
2. **Ranking: regular cleaner always first.** Not just a bigger weight: when the regular cleaner
   passes every hard constraint, they are placed first in the eligible list with the line
   "Vakiosiivooja", whatever the others score. The rest are ranked by score as today. This rule
   is easy to explain and matches what the customer expects. If the regular cleaner does not
   fit, they are shown first among the near-matches with the reason (for example "Päällekkäinen
   vuoro klo 13.00"), so the supervisor sees why someone else is suggested.
3. **When the regular cleaner is busy: offer their free times.** Reuse `findAlternativeSlots`
   for that one cleaner: "Vakiosiivooja vapaana: ti 9.00, ti 14.00, ke 9.00". The supervisor can
   propose those times to the customer (this needs the "propose 3 times" flow that was left out
   of #006), or assign someone else at the requested time.
4. **Extra one-off cleaning (for example a party cleanup).** Today customers can only change an
   existing booking. Add a request kind "Lisäsiivous": the customer picks the site, time,
   duration and tasks. Matching treats it like any request, so the regular cleaner comes first.
   If they are busy at that time, the customer is told right away and offered the regular
   cleaner's free times nearby ("Vakiosiivoojasi on vapaana näinä aikoina"), or can keep their
   time with another cleaner.
5. **Travel-aware suggestions.** When a customer asks for a new time, suggest slots next to a
   regular cleaner's existing visit in the same area (same day, before or after), so the cleaner
   does not travel twice.

### Open questions (decided with the user on 2026-12-03, plan 013)
Decided: customers see their own regular cleaner's first name only; one regular cleaner per
site; when a cleaner leaves, the supervisor changes the regular cleaner from a date and the
future visits the new cleaner can take move to them.

- **Privacy:** the project rule today is that customers never see cleaner data. Telling a
  household "your regular cleaner Aino" is normal in home cleaning, but it changes that rule
  (RLS and the customer view). Option: show only the first name of the customer's own regular
  cleaner, or only "vakiosiivoojasi" with no name.
- One regular cleaner per site, or per customer (a household with one home is the same thing)?
- What happens to future regular visits when a cleaner leaves or is on long leave (reassign the
  agreement, or one by one)?

- **Likely touches:** migrations (two tables, a generator function, RLS), seed, `matching`
  (`MatchRequest.regularWorkerId`, sort rule in `rankCandidates`, explanation line), the request
  page, the customer request form (new kind), `findAlternativeSlots` per worker, the propose-times
  flow, matching tests and seed scenario expectations.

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
