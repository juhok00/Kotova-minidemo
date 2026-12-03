-- Plan 012 AC11: home tasks need only perus; the skills ikkunat and kosteat_tilat are gone from
-- the vocabulary and from every cleaner after a demo reset.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select is(public.allowed_skills(),
  array['perus', 'lattiat', 'keittio', 'desinfiointi'],
  'AC11: allowed_skills() is exactly the four kept skills');

-- reset_demo() as the supervisor, as the "Palauta demodata" button calls it.
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated","app_metadata":{"role":"supervisor"}}',
  true);
select lives_ok('select public.reset_demo()', 'AC11: reset_demo runs');
reset role;

select is(
  (select count(*)::int from public.workers
    where skills && array['ikkunat', 'kosteat_tilat']),
  0,
  'AC11: after reset_demo no cleaner has ikkunat or kosteat_tilat');
select is(
  (select count(*)::int from public.workers where not ('perus' = any(skills))),
  0,
  'AC11: after reset_demo every cleaner has perus');

select throws_ok(
  $$update public.workers set skills = array['perus', 'ikkunat']
    where id = (select id from public.workers limit 1)$$,
  '23514', null,
  'AC11: a removed skill can no longer be stored');

select * from finish();
rollback;
