# Backlog

Ideas and requests that are outside the plan they came up in. Each becomes its own plan
(`/plan`) when picked up. Add new entries at the top.

MY ADDITIONS:
- check out the different "Tehtävät" so that they make sense, do research. (Researched and
  decided 2026-12-03: see "Home cleaning: service types, tasks and customers" below.)
- in the client view when making a change the "Peruuta" button to appear on the top left and change it to "Takaisin", if there are changes made then ask to confirm (they will lose their modifications).
- also there needs to be an information button that has explanations of the features and how it works

## Customers can request a cancellation
- **Status:** open. Related: skipping single dates of a regular visit (regular cleaner entry).
- **Raised:** 2026-12-03, by the user at the plan 011 checkpoint: "The home client should be
  able to request a cancellation for an appointment."
- **Why:** customers can only move a cleaning or change its scope today; skipping one visit (for
  example a holiday) is a normal home-cleaning need.
- **Open questions for the plan:** a new request kind `cancel` handled by the supervisor
  (approve cancels the booking and its shift, reject with a reason), or cancelled directly when
  far enough ahead; the notice period (for example 24 h, like the short-notice tier); whether
  business customers get it too; how a cancelled regular-visit date shows to the customer and in
  Kalenteri; the audit log entry.

## Home cleaning: service types, tasks and customers (done in #011)
- **Raised:** 2026-12-03, from "MY ADDITIONS" (research on "Tehtävät"). Decided with the user.
  Delivered by plan 011.
- **Why:** the company does mostly home cleaning, but the task list today is business-oriented
  (`lattianhoito`, `tehodesinfiointi`) and mixes "what kind of service" with "what is done".
  Finnish providers separate the two: a service type in the contract, plus a list of what the
  visit includes (contract templates list the rooms and tasks, for example cabinet interiors,
  oven and fridge, windows).
- **Service type (palvelu), one per booking:**
  - Kotisiivous (vakiokäynti): weekly, every other week or every 4 weeks ("kuukausittain" is every
    4 weeks so the visit stays on the same weekday).
  - Kertasiivous: one-off.
  - Muuttosiivous: one-off.
  - Ikkunanpesu: seasonal.
  - Toimitilasiivous: business, kept for the existing sites.
- **Tasks for homes, each linked to a skill the cleaner needs:**
  - Perussiivous: vacuuming, dusting, floors, bathroom and toilet, kitchen surfaces.
  - Kylpyhuone ja sauna.
  - Uuni ja jääkaappi.
  - Ikkunanpesu.
  - Kaappien sisäpinnat.
  - The business tasks stay for business sites.
- **Demo data:** mostly households (about 8 homes on regular visits, each with a regular
  cleaner) plus 2 or 3 business sites, so the exception scenarios still work.
- **Likely touches:** `TASKS`, `TASK_SKILLS`, `SKILLS` and the matching DB lists
  (`allowed_tasks()`, `allowed_skills()`) together, a service type column on bookings, seed,
  the customer form and labels, matching tests and seed scenario expectations.
- **Split:** one plan for service types, tasks and home customers, then the regular visits plan
  (draft `docs/plans/011-regular-visits.md`, to be renumbered) on top of it.

## FIRST: "Takaisin" goes back to where the user came from
- **Status:** done in #010.
- **Raised:** 2026-12-02, at the #009 checkpoint. Do first when work continues.
- **Problem:** opening a booking or request from Kalenteri or Testikalenteri and pressing
  "Takaisin jonoon" goes to Jono, not back to the calendar (and week or month) the user came
  from.
- **Proposed fix:** calendar links carry where they came from, for example
  `/tyonjohto/varaukset/<id>?paluu=<encoded path with query>`; the booking and request pages
  validate it (only paths under `/tyonjohto/`, so it cannot become an open redirect) and show
  "Takaisin kalenteriin" (or "Takaisin jonoon" when it is missing). Rejected: `history.back()`
  (breaks when the page was opened directly or in a new tab, and needs client JavaScript).

## FIRST: Testikalenteri fits the screen without page scrolling
- **Status:** done in #010 (Testikalenteri is now the only calendar, "Kalenteri").
- **Raised:** 2026-12-02, at the #009 checkpoint. Do right after the entry above.
- **Problem:** opening a week makes the whole page tall and scrollable; the user wants the month
  to stay on one screen.
- **Proposed fix:** the page is a full-height column (`h-screen`, flex); the closed weeks shrink
  to compact rows, and the open week takes the remaining height, with the hour grid scrolling
  inside it (07:00 to 22:00 in the space left, or scrolled to the first shift). Check on a
  laptop-size window and on a phone width.

## Profile pages for sites, customers and cleaners, with messaging
- **Raised:** 2026-12-02, while choosing layout D
- **What:** every site, customer and cleaner has its own information page (contact details,
  skills and qualifications, regular cleaner, history of visits and requests), reachable by
  clicking their name anywhere in the supervisor view. Later, messaging from the profile (for
  example asking a cleaner to take an extra shift, or telling a customer about a change).
- **Likely touches:** new routes under `/tyonjohto`, queries, a messages table with RLS, possibly
  a cleaner role and view (shares ground with the invites entry below).

## Regular cleaner per site (vakiosiivooja) and recurring bookings
- **Status (2026-12-03):** partly done. #011 delivered the recurring visits (table
  `regular_visits`, the generator, household visits in the seed, the "vakiokäynti" labels; every
  4 weeks instead of monthly; no skip table). Point 2 below (regular cleaner first) and showing
  the regular cleaner to the supervisor are plan 012. Points 3 to 5, skipping single dates and
  the open questions are still open.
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

### Open questions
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

## Same-area bonus in scoring
- **Raised:** 2026-12-02, at the #006 checkpoint
- **What:** a cleaner who already works in the same area that day and is free around the new time
  scores higher (less travel). Today the area is only used for the hard 30 min travel buffer.
- **Likely touches:** `features/matching/scoring.ts` (a fifth part, e.g. "Samalla alueella
  samana päivänä"), `SCORE_WEIGHTS` for every tier (each still sums to 100), explanations, the
  "i" breakdown, matching tests and the seed scenario expectations.

## Home cleaning customers alongside business sites
- **Status:** done in #011 (superseded by "Home cleaning: service types, tasks and customers").
- **Raised:** 2026-12-02, at the #005 checkpoint.
- **What:** the company focuses on ordinary home cleaning (kotisiivous), so the demo should have
  private home customers and home cleaning tasks, while keeping the current business and
  industrial sites as an option.
- **Likely touches:** seed (`seed_demo`), task vocabulary (`allowed_tasks()` and `TASKS` must
  stay identical), maybe a customer type (household or business), customer view wording.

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
