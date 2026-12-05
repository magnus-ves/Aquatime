-- Herding etter Supabase-rådgiveren.
-- Triggerfunksjoner skal aldri kalles via API.
do $$
declare f text;
begin
  foreach f in array array['bump_live()', 'entries_fill()', 'meet_add_creator()', 'meet_status_guard()', 'photo_tags_guard()',
    'posts_guard()', 'protect_profile_admin()', 'reports_hide()', 'results_fill()', 'team_members_guard()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- Endrings-RPC-er krever innlogging (de sjekker rolle selv i tillegg).
do $$
declare f text;
begin
  foreach f in array array[
    'add_club_member(uuid, text, club_role)', 'add_meet_official(uuid, text, official_role)', 'approve_meet(uuid)',
    'check_in(uuid, boolean)', 'club_member_list(uuid)', 'create_external_meet(text, date, text, text, text, meet_kind)',
    'decide_record(uuid, boolean)', 'import_meet_data(uuid, jsonb)', 'link_athlete_user(uuid, text, text)', 'lock_meet(uuid)',
    'unlock_meet(uuid)', 'make_nls_admin(text, boolean)', 'mark_invoice_paid(text)', 'meet_official_list(uuid)',
    'request_invoice(uuid, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

alter function public.athlete_display_name(text, text, name_mode) set search_path = public;
alter function public.age_in_year(int, date) set search_path = public;

-- Bare edge-funksjonen (service role) bruker denne tabellen.
create policy notifications_sent_none on notifications_sent for select using (false);

-- Merk: athletes_public, results_public, result_places og rankable_results er bevisst SECURITY DEFINER-visninger.
-- De er den eneste offentlige veien til navn og resultater, og maskerer navn etter utøverens valg og skjuler
-- plassering for barn til og med 10 år. Råtabellene er stengt for publikum med RLS.
