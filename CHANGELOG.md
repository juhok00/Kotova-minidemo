# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Reference the plan number, e.g. `(#003)`.

## [Unreleased]

### Added
- Project introduction popup ("Tietoa projektista"): opens once per browser session on the login page and can be reopened from the supervisor menu, the customer header and the login page (#014).
- Guided demo ("Opastettu kierros"): a short tour for the supervisor (Palauta demodata, queue, ranking, exceptions, Kalenteri) and for the customer (Kohteet, muutospyyntö), started from the popup or the menu (#014).
- When proposing times, the regular cleaner's times right next to their other visit in the same area that day come first, marked "Samalla alueella" (#014).
- Project scaffold: Next.js 16 app with a Finnish home page that shows whether the database connection works, local Supabase setup with sign-ups disabled, and lint, typecheck, test and format scripts (#001).
- Database for the demo: tables for customers, sites, cleaners, availability, reserve slots, absences, bookings, shifts, change requests and an audit log; row level security so customers see only their own data and never cleaner data; double-booking protection; the `assign_shift` and `reset_demo` database functions; three demo users and seeded demo data with four scenarios built relative to the current time; `npm run db:types` for generated database types; research notes on site qualifications in `docs/qualifications.md` (#002).
- Matching logic for change requests: live urgency (advance, short notice, in progress) and queue order, hard constraints (availability or reserve, absences, overlapping shifts, 30 min travel buffer between areas, skills, site qualifications, contract hours and the 48 h weekly cap), urgency-dependent scoring, Finnish explanations for every cleaner, near-matches with whether a supervisor may override them, and the 3 nearest alternative slots when nobody fits; Helsinki time helpers (#003).
- Login page with one-click demo accounts, role-based routing (customers to `/asiakas`, the supervisor to `/tyonjohto`) and logout; the customer view with sites, upcoming cleanings, change requests and their status; a form to request moving a cleaning or changing its length or tasks, with Finnish validation messages; a placeholder supervisor page (#004).
- Supervisor view: open change requests in urgency order with a live countdown to the start, a day timeline per cleaner (shifts, reserve slots, absences) with day navigation, a request detail page with ranked cleaners and Finnish explanations plus read-only near-matches, one-click assignment with a confirmation view and friendly messages when the cleaner was taken or no longer fits, and a "Palauta demodata" button that restores the demo data after confirmation (#005).
- Exception handling for the supervisor: an "i" button next to each cleaner's points shows how they were given and the weights for the request's urgency; a near-match whose problems may be overridden can be assigned with a reason (recorded in the event log only); any open request can be rejected with a reason the customer sees; the request page lists its events ("Tapahtumat") (#006).
- Demo access code: when `DEMO_ACCESS_CODE` is set, every page first asks for the code at `/paasy` and remembers it for 30 days; Playwright smoke test setup (`npm run test:e2e`); a keep-alive job so the hosted Supabase project does not pause; README section on the deployed demo (#007).
- Supervisor dashboard (layout D): a side menu on every supervisor page, summary cards and a request table with the number of suitable cleaners, "Tänään" with time ranges like "8.00 - 10.30 (2 h 30 min)", a page for every booking, a cleaners page with skills, qualifications, contract and this week's hours, an events page with filters, and clear texts for zero-hour contracts; one zero-hour cleaner in the demo data (#008).
- Calendars for the supervisor: "Kalenteri", a week view with shifts, open requests (red when nobody fits) and reserve slots, a cleaner filter, hover cards and clicks through to the booking or request; "Testikalenteri", a month view where choosing a day opens that week as the same hourly view (#009).
- Home cleaning: every booking has a service (Kotisiivous, Kertasiivous, Muuttosiivous, Ikkunanpesu, Toimitilasiivous) and every site is a home or a business site; homes offer their own tasks (Perussiivous with its contents shown, Kylpyhuone ja sauna, Uuni ja jääkaappi, Ikkunanpesu, Kaappien sisäpinnat) and a request with a task the site does not offer is rejected; regular visits (weekly, every other week, every 4 weeks) generate their bookings, shown as for example "Kotisiivous (vakiokäynti): joka toinen viikko, tiistaisin klo 9.00" to the customer and the supervisor; business sites show a type label such as "(Toimisto)"; Kalenteri hover cards show the service and regular visits say "vakiokäynti"; demo data with 8 household customers, 3 home cleaners and a "Kotiasiakas" demo login (#011).
- The regular cleaner first: on a request for a site with regular visits, the site's regular cleaner (vakiosiivooja) is first among the suitable cleaners whatever their points, with the line "Vakiosiivooja: viikoittain, aina ensimmäisenä", or first in their group among the near-matches; the booking and request pages show "Vakiosiivooja" (also for one-off bookings at that site), and Siivoojat has a "Vakiokäynnit" column (#012).
- Home tasks (Perussiivous, Kylpyhuone ja sauna, Uuni ja jääkaappi, Kaappien sisäpinnat) and Ikkunanpesu need only basic cleaning skills, so every cleaner can do them; the skills "ikkunat" and "kosteat tilat" are removed, and keittiö, lattiat and desinfiointi remain for specialist work (#012).
- A candidate's points are now one bar out of 100 with a coloured part per score component and a legend; hovering a part (or hovering or focusing its legend item) shows how the points were given, for example the hours used and free this week. "Tasapuolisuus" is now called "Vapaata työaikaa" (#012).
- "Kohde tuttu" points grow with the number of earlier visits at the site: one visit gives a quarter, four or more give full points (#012).
- The supervisor side menu can be collapsed to a narrow strip with an arrow button and stays in place while the page scrolls, so "Palauta demodata" and "Kirjaudu ulos" are always visible (#012).
- Proposing times to the customer: on a request the supervisor sees the regular cleaner's nearest free times ("Vakiosiivoojan ... vapaat ajat") and other free times, and sends 1 to 3 of them; the customer picks one ("Valitse uusi aika"), which moves the cleaning and assigns that cleaner at once, or answers "Mikään ajoista ei sovi" to send the request back; if the cleaner was taken meanwhile, the request returns to the supervisor (#013).
- Households see the first name of their own regular cleaner under Kohteet ("Vakiosiivooja: Maija") and next to proposed times; no other cleaner data is shown to customers (#013).
- Customers can ask to skip one regular visit ("Jätä tämä käynti väliin"); the supervisor approves it, which cancels that visit, or rejects it with a reason (#013).
- The supervisor can change a regular visit's cleaner from a date on ("Vaihda vakiosiivooja" on the booking page): future visits the new cleaner can take move to them, the others keep their cleaner and are listed with the reason; if the new cleaner fits none of them, the change is refused and nothing changes; Tapahtumat shows the change and has a "Vakiosiivoojat" filter (#013).

### Changed
- The access code page no longer has the sentence "Tämä on siivousyrityksen muutospyyntöjen demo."
- README: removed the "Julkaisu" (deployment) section; evaluators use the live demo, and local start-up stays in "Paikallinen käyttöönotto".
- The customer's change form has "Takaisin" at the top left instead of "Peruuta"; with unsaved input it asks first (#014).
- Opening a booking from Siivoojat or a request from Tapahtumat and pressing back returns to that page ("Takaisin siivoojiin", "Takaisin tapahtumiin", keeping the event filter) instead of the queue.
- One calendar: the month view (formerly "Testikalenteri") is now "Kalenteri" at `/tyonjohto/kalenteri` and the separate week page is gone; old Testikalenteri links redirect. It has the cleaner filter and fits the window on wide screens without page scrolling: with a day open the other weeks shrink to one line and the open week takes the rest, scrolling inside itself when the space is small (#010).
- Opening a booking or request from Kalenteri and pressing "Takaisin kalenteriin" returns to the same month, open day and cleaner filter, also after assigning or rejecting; other entry points still show "Takaisin jonoon" (#010).
- "Lähes sopivat" on the request page is split into "Voidaan määrätä poikkeuksena" (with points and the override form) and "Ei voida määrätä" (no points, with the reason in red), and every cleaner who holds the site's required qualifications shows them in green ("Pätevyys kunnossa") (#010).
- The qualification tags in Siivoojat no longer have hover hints, which described a site's requirement rather than the cleaner (#010).
- Reserve slots are now called "varalla" in the UI ("Varalla: Laura Salo", "Ilmoittautunut varalle") (#009).
- Supervisor overrides are now called "poikkeus" in the UI ("Määrää poikkeuksena", "Poikkeuksen perustelu", filter "Poikkeukset"); the behaviour is unchanged (#009).
- The supervisor front page no longer shows the day timeline; today's shifts are a table and the calendar follows in plan 009 (#008).
- The supervisor role is shown as "Työvuorosuunnittelija" in the UI (#006).

### Fixed
- Logging in re-seeds the demo data when the seeded scenarios have gone stale (BUG-003, #014).
- `npm run format` no longer rewrites the Claude workflow files under `.claude/` or the HTML mockups; the last unformatted source files are formatted (BUG-001).
- After the right demo access code the address bar now shows `/kirjaudu` instead of staying at `/` (BUG-004).
- Calendar hover card lines no longer use their text as the React key, and a calendar column that is both today and the selected day gets one background instead of two (#010).
- The events page no longer treats made-up filter values such as `toString` as a filter (#009, BUG-005).
- A move request whose requested time has already passed can no longer be assigned, on the page or in the database (#006, BUG-002).
- The change request form no longer turns a booking whose length is off the half-hour grid (for example 6 h 20 min) into a 30 min request; the current length is offered and kept. The default start time is now the nearest half hour to the booking's start (#004).
- A customer can no longer request moving a booking to a time in the past, and a change on a cancelled or already started booking can no longer be assigned (#002).

### Removed
