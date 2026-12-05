-- Betaling: Vipps (via edge-funksjonen vipps-payment) og faktura til klubb.

-- Betalingsstatus kan endres av funksjonærer, av service-rollen (Vipps) og av betalingsfunksjonene under.
create or replace function public.entries_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare m meets%rowtype; me meet_events%rowtype; a athletes%rowtype; ac age_classes%rowtype;
  trusted boolean := auth.uid() is null or current_setting('livredning.trusted', true) = 'on';
begin
  select * into me from meet_events where id = new.meet_event_id;
  select * into m from meets where id = me.meet_id;
  if new.athlete_id is not null then
    select * into a from athletes where id = new.athlete_id;
    new.club_id := coalesce(new.club_id, a.club_id);
    if tg_op = 'INSERT' then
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
    if not trusted and not public.is_meet_official(m.id) then
      if m.status <> 'entries_open' then raise exception 'Påmeldingen er ikke åpen'; end if;
      if m.entry_deadline is not null and now() > m.entry_deadline then raise exception 'Påmeldingsfristen er ute'; end if;
      new.payment_status := case when new.fee_ore = 0 then 'free'::payment_status else 'unpaid'::payment_status end;
    end if;
  elsif tg_op = 'UPDATE' and not trusted and not public.is_meet_official(m.id) then
    new.payment_status := old.payment_status;
    new.payment_ref := old.payment_ref;
    new.checked_in_at := old.checked_in_at;
    new.fee_ore := old.fee_ore;
    if m.status <> 'entries_open' and (new.entry_time_cs is distinct from old.entry_time_cs or new.scratched is distinct from old.scratched) then
      raise exception 'Påmeldingen er stengt';
    end if;
  end if;
  return new;
end $$;

create or replace function public.request_invoice(p_meet uuid, p_club uuid) returns int
language plpgsql security definer set search_path = public as $$
declare ids uuid[]; total int; ref text;
begin
  if not public.is_club_leader(p_club) then raise exception 'Bare lagleder kan be om faktura'; end if;
  select array_agg(e.id), coalesce(sum(e.fee_ore), 0) into ids, total
  from entries e join meet_events me on me.id = e.meet_event_id
  where me.meet_id = p_meet and e.club_id = p_club and e.payment_status = 'unpaid';
  if ids is null then return 0; end if;
  ref := 'F-' || to_char(now(), 'YYMMDD') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  insert into payments (meet_id, club_id, amount_ore, method, reference, status, entry_ids)
  values (p_meet, p_club, total, 'invoice', ref, 'invoiced', ids);
  perform set_config('livredning.trusted', 'on', true);
  update entries set payment_status = 'invoice', payment_ref = ref where id = any(ids);
  return array_length(ids, 1);
end $$;

-- Arrangøren markerer en faktura som betalt.
create or replace function public.mark_invoice_paid(p_reference text) returns void
language plpgsql security definer set search_path = public as $$
declare p payments%rowtype;
begin
  select * into p from payments where reference = p_reference;
  if not public.has_meet_role(p.meet_id, array['organizer']::official_role[]) then raise exception 'Ingen tilgang'; end if;
  update payments set status = 'paid', updated_at = now() where id = p.id;
  update entries set payment_status = 'paid' where id = any(p.entry_ids);
end $$;
