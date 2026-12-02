# Backlog

Ideas and requests that are outside the plan they came up in. Each becomes its own plan
(`/plan`) when picked up. Add new entries at the top.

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
