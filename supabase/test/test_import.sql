\set ON_ERROR_STOP on
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select create_external_meet('Danish Open', '2026-05-10', 'København', 'LCM', 'DEN') as mid \gset
select import_meet_data(:'mid', '{
  "source": "lenex",
  "clubs": [{"key":"c1","name":"Testklubb"},{"key":"c2","name":"Ny Klubb"}],
  "athletes": [{"key":"a1","club_key":"c1","first_name":"Kari","last_name":"Nordmann","birth_year":2000,"gender":"F"},
               {"key":"a2","club_key":"c2","first_name":"Nina","last_name":"Ny","birth_year":2002,"gender":"F"}],
  "events": [{"key":"e1","event_code":"MC50","gender":"F","round":"timed_final","number":1},{"key":"e9","event_code":"XXX","gender":"F"}],
  "results": [{"event_key":"e1","athlete_key":"a1","time_cs":3300},{"event_key":"e1","athlete_key":"a2","time_cs":3600},{"event_key":"e9","athlete_key":"a2","time_cs":1}]
}'::jsonb);
select approve_meet(:'mid');
select 'rangliste etter import', rank, name, time_cs from pool_ranking((select id from events where code='MC50'), 'F', 2026);
do $$ begin
  if (select time_cs from pool_ranking((select id from events where code='MC50'), 'F', 2026) where rank = 1) <> 3300 then
    raise exception 'FEIL: importert tid ble ikke beste'; end if;
  if (select count(*) from athletes where first_name = 'Kari') <> 1 then raise exception 'FEIL: duplikat utøver'; end if;
end $$;
reset role;
\echo 'test_import OK'
