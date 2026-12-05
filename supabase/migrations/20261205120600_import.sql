-- Import av påmeldinger og resultater (Lenex eller CSV, tolket i klienten) inn i et stevne.
-- Klubber og utøvere matches på navn/kode/lisens og opprettes ved behov.
--
-- p_data = {
--   clubs:    [{key, name, code}],
--   athletes: [{key, club_key, first_name, last_name, birth_year, gender, license}],
--   events:   [{key, event_code, gender, round, number, age_min, age_max}],
--   teams:    [{key, club_key, name, gender}],
--   entries:  [{event_key, athlete_key | team_key, entry_time_cs}],
--   results:  [{event_key, athlete_key | team_key, time_cs, code, place, judge_points, lane, splits}]
-- }

create or replace function public.import_meet_data(p_meet uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m meets%rowtype;
  x jsonb;
  club_map jsonb := '{}';
  ath_map jsonb := '{}';
  ev_map jsonb := '{}';
  team_map jsonb := '{}';
  v_id uuid; v_event uuid; v_class uuid; v_me uuid; v_entry uuid;
  n_clubs int := 0; n_ath int := 0; n_entries int := 0; n_results int := 0; n_events int := 0;
  warnings text[] := '{}';
  next_number int;
begin
  select * into m from meets where id = p_meet;
  if m.id is null then raise exception 'Ukjent stevne'; end if;
  if not public.has_meet_role(p_meet, array['organizer', 'secretariat']::official_role[]) then
    raise exception 'Bare arrangør, sekretariat eller NLS kan importere';
  end if;
  if m.status = 'approved' and not public.is_nls_admin() then raise exception 'Stevnet er godkjent'; end if;
  perform set_config('livredning.trusted', 'on', true);

  -- klubber
  for x in select * from jsonb_array_elements(coalesce(p_data->'clubs', '[]')) loop
    select id into v_id from clubs
      where lower(name) = lower(x->>'name') or (x->>'code' is not null and lenex_code = x->>'code') limit 1;
    if v_id is null then
      insert into clubs (name, lenex_code, is_demo) values (x->>'name', x->>'code', m.is_demo) returning id into v_id;
      n_clubs := n_clubs + 1;
    end if;
    club_map := club_map || jsonb_build_object(x->>'key', v_id);
  end loop;

  -- utøvere
  for x in select * from jsonb_array_elements(coalesce(p_data->'athletes', '[]')) loop
    v_id := null;
    if coalesce(x->>'license', '') <> '' then select id into v_id from athletes where license = x->>'license' limit 1; end if;
    if v_id is null then
      select id into v_id from athletes
        where lower(first_name) = lower(x->>'first_name') and lower(last_name) = lower(x->>'last_name')
          and birth_year = (x->>'birth_year')::int
          and (club_id = (club_map->>(x->>'club_key'))::uuid or x->>'club_key' is null)
        limit 1;
    end if;
    if v_id is null then
      if x->>'birth_year' is null or x->>'gender' is null then
        warnings := warnings || format('Hoppet over %s %s: mangler fødselsår eller kjønn', x->>'first_name', x->>'last_name');
        continue;
      end if;
      insert into athletes (first_name, last_name, birth_year, gender, club_id, license, is_demo)
      values (x->>'first_name', x->>'last_name', (x->>'birth_year')::int, (x->>'gender')::gender,
              (club_map->>(x->>'club_key'))::uuid, nullif(x->>'license', ''), m.is_demo)
      returning id into v_id;
      n_ath := n_ath + 1;
    end if;
    ath_map := ath_map || jsonb_build_object(x->>'key', v_id);
  end loop;

  -- øvelser i stevnet
  select coalesce(max(number), 0) into next_number from meet_events where meet_id = p_meet;
  for x in select * from jsonb_array_elements(coalesce(p_data->'events', '[]')) loop
    select id into v_event from events where code = x->>'event_code';
    if v_event is null then
      warnings := warnings || format('Ukjent øvelse «%s» – resultatene hoppes over', x->>'event_code');
      continue;
    end if;
    v_class := null;
    if x->>'age_min' is not null and (x->>'age_min')::int >= 0 then
      select id into v_class from age_classes
        where min_age = (x->>'age_min')::int and (max_age = (x->>'age_max')::int or ((x->>'age_max')::int < 0 and max_age = 999)) limit 1;
    end if;
    select id into v_me from meet_events
      where meet_id = p_meet and event_id = v_event and gender = (x->>'gender')::gender
        and round = coalesce((x->>'round')::round_kind, 'timed_final') and age_class_id is not distinct from v_class limit 1;
    if v_me is null then
      next_number := greatest(next_number + 1, coalesce((x->>'number')::int, 0));
      if exists (select 1 from meet_events where meet_id = p_meet and number = next_number) then
        select max(number) + 1 into next_number from meet_events where meet_id = p_meet;
      end if;
      insert into meet_events (meet_id, event_id, gender, round, number, age_class_id, lanes)
      values (p_meet, v_event, (x->>'gender')::gender, coalesce((x->>'round')::round_kind, 'timed_final'), next_number, v_class,
              case when m.kind = 'beach' then 16 else 8 end)
      returning id into v_me;
      n_events := n_events + 1;
    end if;
    ev_map := ev_map || jsonb_build_object(x->>'key', v_me);
  end loop;

  -- lag
  for x in select * from jsonb_array_elements(coalesce(p_data->'teams', '[]')) loop
    if club_map->>(x->>'club_key') is null then continue; end if;
    select id into v_id from teams where meet_id = p_meet and club_id = (club_map->>(x->>'club_key'))::uuid and name = x->>'name';
    if v_id is null then
      insert into teams (meet_id, club_id, name, gender)
      values (p_meet, (club_map->>(x->>'club_key'))::uuid, x->>'name', coalesce((x->>'gender')::gender, 'X'))
      returning id into v_id;
    end if;
    team_map := team_map || jsonb_build_object(x->>'key', v_id);
  end loop;

  -- påmeldinger
  for x in select * from jsonb_array_elements(coalesce(p_data->'entries', '[]')) loop
    v_me := (ev_map->>(x->>'event_key'))::uuid;
    if v_me is null then continue; end if;
    begin
      insert into entries (meet_event_id, athlete_id, team_id, entry_time_cs)
      values (v_me, (ath_map->>(x->>'athlete_key'))::uuid, (team_map->>(x->>'team_key'))::uuid, (x->>'entry_time_cs')::int)
      on conflict do nothing;
      n_entries := n_entries + 1;
    exception when others then
      warnings := warnings || sqlerrm;
    end;
  end loop;

  -- resultater
  for x in select * from jsonb_array_elements(coalesce(p_data->'results', '[]')) loop
    v_me := (ev_map->>(x->>'event_key'))::uuid;
    if v_me is null then continue; end if;
    if (x->>'athlete_key') is not null and ath_map->>(x->>'athlete_key') is null then continue; end if;
    if (x->>'team_key') is not null and team_map->>(x->>'team_key') is null then continue; end if;
    select id into v_entry from entries where meet_event_id = v_me
      and (athlete_id = (ath_map->>(x->>'athlete_key'))::uuid or team_id = (team_map->>(x->>'team_key'))::uuid) limit 1;
    begin
      delete from results where meet_event_id = v_me and status <> 'approved'
        and (athlete_id = (ath_map->>(x->>'athlete_key'))::uuid or team_id = (team_map->>(x->>'team_key'))::uuid);
      insert into results (meet_id, meet_event_id, entry_id, athlete_id, team_id, time_cs, place, judge_points, code, lane, splits, source)
      values (p_meet, v_me, v_entry, (ath_map->>(x->>'athlete_key'))::uuid, (team_map->>(x->>'team_key'))::uuid,
              (x->>'time_cs')::int, (x->>'place')::int, (x->>'judge_points')::numeric,
              coalesce((x->>'code')::result_code, 'OK'), (x->>'lane')::int, coalesce(x->'splits', '[]'),
              coalesce((p_data->>'source')::result_source, 'lenex'));
      n_results := n_results + 1;
    exception when others then
      warnings := warnings || sqlerrm;
    end;
  end loop;

  return jsonb_build_object('clubs', n_clubs, 'athletes', n_ath, 'events', n_events, 'entries', n_entries,
                            'results', n_results, 'warnings', to_jsonb(warnings));
end $$;

-- NLS oppretter et eksternt stevne (f.eks. utenlandsk) for import av resultater.
create or replace function public.create_external_meet(p_name text, p_date date, p_city text, p_course text, p_nation text default 'NOR',
  p_kind meet_kind default 'pool') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_nls_admin() then raise exception 'Bare NLS kan importere eksterne stevner'; end if;
  insert into meets (name, start_date, end_date, city, course, nation, kind, status, is_external)
  values (p_name, p_date, p_date, p_city, coalesce(p_course, 'LCM'), coalesce(p_nation, 'NOR'), p_kind, 'locked', true)
  returning id into v_id;
  return v_id;
end $$;
