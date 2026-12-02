-- Local seed, run by `npm run db:reset` after the migrations.
-- The demo users and all demo data come from functions, so the supervisor's
-- "Palauta demodata" (reset_demo) rebuilds exactly the same thing relative to now.
select public.ensure_demo_users();
select public.seed_demo(now());
