-- Hjelpefunksjoner, triggere, rangering og godkjenning

-- ---------------------------------------------------------------- roller
create or replace function public.is_nls_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_nls_admin from profiles where id = auth.uid()), false)
$$;

create or replace function public.is_club_leader(p_club uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_nls_admin() or exists (
    select 1 from club_members where club_id = p_club and user_id = auth.uid())
$$;

create or replace function public.is_club_admin(p_club uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_nls_admin() or exists (
    select 1 from club_members where club_id = p_club and user_id = auth.uid() and role = 'club_admin')
$$;

-- Har brukeren en av rollene på stevnet? Arrangørklubbens admin regnes som arrangør.
create or replace function public.has_meet_role(p_meet uuid, p_roles official_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_nls_admin()
    or exists (select 1 from meet_officials where meet_id = p_meet and user_id = auth.uid() and role = any(p_roles))
    or ('organizer' = any(p_roles) and exists (
          select 1 from meets m join club_members cm on cm.club_id = m.organizer_club_id
          where m.id = p_meet and cm.user_id = auth.uid() and cm.role = 'club_admin'))
$$;

create or replace function public.is_meet_official(p_meet uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_meet_role(p_meet, array['organizer','secretariat','referee','marshal']::official_role[])
$$;

create or replace function public.is_any_official() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_nls_admin() or exists (select 1 from meet_officials where user_id = auth.uid())
    or exists (select 1 from club_members where user_id = auth.uid())
$$;

create or replace function public.meet_visible(p_meet uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from meets where id = p_meet and status <> 'draft') or public.is_meet_official(p_meet)
$$;

create or replace function public.can_manage_athlete(p_athlete uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_nls_admin()
    or exists (select 1 from athletes a where a.id = p_athlete and (a.user_id = auth.uid() or public.is_club_leader(a.club_id)))
    or exists (select 1 from guardians g where g.athlete_id = p_athlete and g.user_id = auth.uid())
$$;

-- ---------------------------------------------------------------- navn og alder
create or replace function public.athlete_display_name(p_first text, p_last text, p_mode name_mode) returns text
language sql immutable as $$
  select case p_mode
    when 'full' then p_first || ' ' || p_last
    when 'short' then p_first || ' ' || left(p_last, 1) || '.'
    else left(p_first, 1) || '.' || left(p_last, 1) || '.'
  end
$$;

-- Alder regnes per kalenderår, slik barneidrettsbestemmelsene gjør.
create or replace function public.age_in_year(p_birth_year int, p_date date) returns int
language sql immutable as $$ select extract(year from p_date)::int - p_birth_year $$;

-- Offentlig utøverliste: aldri fullt navn hvis utøveren har valgt kortere navn.
create or replace view public.athletes_public as
select a.id,
       public.athlete_display_name(a.first_name, a.last_name, a.name_mode) as display_name,
       a.birth_year, a.gender, a.club_id, c.name as club_name, a.photo_consent,
       (a.photo_consent and (extract(year from now())::int - a.birth_year >= 15 or a.photo_consent_child)) as can_be_tagged,
       a.is_demo
from athletes a left join clubs c on c.id = a.club_id;

-- ---------------------------------------------------------------- triggere
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.protect_profile_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_nls_admin is distinct from old.is_nls_admin and not public.is_nls_admin()
     and auth.uid() is not null then
    raise exception 'Bare NLS kan gi administratorrettigheter';
  end if;
  return new;
end $$;
create trigger profiles_protect_admin before update on profiles
  for each row execute function public.protect_profile_admin();

-- Den som oppretter et stevne blir arrangør.
create or replace function public.meet_add_creator() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into meet_officials (meet_id, user_id, role) values (new.id, new.created_by, 'organizer')
    on conflict do nothing;
  end if;
  return new;
end $$;
create trigger meets_add_creator after insert on meets
  for each row execute function public.meet_add_creator();

-- Status «approved» kan bare settes av NLS (via approve_meet).
create or replace function public.meet_status_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if (new.status = 'approved' or old.status = 'approved') and new.status is distinct from old.status
     and not public.is_nls_admin() then
    raise exception 'Bare NLS kan godkjenne eller gjenåpne et godkjent stevne';
  end if;
  if new.approved_by is distinct from old.approved_by and not public.is_nls_admin() then
    raise exception 'Bare NLS kan godkjenne';
  end if;
  return new;
end $$;
create trigger meets_status_guard before update on meets
  for each row execute function public.meet_status_guard();

-- Fyll inn meet_id, utøver/lag og klubb fra påmeldingen, og vokt godkjente resultater.
create or replace function public.results_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare e entries%rowtype;
begin
  if new.entry_id is not null then
    select * into e from entries where id = new.entry_id;
    new.athlete_id := e.athlete_id;
    new.team_id := e.team_id;
    new.club_id := coalesce(new.club_id, e.club_id);
  end if;
  select meet_id into new.meet_id from meet_events where id = new.meet_event_id;
  if new.club_id is null and new.athlete_id is not null then
    select club_id into new.club_id from athletes where id = new.athlete_id;
  end if;
  if new.club_id is null and new.team_id is not null then
    select club_id into new.club_id from teams where id = new.team_id;
  end if;
  if new.code <> 'OK' then new.place := case when new.code = 'DQ' then null else new.place end; end if;
  if tg_op = 'UPDATE' then
    if old.status = 'approved' and auth.uid() is not null and not public.is_nls_admin() then
      raise exception 'Resultatet er godkjent av NLS og kan ikke endres';
    end if;
    if old.status = 'locked' and new.status = 'locked' and auth.uid() is not null
       and not public.has_meet_role(new.meet_id, array['organizer']::official_role[]) then
      raise exception 'Resultatlisten er låst';
    end if;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;
create trigger results_fill before insert or update on results
  for each row execute function public.results_fill();

create or replace function public.entries_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare m meets%rowtype; me meet_events%rowtype; a athletes%rowtype; ac age_classes%rowtype;
begin
  select * into me from meet_events where id = new.meet_event_id;
  select * into m from meets where id = me.meet_id;
  if new.athlete_id is not null then
    select * into a from athletes where id = new.athlete_id;
    new.club_id := coalesce(new.club_id, a.club_id);
    if tg_op = 'INSERT' then
      -- Kjønn og klasse må stemme
      if me.gender <> 'X' and me.gender <> a.gender then
        raise exception 'Utøveren har feil kjønn for øvelse %', me.number;
      end if;
      if me.age_class_id is not null then
        select * into ac from age_classes where id = me.age_class_id;
        if public.age_in_year(a.birth_year, m.start_date) not between ac.min_age and ac.max_age then
          raise exception 'Utøveren (% år i %) passer ikke i klassen %', public.age_in_year(a.birth_year, m.start_date),
            extract(year from m.start_date), ac.name;
        end if;
      end if;
      -- Barn under 13 år må ha samtykke fra foresatte
      if public.age_in_year(a.birth_year, m.start_date) < 13 and not a.guardian_consent then
        raise exception 'Foresatte må samtykke før % % kan meldes på', a.first_name, a.last_name;
      end if;
    end if;
  elsif new.team_id is not null then
    select club_id into new.club_id from teams where id = new.team_id;
  end if;
  if tg_op = 'INSERT' then
    new.fee_ore := case when new.team_id is not null then m.team_entry_fee_ore else m.entry_fee_ore end;
    if new.fee_ore = 0 then new.payment_status := 'free'; end if;
    if not public.is_meet_official(m.id) then
      if m.status <> 'entries_open' then raise exception 'Påmeldingen er ikke åpen'; end if;
      if m.entry_deadline is not null and now() > m.entry_deadline then raise exception 'Påmeldingsfristen er ute'; end if;
      new.payment_status := case when new.fee_ore = 0 then 'free'::payment_status else 'unpaid'::payment_status end;
    end if;
  elsif tg_op = 'UPDATE' and not public.is_meet_official(m.id) then
    -- Lagledere kan ikke endre betaling eller innsjekk selv
    new.payment_status := old.payment_status;
    new.payment_ref := old.payment_ref;
    new.checked_in_at := old.checked_in_at;
    new.fee_ore := old.fee_ore;
  end if;
  return new;
end $$;
create trigger entries_fill before insert or update on entries
  for each row execute function public.entries_fill();

create or replace function public.team_members_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare m meets%rowtype;
begin
  select m2.* into m from meets m2 join teams t on t.meet_id = m2.id where t.id = coalesce(new.team_id, old.team_id);
  if not public.is_meet_official(m.id) and m.relay_change_deadline is not null and now() > m.relay_change_deadline then
    raise exception 'Fristen for å endre stafettrekkefølge er ute';
  end if;
  return coalesce(new, old);
end $$;
create trigger team_members_guard before insert or update or delete on team_members
  for each row execute function public.team_members_guard();

-- Innlegg om barn under 13 år postes av lagleder eller foresatt.
create or replace function public.posts_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare a athletes%rowtype;
begin
  if new.as_club_id is not null and not public.is_club_leader(new.as_club_id) then
    raise exception 'Du kan bare poste på vegne av egen klubb';
  end if;
  if new.athlete_id is not null then
    select * into a from athletes where id = new.athlete_id;
    if extract(year from now())::int - a.birth_year < 13 and a.user_id = auth.uid()
       and not public.is_club_leader(a.club_id) then
      raise exception 'For utøvere under 13 år poster lagleder eller foresatt';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.hidden_reason is distinct from old.hidden_reason
     and not (public.is_nls_admin() or (new.as_club_id is not null and public.is_club_admin(new.as_club_id))) then
    new.hidden_reason := old.hidden_reason;
  end if;
  return new;
end $$;
create trigger posts_guard before insert or update on posts
  for each row execute function public.posts_guard();

-- Bare utøvere med samtykke kan tagges.
create or replace function public.photo_tags_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare a athletes%rowtype;
begin
  select * into a from athletes where id = new.athlete_id;
  if not a.photo_consent then raise exception '% har ikke samtykket til bilder', a.first_name; end if;
  if extract(year from now())::int - a.birth_year < 15 and not a.photo_consent_child then
    raise exception 'Både barnet og foresatte må samtykke før % kan tagges', a.first_name;
  end if;
  return new;
end $$;
create trigger photo_tags_guard before insert on photo_tags
  for each row execute function public.photo_tags_guard();

-- «Fjern meg fra bildet» skjuler innlegget til det er gjennomgått.
create or replace function public.reports_hide() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'remove_me' and new.post_id is not null then
    update posts set hidden_reason = 'remove_request' where id = new.post_id;
  end if;
  return new;
end $$;
create trigger reports_hide after insert on reports
  for each row execute function public.reports_hide();

-- ---------------------------------------------------------------- plasseringer
-- Plass i hver øvelse (alle heat samlet) etter måleform: tid, plass eller poeng.
create or replace view public.result_places as
select r.id as result_id, r.meet_id, r.meet_event_id, me.event_id, me.round, me.age_class_id,
       me.gender as event_gender, e.measure, e.discipline, e.is_team,
       r.athlete_id, r.team_id, r.club_id, r.time_cs, r.judge_points, r.code, r.status, r.heat_id,
       (case when r.code <> 'OK' then null
            when e.measure = 'time' then rank() over (partition by r.meet_event_id, (r.code = 'OK') order by r.time_cs nulls last)
            when e.measure = 'points' then rank() over (partition by r.meet_event_id, (r.code = 'OK') order by r.judge_points desc nulls last)
            else r.place end)::int as overall_place
from results r
join meet_events me on me.id = r.meet_event_id
join events e on e.id = me.event_id;

-- Offentlige resultater: plassering skjules for barn til og med 10 år.
create or replace view public.results_public as
select r.id, r.meet_id, r.meet_event_id, r.heat_id, r.entry_id, r.athlete_id, r.team_id, r.club_id, r.lane,
       r.time_cs, r.judge_points, r.code, r.dq_code, r.splits, r.status, r.source, r.updated_at,
       coalesce(public.athlete_display_name(a.first_name, a.last_name, a.name_mode), t.name) as name,
       c.name as club_name,
       a.birth_year,
       (a.id is not null and public.age_in_year(a.birth_year, m.start_date) <= 10)
         or coalesce(not ac.ranked, false) as unranked,
       case when (a.id is not null and public.age_in_year(a.birth_year, m.start_date) <= 10)
                 or coalesce(not ac.ranked, false) then null else rp.overall_place end as place,
       case when (a.id is not null and public.age_in_year(a.birth_year, m.start_date) <= 10)
                 or coalesce(not ac.ranked, false) then null else r.place end as heat_place
from results r
join meets m on m.id = r.meet_id
join meet_events me on me.id = r.meet_event_id
left join age_classes ac on ac.id = me.age_class_id
left join athletes a on a.id = r.athlete_id
left join teams t on t.id = r.team_id
left join clubs c on c.id = r.club_id
join result_places rp on rp.result_id = r.id
where r.published and (m.status <> 'draft' or public.is_meet_official(m.id));

-- Godkjente resultater som kan telle i ranglister (aldri barn til og med 10 år).
create or replace view public.rankable_results as
select r.id as result_id, r.meet_id, m.name as meet_name, m.start_date, m.course,
       extract(year from m.start_date)::int as season,
       me.event_id, me.round, me.gender as event_gender, e.discipline, e.measure, e.is_team,
       r.athlete_id, r.team_id, r.club_id, r.time_cs, r.judge_points, rp.overall_place,
       a.birth_year, a.gender as athlete_gender,
       public.age_in_year(a.birth_year, m.start_date) as age,
       coalesce(m.points_table_id, (select id from points_tables where is_default limit 1)) as points_table_id,
       m.cup_id
from results r
join meets m on m.id = r.meet_id and m.status = 'approved'
join meet_events me on me.id = r.meet_event_id
join events e on e.id = me.event_id
join result_places rp on rp.result_id = r.id
left join athletes a on a.id = r.athlete_id
left join age_classes ac on ac.id = me.age_class_id
where r.status = 'approved' and r.code = 'OK' and r.published
  and coalesce(ac.ranked, true)
  and (a.id is null or public.age_in_year(a.birth_year, m.start_date) >= 11);

-- ---------------------------------------------------------------- ranglister
-- Basseng: beste tid per utøver.
create or replace function public.pool_ranking(
  p_event uuid, p_gender gender, p_season int default null, p_age_class uuid default null,
  p_club uuid default null, p_course text default null, p_limit int default 100)
returns table (rank bigint, athlete_id uuid, name text, birth_year int, club_id uuid, club_name text,
               time_cs int, meet_id uuid, meet_name text, date date, result_id uuid)
language sql stable security definer set search_path = public as $$
  with ac as (select * from age_classes where id = p_age_class),
  best as (
    select distinct on (rr.athlete_id) rr.*
    from rankable_results rr
    where rr.event_id = p_event and rr.measure = 'time' and rr.athlete_id is not null
      and rr.athlete_gender = p_gender and rr.time_cs is not null
      and (p_season is null or rr.season = p_season)
      and (p_course is null or rr.course = p_course)
      and (p_club is null or rr.club_id = p_club)
      and (p_age_class is null or rr.age between (select min_age from ac) and (select max_age from ac))
    order by rr.athlete_id, rr.time_cs, rr.start_date
  )
  select rank() over (order by b.time_cs), b.athlete_id,
         public.athlete_display_name(a.first_name, a.last_name, a.name_mode), a.birth_year,
         b.club_id, c.name, b.time_cs, b.meet_id, b.meet_name, b.start_date, b.result_id
  from best b join athletes a on a.id = b.athlete_id left join clubs c on c.id = b.club_id
  order by b.time_cs limit p_limit
$$;

-- Basseng lag: beste tid per klubb.
create or replace function public.pool_team_ranking(
  p_event uuid, p_gender gender, p_season int default null, p_limit int default 100)
returns table (rank bigint, club_id uuid, club_name text, team_name text, time_cs int,
               meet_id uuid, meet_name text, date date, result_id uuid)
language sql stable security definer set search_path = public as $$
  with best as (
    select distinct on (rr.club_id) rr.*
    from rankable_results rr
    where rr.event_id = p_event and rr.team_id is not null and rr.event_gender = p_gender
      and rr.time_cs is not null and (p_season is null or rr.season = p_season)
    order by rr.club_id, rr.time_cs
  )
  select rank() over (order by b.time_cs), b.club_id, c.name, t.name, b.time_cs, b.meet_id, b.meet_name,
         b.start_date, b.result_id
  from best b join clubs c on c.id = b.club_id join teams t on t.id = b.team_id
  order by b.time_cs limit p_limit
$$;

-- Poeng for én plass i en poengtabell.
create or replace function public.place_points(p_table uuid, p_place int) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select points from points_table_rows where points_table_id = p_table and place = p_place), 0)
$$;

-- Strand: sum poeng for plasseringer i finaler. p_event null = alle strandøvelser.
-- Velg sesong (p_from/p_to) eller rullerende 12 måneder, og om bare de beste N stevnene teller.
create or replace function public.beach_ranking(
  p_gender gender, p_event uuid default null, p_from date default null, p_to date default null,
  p_best_n int default null, p_age_class uuid default null, p_limit int default 100)
returns table (rank bigint, athlete_id uuid, name text, birth_year int, club_id uuid, club_name text,
               points numeric, meets_counted int, meets_total int)
language sql stable security definer set search_path = public as $$
  with ac as (select * from age_classes where id = p_age_class),
  per_meet as (
    select rr.athlete_id, rr.meet_id,
           sum(public.place_points(rr.points_table_id, rr.overall_place)) as pts
    from rankable_results rr
    where rr.discipline = 'beach' and rr.athlete_id is not null and rr.athlete_gender = p_gender
      and rr.round in ('final', 'timed_final') and rr.overall_place is not null
      and (p_event is null or rr.event_id = p_event)
      and rr.start_date >= coalesce(p_from, (now() - interval '12 months')::date)
      and rr.start_date <= coalesce(p_to, now()::date)
      and (p_age_class is null or rr.age between (select min_age from ac) and (select max_age from ac))
    group by rr.athlete_id, rr.meet_id
  ),
  ranked_meets as (
    select pm.*, row_number() over (partition by pm.athlete_id order by pm.pts desc) as rn,
           count(*) over (partition by pm.athlete_id) as total
    from per_meet pm
  ),
  sums as (
    select rm.athlete_id, sum(rm.pts) as pts, count(*)::int as counted, max(rm.total)::int as total
    from ranked_meets rm where p_best_n is null or rm.rn <= p_best_n
    group by rm.athlete_id
  )
  select rank() over (order by s.pts desc), s.athlete_id,
         public.athlete_display_name(a.first_name, a.last_name, a.name_mode), a.birth_year,
         a.club_id, c.name, s.pts, s.counted, s.total
  from sums s join athletes a on a.id = s.athlete_id left join clubs c on c.id = a.club_id
  where s.pts > 0
  order by s.pts desc limit p_limit
$$;

-- Cup: samlet stilling etter hvert stevne i cupen.
create or replace function public.cup_standings(p_cup uuid, p_gender gender)
returns table (rank bigint, athlete_id uuid, name text, club_name text, points numeric,
               per_meet jsonb)
language sql stable security definer set search_path = public as $$
  with cup as (select * from cups where id = p_cup),
  per_meet as (
    select rr.athlete_id, rr.meet_id, rr.meet_name, rr.start_date,
           sum(public.place_points(coalesce((select points_table_id from cup), rr.points_table_id), rr.overall_place)) as pts
    from rankable_results rr
    where rr.cup_id = p_cup and rr.athlete_id is not null and rr.athlete_gender = p_gender
      and rr.round in ('final', 'timed_final') and rr.overall_place is not null
    group by rr.athlete_id, rr.meet_id, rr.meet_name, rr.start_date
  ),
  ranked as (
    select pm.*, row_number() over (partition by pm.athlete_id order by pm.pts desc) rn from per_meet pm
  ),
  sums as (
    select rk.athlete_id,
           sum(rk.pts) filter (where (select best_n from cup) is null or rk.rn <= (select best_n from cup)) as pts,
           jsonb_agg(jsonb_build_object('meet_id', rk.meet_id, 'meet', rk.meet_name, 'date', rk.start_date, 'points', rk.pts,
                     'counted', (select best_n from cup) is null or rk.rn <= (select best_n from cup))
                     order by rk.start_date) as per_meet
    from ranked rk group by rk.athlete_id
  )
  select rank() over (order by s.pts desc), s.athlete_id,
         public.athlete_display_name(a.first_name, a.last_name, a.name_mode), c.name, s.pts, s.per_meet
  from sums s join athletes a on a.id = s.athlete_id left join clubs c on c.id = a.club_id
  order by s.pts desc
$$;

-- Klubbrangering: poeng for plasseringer (inkludert lag) per stevne eller sesong.
create or replace function public.club_ranking(p_season int default null, p_meet uuid default null)
returns table (rank bigint, club_id uuid, club_name text, points numeric, results_count int)
language sql stable security definer set search_path = public as $$
  with pts as (
    select rr.club_id,
           public.place_points(rr.points_table_id, rr.overall_place) * case when rr.is_team then 2 else 1 end as p
    from rankable_results rr
    where rr.club_id is not null and rr.overall_place is not null
      and rr.round in ('final', 'timed_final')
      and (p_season is null or rr.season = p_season)
      and (p_meet is null or rr.meet_id = p_meet)
  )
  select rank() over (order by sum(pts.p) desc), c.id, c.name, sum(pts.p), count(*)::int
  from pts join clubs c on c.id = pts.club_id
  group by c.id, c.name having sum(pts.p) > 0
  order by sum(pts.p) desc
$$;

-- Personlige rekorder for en utøver (alle godkjente tider, også urangerte år vises for utøveren selv).
create or replace function public.athlete_bests(p_athlete uuid)
returns table (event_id uuid, event_name text, course text, time_cs int, meet_id uuid, meet_name text, date date)
language sql stable security definer set search_path = public as $$
  select distinct on (me.event_id, m.course) me.event_id, e.name_nb, m.course, r.time_cs, m.id, m.name, m.start_date
  from results r join meets m on m.id = r.meet_id join meet_events me on me.id = r.meet_event_id
  join events e on e.id = me.event_id
  where r.athlete_id = p_athlete and r.code = 'OK' and r.time_cs is not null and e.measure = 'time'
    and r.published and m.status in ('locked', 'approved')
  order by me.event_id, m.course, r.time_cs
$$;

-- Plass på hver rangliste for én utøver (inneværende sesong).
create or replace function public.athlete_rank_positions(p_athlete uuid, p_season int default null)
returns table (event_id uuid, event_name text, rank bigint, time_cs int)
language plpgsql stable security definer set search_path = public as $$
declare a athletes%rowtype; ev record; v_season int := coalesce(p_season, extract(year from now())::int);
begin
  select * into a from athletes where athletes.id = p_athlete;
  for ev in select distinct rr.event_id as eid, e.name_nb from rankable_results rr join events e on e.id = rr.event_id
            where rr.athlete_id = p_athlete and rr.season = v_season and rr.measure = 'time' loop
    return query select ev.eid, ev.name_nb, pr.rank, pr.time_cs
      from public.pool_ranking(ev.eid, a.gender, v_season, null, null, null, 10000) pr
      where pr.athlete_id = p_athlete;
  end loop;
end $$;

-- ---------------------------------------------------------------- rekorder
create or replace function public.flag_records(p_meet uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; ac record; cur int;
begin
  for r in select rr.* from rankable_results rr
           where rr.meet_id = p_meet and rr.measure = 'time' and rr.athlete_id is not null and rr.time_cs is not null
           order by rr.time_cs loop
    for ac in select * from age_classes where ranked and r.age between min_age and max_age loop
      select min(rec.time_cs) into cur from records rec
        where rec.event_id = r.event_id and rec.age_class_id = ac.id and rec.gender = r.athlete_gender
          and rec.course = r.course and rec.status in ('approved', 'pending');
      if cur is null or r.time_cs < cur then
        insert into records (event_id, age_class_id, gender, course, result_id, athlete_id, club_id, time_cs, set_on)
        values (r.event_id, ac.id, r.athlete_gender, r.course, r.result_id, r.athlete_id, r.club_id, r.time_cs, r.start_date)
        on conflict do nothing;
        n := n + 1;
      end if;
    end loop;
  end loop;
  return n;
end $$;

create or replace function public.decide_record(p_record uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_nls_admin() then raise exception 'Bare NLS kan godkjenne rekorder'; end if;
  update records set status = case when p_approve then 'approved'::record_status else 'rejected'::record_status end,
                     approved_by = auth.uid(), approved_at = now()
  where id = p_record;
end $$;

-- ---------------------------------------------------------------- godkjenningsflyt
create or replace function public.lock_meet(p_meet uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_meet_role(p_meet, array['organizer']::official_role[]) then
    raise exception 'Bare stevneleder kan låse resultatlisten';
  end if;
  update results set status = 'locked' where meet_id = p_meet and status = 'provisional';
  update meets set status = 'locked', locked_at = now() where id = p_meet;
end $$;

create or replace function public.unlock_meet(p_meet uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_meet_role(p_meet, array['organizer']::official_role[]) then
    raise exception 'Bare stevneleder kan låse opp';
  end if;
  if (select status from meets where id = p_meet) = 'approved' and not public.is_nls_admin() then
    raise exception 'Stevnet er godkjent av NLS';
  end if;
  update results set status = 'provisional' where meet_id = p_meet;
  update meets set status = 'running', locked_at = null, approved_at = null, approved_by = null where id = p_meet;
end $$;

create or replace function public.approve_meet(p_meet uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_nls_admin() then raise exception 'Bare NLS kan godkjenne stevner'; end if;
  update results set status = 'approved' where meet_id = p_meet;
  update meets set status = 'approved', approved_by = auth.uid(), approved_at = now(),
                   locked_at = coalesce(locked_at, now()) where id = p_meet;
  n := public.flag_records(p_meet);
  return n;
end $$;

-- Marshal sjekker inn en utøver.
create or replace function public.check_in(p_entry uuid, p_in boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  select me.meet_id into mid from entries e join meet_events me on me.id = e.meet_event_id where e.id = p_entry;
  if not public.is_meet_official(mid) then raise exception 'Ingen tilgang'; end if;
  update entries set checked_in_at = case when p_in then now() else null end where id = p_entry;
end $$;

-- Følgere som skal varsles før et heat (brukes av edge-funksjonen notify-heat).
create or replace function public.heat_followers(p_heat uuid)
returns table (user_id uuid, token text, athlete_name text, event_name text, heat_number int, lane int)
language sql stable security definer set search_path = public as $$
  select distinct f.user_id, pt.token,
         coalesce(public.athlete_display_name(a.first_name, a.last_name, a.name_mode), t.name),
         e.name_nb, h.number, hl.lane
  from heats h
  join meet_events me on me.id = h.meet_event_id
  join events e on e.id = me.event_id
  join heat_lanes hl on hl.heat_id = h.id
  join entries en on en.id = hl.entry_id
  left join athletes a on a.id = en.athlete_id
  left join teams t on t.id = en.team_id
  join follows f on f.notify and (
       (f.target_type = 'athlete' and f.target_id = en.athlete_id)
    or (f.target_type = 'club' and f.target_id = en.club_id))
  join push_tokens pt on pt.user_id = f.user_id
  where h.id = p_heat
    and not exists (select 1 from notifications_sent ns where ns.heat_id = h.id and ns.user_id = f.user_id)
$$;
