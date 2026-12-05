-- Radnivåtilgang per rolle

alter table profiles enable row level security;
alter table clubs enable row level security;
alter table club_members enable row level security;
alter table athletes enable row level security;
alter table guardians enable row level security;
alter table events enable row level security;
alter table age_classes enable row level security;
alter table points_tables enable row level security;
alter table points_table_rows enable row level security;
alter table cups enable row level security;
alter table meets enable row level security;
alter table meet_officials enable row level security;
alter table meet_events enable row level security;
alter table teams enable row level security;
alter table entries enable row level security;
alter table team_members enable row level security;
alter table heats enable row level security;
alter table heat_lanes enable row level security;
alter table dq_codes enable row level security;
alter table results enable row level security;
alter table records enable row level security;
alter table posts enable row level security;
alter table post_images enable row level security;
alter table photo_tags enable row level security;
alter table reactions enable row level security;
alter table comments enable row level security;
alter table follows enable row level security;
alter table reports enable row level security;
alter table push_tokens enable row level security;
alter table notifications_sent enable row level security;
alter table payments enable row level security;

-- profiler
create policy profiles_read on profiles for select using (true);
create policy profiles_update_own on profiles for update using (id = auth.uid() or public.is_nls_admin());

-- referansedata: alle leser, NLS skriver
create policy events_read on events for select using (true);
create policy events_admin on events for all using (public.is_nls_admin()) with check (public.is_nls_admin());
create policy age_classes_read on age_classes for select using (true);
create policy age_classes_admin on age_classes for all using (public.is_nls_admin()) with check (public.is_nls_admin());
create policy points_tables_read on points_tables for select using (true);
create policy points_tables_admin on points_tables for all using (public.is_nls_admin()) with check (public.is_nls_admin());
create policy ptr_read on points_table_rows for select using (true);
create policy ptr_admin on points_table_rows for all using (public.is_nls_admin()) with check (public.is_nls_admin());
create policy cups_read on cups for select using (true);
create policy cups_admin on cups for all using (public.is_nls_admin()) with check (public.is_nls_admin());
create policy dq_read on dq_codes for select using (true);
create policy dq_admin on dq_codes for all using (public.is_nls_admin()) with check (public.is_nls_admin());
create policy records_read on records for select using (true);
create policy records_admin on records for all using (public.is_nls_admin()) with check (public.is_nls_admin());

-- klubber
create policy clubs_read on clubs for select using (true);
create policy clubs_insert on clubs for insert with check (public.is_nls_admin());
create policy clubs_update on clubs for update using (public.is_club_admin(id));
create policy clubs_delete on clubs for delete using (public.is_nls_admin());

create policy club_members_read on club_members for select
  using (user_id = auth.uid() or public.is_club_leader(club_id));
create policy club_members_write on club_members for all
  using (public.is_club_admin(club_id)) with check (public.is_club_admin(club_id));

-- utøvere: fullt navn kun for dem som forvalter utøveren eller er funksjonærer.
-- Offentlige lister bruker athletes_public, som respekterer valgt navnevisning.
create policy athletes_read on athletes for select
  using (public.can_manage_athlete(id) or public.is_any_official());
create policy athletes_insert on athletes for insert
  with check (public.is_nls_admin() or public.is_club_leader(club_id));
create policy athletes_update on athletes for update using (public.can_manage_athlete(id));
create policy athletes_delete on athletes for delete using (public.is_nls_admin());

create policy guardians_read on guardians for select using (user_id = auth.uid() or public.can_manage_athlete(athlete_id));
create policy guardians_write on guardians for all
  using (public.is_nls_admin() or public.is_club_leader((select club_id from athletes where id = athlete_id)))
  with check (public.is_nls_admin() or public.is_club_leader((select club_id from athletes where id = athlete_id)));

-- stevner
create policy meets_read on meets for select using (status <> 'draft' or public.is_meet_official(id));
create policy meets_insert on meets for insert with check (
  auth.uid() is not null and (public.is_nls_admin() or public.is_club_admin(organizer_club_id)));
