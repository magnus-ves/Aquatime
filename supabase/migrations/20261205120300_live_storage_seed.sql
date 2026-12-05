-- Sanntid, bildelagring og referansedata

-- ---------------------------------------------------------------- sanntid
-- Offentlige klienter lytter på live_updates (ingen persondata) og henter results_public på nytt.
create table live_updates (
  meet_id uuid primary key references meets on delete cascade,
  meet_event_id uuid,
  heat_id uuid,
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table live_updates enable row level security;
create policy live_updates_read on live_updates for select using (public.meet_visible(meet_id));

create or replace function public.bump_live() returns trigger
language plpgsql security definer set search_path = public as $$
declare mid uuid; meid uuid; hid uuid;
begin
  if tg_table_name = 'results' then
    mid := coalesce(new.meet_id, old.meet_id); meid := coalesce(new.meet_event_id, old.meet_event_id);
    hid := coalesce(new.heat_id, old.heat_id);
  elsif tg_table_name = 'heats' then
    meid := coalesce(new.meet_event_id, old.meet_event_id); hid := coalesce(new.id, old.id);
    select meet_id into mid from meet_events where id = meid;
  else
    mid := coalesce(new.id, old.id);
  end if;
  if mid is null then return null; end if;
  insert into live_updates (meet_id, meet_event_id, heat_id, version, updated_at)
  values (mid, meid, hid, 1, now())
  on conflict (meet_id) do update set meet_event_id = excluded.meet_event_id, heat_id = excluded.heat_id,
    version = live_updates.version + 1, updated_at = now();
  return null;
end $$;
create trigger results_live after insert or update or delete on results
  for each row execute function public.bump_live();
create trigger heats_live after insert or update or delete on heats
  for each row execute function public.bump_live();
create trigger meets_live after update of status on meets
  for each row execute function public.bump_live();

alter publication supabase_realtime add table live_updates, heats, posts;

-- ---------------------------------------------------------------- bilder
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "post images upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "post images delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'post-images' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_nls_admin()));

-- ---------------------------------------------------------------- øvelser (ILS), arbeidsnavn på norsk
insert into events (code, ils_name, name_nb, name_en, discipline, is_team, team_size, measure, distance, sort_order) values
  ('MC50',   '50m Manikin Carry',               '50 m dukkebæring',                '50m Manikin Carry',               'pool', false, null, 'time', 50, 10),
  ('MCF100', '100m Manikin Carry with Fins',    '100 m dukkebæring med finner',    '100m Manikin Carry with Fins',    'pool', false, null, 'time', 100, 20),
  ('RM100',  '100m Rescue Medley',              '100 m kombinert redning',         '100m Rescue Medley',              'pool', false, null, 'time', 100, 30),
  ('MTF100', '100m Manikin Tow with Fins',      '100 m redning med finner',        '100m Manikin Tow with Fins',      'pool', false, null, 'time', 100, 40),
  ('OBS200', '200m Obstacle Swim',              '200 m hinderløp',                 '200m Obstacle Swim',              'pool', false, null, 'time', 200, 50),
  ('SLS200', '200m Super Lifesaver',            '200 m superlivredder',            '200m Super Lifesaver',            'pool', false, null, 'time', 200, 60),
  ('MR4X25', '4x25m Manikin Relay',             '4 × 25 m dukkestafett',           '4x25m Manikin Relay',             'pool', true, 4, 'time', 100, 110),
  ('OR4X50', '4x50m Obstacle Relay',            '4 × 50 m hinderstafett',          '4x50m Obstacle Relay',            'pool', true, 4, 'time', 200, 120),
  ('MDR4X50','4x50m Medley Relay',              '4 × 50 m medleystafett',          '4x50m Medley Relay',              'pool', true, 4, 'time', 200, 130),
  ('PLR4X50','4x50m Pool Lifesaver Relay',      'Livredderstafett',                'Pool Lifesaver Relay',            'pool', true, 4, 'time', 200, 140),
  ('LT',     'Line Throw',                      'Linekast',                        'Line Throw',                      'pool', true, 2, 'time', null, 150),
  ('SERC',   'Simulated Emergency Response Competition', 'Simulert redningssituasjon (SERC)', 'SERC',            'pool', true, 4, 'points', null, 160),
  ('SURF',   'Surf Race',                       'Surf race',                       'Surf Race',                       'beach', false, null, 'place', null, 210),
  ('BOARD',  'Board Race',                      'Board race',                      'Board Race',                      'beach', false, null, 'place', null, 220),
  ('SKI',    'Surf Ski Race',                   'Surfski',                         'Surf Ski Race',                   'beach', false, null, 'place', null, 230),
  ('FLAGS',  'Beach Flags',                     'Beach flags',                     'Beach Flags',                     'beach', false, null, 'place', null, 240),
  ('SPRINT', 'Beach Sprint',                    'Beach sprint',                    'Beach Sprint',                    'beach', false, null, 'place', null, 250),
  ('OCEAN',  'Oceanman / Oceanwoman',           'Oceanman / oceanwoman',           'Oceanman / Oceanwoman',           'beach', false, null, 'place', null, 260),
  ('RTR',    'Rescue Tube Rescue',              'Rescue tube-redning',             'Rescue Tube Rescue',              'beach', true, 4, 'place', null, 310),
  ('BRES',   'Board Rescue',                    'Board-redning',                   'Board Rescue',                    'beach', true, 2, 'place', null, 320),
  ('BRELAY', 'Beach Relay',                     'Beach-stafett',                   'Beach Relay',                     'beach', true, 4, 'place', null, 330),
  ('ORELAY', 'Ocean Relay',                     'Ocean-stafett',                   'Ocean Relay',                     'beach', true, 4, 'place', null, 340);

