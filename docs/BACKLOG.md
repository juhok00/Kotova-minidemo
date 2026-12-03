# Backlog

Ideas and requests that are outside the plan they came up in. Each becomes its own plan
(`/plan`) when picked up. Add new entries at the top.

MY ADDITIONS:
- check out the different "Tehtävät" so that they make sense, do research.
- in the client view when making a change the "Peruuta" button to appear on the top left and change it to "Takaisin", if there are changes made then ask to confirm (they will lose their modifications).
- also there needs to be an information button that has explanations of the features and how it works

## FIRST: "Takaisin" goes back to where the user came from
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
- **Raised:** 2026-12-02, at the #005 checkpoint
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