create policy meets_update on meets for update using (public.has_meet_role(id, array['organizer']::official_role[]));
create policy meets_delete on meets for delete using (
  public.is_nls_admin() or (status = 'draft' and public.has_meet_role(id, array['organizer']::official_role[])));

create policy meet_officials_read on meet_officials for select using (true);
create policy meet_officials_write on meet_officials for all
  using (public.has_meet_role(meet_id, array['organizer']::official_role[]))
  with check (public.has_meet_role(meet_id, array['organizer']::official_role[]));

create policy meet_events_read on meet_events for select using (public.meet_visible(meet_id));
create policy meet_events_write on meet_events for all
  using (public.has_meet_role(meet_id, array['organizer','secretariat']::official_role[]))
  with check (public.has_meet_role(meet_id, array['organizer','secretariat']::official_role[]));

create policy heats_read on heats for select
  using (public.meet_visible((select meet_id from meet_events where id = meet_event_id)));
create policy heats_write on heats for all
  using (public.has_meet_role((select meet_id from meet_events where id = meet_event_id), array['organizer','secretariat','marshal']::official_role[]))
  with check (public.has_meet_role((select meet_id from meet_events where id = meet_event_id), array['organizer','secretariat','marshal']::official_role[]));

create policy heat_lanes_read on heat_lanes for select
  using (public.meet_visible((select me.meet_id from heats h join meet_events me on me.id = h.meet_event_id where h.id = heat_id)));
create policy heat_lanes_write on heat_lanes for all
  using (public.has_meet_role((select me.meet_id from heats h join meet_events me on me.id = h.meet_event_id where h.id = heat_id), array['organizer','secretariat']::official_role[]))
  with check (public.has_meet_role((select me.meet_id from heats h join meet_events me on me.id = h.meet_event_id where h.id = heat_id), array['organizer','secretariat']::official_role[]));

-- lag og påmelding
create policy teams_read on teams for select using (public.meet_visible(meet_id));
create policy teams_write on teams for all
  using (public.is_club_leader(club_id) or public.has_meet_role(meet_id, array['organizer','secretariat']::official_role[]))
  with check (public.is_club_leader(club_id) or public.has_meet_role(meet_id, array['organizer','secretariat']::official_role[]));

create policy entries_read on entries for select
  using (public.meet_visible((select meet_id from meet_events where id = meet_event_id)));
create policy entries_insert on entries for insert with check (
  public.has_meet_role((select meet_id from meet_events where id = meet_event_id), array['organizer','secretariat']::official_role[])
  or (athlete_id is not null and public.is_club_leader((select club_id from athletes where id = athlete_id)))
  or (team_id is not null and public.is_club_leader((select club_id from teams where id = team_id))));
create policy entries_update on entries for update using (
  public.is_meet_official((select meet_id from meet_events where id = meet_event_id))
  or public.is_club_leader(club_id));
create policy entries_delete on entries for delete using (
  public.has_meet_role((select meet_id from meet_events where id = meet_event_id), array['organizer','secretariat']::official_role[])
  or (public.is_club_leader(club_id) and payment_status in ('unpaid', 'free')
      and (select m.status from meets m join meet_events me on me.meet_id = m.id where me.id = meet_event_id) = 'entries_open'));

create policy team_members_read on team_members for select
  using (public.meet_visible((select meet_id from teams where id = team_id)));
create policy team_members_write on team_members for all
  using (public.is_club_leader((select club_id from teams where id = team_id))
         or public.has_meet_role((select meet_id from teams where id = team_id), array['organizer','secretariat']::official_role[]))
  with check (public.is_club_leader((select club_id from teams where id = team_id))
         or public.has_meet_role((select meet_id from teams where id = team_id), array['organizer','secretariat']::official_role[]));

-- resultater: offentlig lesing går via results_public (barneidrett), funksjonærer leser rått
create policy results_read on results for select using (
  (published and public.meet_visible(meet_id) and public.is_any_official()) or public.is_meet_official(meet_id));
