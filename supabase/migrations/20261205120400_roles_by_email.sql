-- Gi roller og koble brukere via e-post. Sjekker tilgang før oppslag i auth.users.

create or replace function public.user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1
$$;
revoke execute on function public.user_id_by_email(text) from public, anon, authenticated;

create or replace function public.add_meet_official(p_meet uuid, p_email text, p_role official_role) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.has_meet_role(p_meet, array['organizer']::official_role[]) then raise exception 'Bare arrangøren kan legge til funksjonærer'; end if;
  uid := public.user_id_by_email(p_email);
  if uid is null then raise exception 'Ingen bruker med e-posten % – be personen opprette konto først', p_email; end if;
  insert into meet_officials (meet_id, user_id, role) values (p_meet, uid, p_role) on conflict do nothing;
end $$;

create or replace function public.add_club_member(p_club uuid, p_email text, p_role club_role) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.is_club_admin(p_club) then raise exception 'Bare klubbadmin eller NLS kan legge til lagledere'; end if;
  uid := public.user_id_by_email(p_email);
  if uid is null then raise exception 'Ingen bruker med e-posten % – be personen opprette konto først', p_email; end if;
  insert into club_members (club_id, user_id, role) values (p_club, uid, p_role)
  on conflict (club_id, user_id) do update set role = excluded.role;
end $$;

-- p_as: 'self' (utøveren selv) eller 'guardian' (foresatt)
create or replace function public.link_athlete_user(p_athlete uuid, p_email text, p_as text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid; cid uuid;
begin
  select club_id into cid from athletes where id = p_athlete;
  if not (public.is_nls_admin() or public.is_club_leader(cid)) then raise exception 'Bare lagleder kan koble brukere til utøvere'; end if;
  uid := public.user_id_by_email(p_email);
  if uid is null then raise exception 'Ingen bruker med e-posten % – be personen opprette konto først', p_email; end if;
  if p_as = 'self' then update athletes set user_id = uid where id = p_athlete;
  else insert into guardians (athlete_id, user_id) values (p_athlete, uid) on conflict do nothing; end if;
end $$;

create or replace function public.make_nls_admin(p_email text, p_on boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not public.is_nls_admin() then raise exception 'Bare NLS-admin kan gi adminrettigheter'; end if;
  uid := public.user_id_by_email(p_email);
  if uid is null then raise exception 'Ingen bruker med e-posten %', p_email; end if;
  update profiles set is_nls_admin = p_on where id = uid;
end $$;

-- Hvem er funksjonærer på et stevne (navn, ikke e-post)
create or replace function public.meet_official_list(p_meet uuid)
returns table (user_id uuid, display_name text, role official_role)
language sql stable security definer set search_path = public as $$
  select mo.user_id, p.display_name, mo.role from meet_officials mo join profiles p on p.id = mo.user_id
  where mo.meet_id = p_meet and public.is_meet_official(p_meet)
$$;

create or replace function public.club_member_list(p_club uuid)
returns table (user_id uuid, display_name text, role club_role)
language sql stable security definer set search_path = public as $$
  select cm.user_id, p.display_name, cm.role from club_members cm join profiles p on p.id = cm.user_id
  where cm.club_id = p_club and public.is_club_leader(p_club)
$$;