-- Klasser (arbeidsnavn, avstemmes med NLS). Til og med 10 år er alltid urangert.
insert into age_classes (code, name, min_age, max_age, ranked, sort_order) values
  ('BARN',  'Barn til og med 10 år', 0, 10, false, 10),
  ('U13',   '11–12 år',              11, 12, true, 20),
  ('U15',   '13–14 år',              13, 14, true, 30),
  ('JUN',   'Junior 15–18 år',       15, 18, true, 40),
  ('SEN',   'Senior',                15, 999, true, 50),
  ('MAS',   'Masters 30+',           30, 999, true, 60);

-- Poengtabell for strand (forslag – NLS fastsetter den endelige)
with t as (insert into points_tables (name, is_default) values ('Standard strand (forslag)', true) returning id)
insert into points_table_rows (points_table_id, place, points)
select t.id, p.place, p.points from t, (values (1,20),(2,18),(3,16),(4,14),(5,12),(6,10),(7,8),(8,6),(9,4),(10,2),
  (11,1),(12,1),(13,1),(14,1),(15,1),(16,1)) as p(place, points);

-- DQ-koder (arbeidsliste – erstattes med kodene i ILS Competition Rulebook)
insert into dq_codes (code, discipline, description_nb) values
  ('GEN1', null,    'Tyvstart'),
  ('GEN2', null,    'Fullførte ikke etter reglene'),
  ('GEN3', null,    'Usportslig opptreden'),
  ('GEN4', null,    'Hindret en annen utøver'),
  ('POOL1', 'pool', 'Feil vending eller manglende veggberøring'),
  ('POOL2', 'pool', 'Dukken feil båret eller sluppet'),
  ('POOL3', 'pool', 'Hinder ikke passert riktig'),
  ('POOL4', 'pool', 'Feil veksling i stafett'),
  ('POOL5', 'pool', 'Utstyr brukt feil (finner, rescue tube)'),
  ('BEACH1', 'beach', 'Bøye eller merke ikke rundet riktig'),
  ('BEACH2', 'beach', 'Feil veksling eller vekslingssone'),
  ('BEACH3', 'beach', 'Utstyr mistet eller brukt feil');
