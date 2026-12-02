# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Reference the plan number, e.g. `(#003)`.

## [Unreleased]

### Added
- Project scaffold: Next.js 16 app with a Finnish home page that shows whether the database connection works, local Supabase setup with sign-ups disabled, and lint, typecheck, test and format scripts (#001).
- Database for the demo: tables for customers, sites, cleaners, availability, reserve slots, absences, bookings, shifts, change requests and an audit log; row level security so customers see only their own data and never cleaner data; double-booking protection; the `assign_shift` and `reset_demo` database functions; three demo users and seeded demo data with four scenarios built relative to the current time; `npm run db:types` for generated database types; research notes on site qualifications in `docs/qualifications.md` (#002).

### Changed

### Fixed
- A customer can no longer request moving a booking to a time in the past, and a change on a cancelled or already started booking can no longer be assigned (#002).

### Removed