create policy results_insert on results for insert with check (
  public.has_meet_role((select meet_id from meet_events where id = meet_event_id), array['organizer','secretariat','referee']::official_role[]));
create policy results_update on results for update using (
  public.has_meet_role(meet_id, array['organizer','secretariat','referee']::official_role[]));
create policy results_delete on results for delete using (
  status = 'provisional' and public.has_meet_role(meet_id, array['organizer','secretariat']::official_role[])
  or public.is_nls_admin());

-- feed
create or replace function public.post_visible(p_post uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from posts p where p.id = p_post and (
      p.author_id = auth.uid() or public.is_nls_admin()
      or (p.as_club_id is not null and public.is_club_admin(p.as_club_id))
      or (p.hidden_reason is null and (
            p.visibility = 'public'
         or (p.visibility = 'club' and exists (
               select 1 from club_members cm where cm.user_id = auth.uid()
               and cm.club_id = coalesce(p.as_club_id, (select club_id from athletes where id = p.athlete_id))))))))
$$;

create policy posts_read on posts for select using (public.post_visible(id));
create policy posts_insert on posts for insert with check (author_id = auth.uid());
create policy posts_update on posts for update using (
  author_id = auth.uid() or public.is_nls_admin() or (as_club_id is not null and public.is_club_admin(as_club_id)));
create policy posts_delete on posts for delete using (
  author_id = auth.uid() or public.is_nls_admin() or (as_club_id is not null and public.is_club_admin(as_club_id)));

create policy post_images_read on post_images for select using (public.post_visible(post_id));
create policy post_images_write on post_images for all
  using ((select author_id from posts where id = post_id) = auth.uid() or public.is_nls_admin())
  with check ((select author_id from posts where id = post_id) = auth.uid());

create policy photo_tags_read on photo_tags for select
  using (public.post_visible((select post_id from post_images where id = image_id)));
create policy photo_tags_insert on photo_tags for insert
  with check ((select p.author_id from post_images i join posts p on p.id = i.post_id where i.id = image_id) = auth.uid());
create policy photo_tags_delete on photo_tags for delete using (
  (select p.author_id from post_images i join posts p on p.id = i.post_id where i.id = image_id) = auth.uid()
  or public.can_manage_athlete(athlete_id) or public.is_nls_admin());

create policy reactions_read on reactions for select using (public.post_visible(post_id));
create policy reactions_insert on reactions for insert with check (user_id = auth.uid() and public.post_visible(post_id));
create policy reactions_delete on reactions for delete using (user_id = auth.uid());

create policy comments_read on comments for select using (
  public.post_visible(post_id) and (not hidden or author_id = auth.uid() or public.is_nls_admin()));
create policy comments_insert on comments for insert with check (
  author_id = auth.uid() and public.post_visible(post_id)
  and (select comments_enabled from posts where id = post_id));
create policy comments_update on comments for update using (
  public.is_nls_admin() or (select author_id from posts where id = post_id) = auth.uid()
  or public.is_club_admin((select as_club_id from posts where id = post_id)));
create policy comments_delete on comments for delete using (
  author_id = auth.uid() or public.is_nls_admin() or (select author_id from posts where id = post_id) = auth.uid());

create policy follows_own on follows for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy reports_insert on reports for insert with check (auth.uid() is not null and reporter_id = auth.uid());
create policy reports_read on reports for select using (
  reporter_id = auth.uid() or public.is_nls_admin()
  or public.is_club_admin((select as_club_id from posts where id = post_id)));
create policy reports_update on reports for update using (
  public.is_nls_admin() or public.is_club_admin((select as_club_id from posts where id = post_id)));

create policy push_tokens_own on push_tokens for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy payments_read on payments for select using (
  created_by = auth.uid() or public.is_club_leader(club_id)
  or public.has_meet_role(meet_id, array['organizer','secretariat']::official_role[]));

-- funksjoner som ikke skal kalles av klienter
revoke execute on function public.flag_records(uuid) from public, anon, authenticated;
revoke execute on function public.heat_followers(uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
