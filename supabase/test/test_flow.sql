-- Ende-til-ende: stevne, påmelding, resultater, låsing, godkjenning, ranglister, barneidrett, RLS
\set QUIET on
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'nls@test'),
  ('00000000-0000-0000-0000-0000000000a2', 'arr@test'),
  ('00000000-0000-0000-0000-0000000000a3', 'forelder@test');
update profiles set is_nls_admin = true where id = '00000000-0000-0000-0000-0000000000a1';
insert into clubs (id, name, krets) values ('00000000-0000-0000-0000-00000000c001', 'Testklubb', 'Oslo');
insert into club_members values ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-0000000000a2', 'club_admin');
insert into athletes (id, first_name, last_name, birth_year, gender, club_id, guardian_consent, name_mode) values
  ('00000000-0000-0000-0000-0000000000b1', 'Kari', 'Nordmann', 2000, 'F', '00000000-0000-0000-0000-00000000c001', true, 'full'),
  ('00000000-0000-0000-0000-0000000000b2', 'Ola', 'Hansen', 2001, 'F', '00000000-0000-0000-0000-00000000c001', true, 'short'),
  ('00000000-0000-0000-0000-0000000000b3', 'Lille', 'Barn', 2017, 'F', '00000000-0000-0000-0000-00000000c001', true, 'full'),
  ('00000000-0000-0000-0000-0000000000b4', 'Uten', 'Samtykke', 2016, 'F', '00000000-0000-0000-0000-00000000c001', false, 'full');
commit;

-- Arrangør oppretter stevne som innlogget bruker
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
insert into meets (id, name, start_date, end_date, organizer_club_id, status, entry_fee_ore)
values ('00000000-0000-0000-0000-00000000e001', 'Teststevne', '2026-03-01', '2026-03-01',
        '00000000-0000-0000-0000-00000000c001', 'entries_open', 15000);
insert into meet_events (id, meet_id, event_id, gender, number)
select '00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000e001', id, 'F', 1 from events where code = 'MC50';
insert into entries (meet_event_id, athlete_id, entry_time_cs) values
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000b1', 3500),
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000b2', 3600),
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000b3', 5000);
-- Barn uten samtykke skal avvises
do $$ begin
  insert into entries (meet_event_id, athlete_id) values ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-0000000000b4');
  raise exception 'FEIL: påmelding uten samtykke ble godtatt';
exception when raise_exception then
  if sqlerrm like 'FEIL%' then raise; end if;
end $$;
select 'avgift', fee_ore, payment_status from entries limit 1;

insert into results (meet_event_id, entry_id, time_cs)
select meet_event_id, id, entry_time_cs - 50 from entries;
select 'lock', lock_meet('00000000-0000-0000-0000-00000000e001');

-- Arrangør kan ikke godkjenne
do $$ begin
  perform approve_meet('00000000-0000-0000-0000-00000000e001');
  raise exception 'FEIL: arrangør kunne godkjenne';
exception when raise_exception then if sqlerrm like 'FEIL%' then raise; end if;
end $$;

-- NLS godkjenner
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select 'rekorder flagget', approve_meet('00000000-0000-0000-0000-00000000e001');

-- Anonym publikummer
reset role; set role anon;
select set_config('request.jwt.claim.sub', '', false);
select 'anon ser utøvertabell (skal være 0)', count(*) from athletes;
select 'offentlige resultater', name, time_cs, place, unranked from results_public order by time_cs;
select 'rangliste', rank, name, time_cs from pool_ranking((select id from events where code='MC50'), 'F', 2026);
do $$ begin
  if (select count(*) from pool_ranking((select id from events where code='MC50'), 'F', 2026)) <> 2 then
    raise exception 'FEIL: barnet skal ikke være på ranglisten'; end if;
  if (select place from results_public where name like 'Lille%') is not null then
    raise exception 'FEIL: plass vises for barn'; end if;
  if exists (select 1 from pool_ranking((select id from events where code='MC50'), 'F', 2026) where name = 'Ola Hansen') then
    raise exception 'FEIL: kort navn ble ikke brukt'; end if;
end $$;
select 'rekorder', count(*) from records;
reset role;
select 'live-versjon', version > 0 from live_updates;
\echo 'test_flow OK'
