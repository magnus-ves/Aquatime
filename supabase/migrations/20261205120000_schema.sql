-- Livredningsappen – grunnskjema
-- Stevneavvikling (basseng og strand), nasjonal rangering, rekorder, cup, feed.
-- Alle ranglister er beregnede visninger over godkjente resultater.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- typer
create type discipline as enum ('pool', 'beach');
create type measure as enum ('time', 'place', 'points');
create type gender as enum ('F', 'M', 'X');
create type meet_kind as enum ('pool', 'beach', 'combined');
create type meet_status as enum ('draft', 'entries_open', 'entries_closed', 'running', 'locked', 'approved');
create type round_kind as enum ('timed_final', 'heat', 'semi', 'final', 'knockout', 'round_robin');
create type heat_status as enum ('scheduled', 'marshalling', 'running', 'finished', 'official');
create type result_status as enum ('provisional', 'locked', 'approved');
create type result_code as enum ('OK', 'DQ', 'DNS', 'DNF');
create type result_source as enum ('manual', 'quantum', 'lenex', 'csv');
create type payment_status as enum ('unpaid', 'pending', 'paid', 'invoice', 'refunded', 'free');
create type official_role as enum ('organizer', 'secretariat', 'referee', 'marshal');
create type club_role as enum ('club_admin', 'team_leader');
create type name_mode as enum ('full', 'short', 'initials');
create type record_status as enum ('pending', 'approved', 'rejected');
create type post_visibility as enum ('public', 'club', 'hidden');
create type follow_target as enum ('athlete', 'club', 'meet');

-- ---------------------------------------------------------------- personer og klubber
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null default '',
  is_nls_admin boolean not null default false,
  locale text not null default 'nb',
  created_at timestamptz not null default now()
);

create table clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text,
  krets text,
  contact_name text,
  contact_email text,
  lenex_code text,
  nation text not null default 'NOR',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index clubs_name_key on clubs (lower(name));

create table club_members (
  club_id uuid not null references clubs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role club_role not null default 'team_leader',
  primary key (club_id, user_id)
);

create table athletes (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  birth_year int not null check (birth_year between 1900 and 2100),
  birth_date date,
  gender gender not null check (gender in ('F', 'M')),
  club_id uuid references clubs on delete set null,
  license text,
  user_id uuid references auth.users on delete set null,
  name_mode name_mode not null default 'full',
  guardian_consent boolean not null default false, -- foresatte har samtykket (påkrevd under 13 år)
  photo_consent boolean not null default false,    -- kan tagges på bilder
  photo_consent_child boolean not null default false, -- barnets eget samtykke (under 15 år)
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index athletes_club_idx on athletes (club_id);
create index athletes_name_idx on athletes (lower(last_name), lower(first_name));

create table guardians (
  athlete_id uuid not null references athletes on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (athlete_id, user_id)
);

-- ---------------------------------------------------------------- øvelser, klasser, poeng
create table events (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,           -- egen kode, også brukt i Lenex (SWIMSTYLE code)
  ils_name text not null,
  name_nb text not null,
  name_en text not null,
  discipline discipline not null,
  is_team boolean not null default false,
  team_size int,
  measure measure not null,
  distance int,                        -- meter (basseng)
  sort_order int not null default 100,
  active boolean not null default true
);

create table age_classes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  min_age int not null default 0,
  max_age int not null default 999,
  ranked boolean not null default true,  -- false for klasser til og med 10 år
  sort_order int not null default 100,
  check (min_age <= max_age),
  check (max_age > 10 or ranked = false)
);

create table points_tables (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_default boolean not null default false
);
create table points_table_rows (
  points_table_id uuid not null references points_tables on delete cascade,
  place int not null check (place > 0),
  points numeric not null,
  primary key (points_table_id, place)
);

create table cups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  season int not null,
  discipline discipline not null default 'beach',
  best_n int,                          -- null = alle stevner teller
  points_table_id uuid references points_tables,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- stevner
create table meets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  venue text,
  city text,
  nation text not null default 'NOR',
  start_date date not null,
  end_date date not null,
  kind meet_kind not null default 'pool',
  course text not null default 'LCM' check (course in ('SCM', 'LCM', 'OPEN')),
  status meet_status not null default 'draft',
  organizer_club_id uuid references clubs,
  entry_deadline timestamptz,
  entry_fee_ore int not null default 0,     -- startkontingent per start i øre
  team_entry_fee_ore int not null default 0,
  relay_change_deadline timestamptz,
  points_table_id uuid references points_tables,
  cup_id uuid references cups on delete set null,
  is_external boolean not null default false, -- importert fra annet system
  is_demo boolean not null default false,
  approved_by uuid references auth.users,
  approved_at timestamptz,
  locked_at timestamptz,
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index meets_date_idx on meets (start_date desc);

create table meet_officials (
  meet_id uuid not null references meets on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role official_role not null,
  primary key (meet_id, user_id, role)
);

create table meet_events (
  id uuid primary key default gen_random_uuid(),
  meet_id uuid not null references meets on delete cascade,
  event_id uuid not null references events,
  age_class_id uuid references age_classes,
  gender gender not null,
  round round_kind not null default 'timed_final',
  number int not null,                 -- øvelsesnummer i programmet
  session int not null default 1,
  scheduled_at timestamptz,
  lanes int not null default 8,
  advance_count int,                   -- antall videre til neste runde
  parent_id uuid references meet_events on delete set null, -- forrige runde
  lenex_event_id int,
  unique (meet_id, number)
);
create index meet_events_meet_idx on meet_events (meet_id);

create table teams (
  id uuid primary key default gen_random_uuid(),
  meet_id uuid not null references meets on delete cascade,
  club_id uuid not null references clubs,
  name text not null,
  gender gender not null,
  created_at timestamptz not null default now()
);

create table entries (
  id uuid primary key default gen_random_uuid(),
  meet_event_id uuid not null references meet_events on delete cascade,
  athlete_id uuid references athletes on delete cascade,
  team_id uuid references teams on delete cascade,
  club_id uuid references clubs,
  entry_time_cs int,                   -- påmeldingstid i hundredeler
  payment_status payment_status not null default 'unpaid',
  payment_ref text,
  fee_ore int not null default 0,
  checked_in_at timestamptz,
  scratched boolean not null default false,
  created_by uuid references auth.users default auth.uid(),
  created_at timestamptz not null default now(),
  check ((athlete_id is null) <> (team_id is null))
);
create unique index entries_athlete_once on entries (meet_event_id, athlete_id) where athlete_id is not null;
create unique index entries_team_once on entries (meet_event_id, team_id) where team_id is not null;
create index entries_athlete_idx on entries (athlete_id);

create table team_members (
  team_id uuid not null references teams on delete cascade,
  meet_event_id uuid not null references meet_events on delete cascade,
  leg int not null check (leg between 1 and 8),
  athlete_id uuid not null references athletes,
  primary key (team_id, meet_event_id, leg)
);

create table heats (
  id uuid primary key default gen_random_uuid(),
  meet_event_id uuid not null references meet_events on delete cascade,
  number int not null,
  scheduled_at timestamptz,
  status heat_status not null default 'scheduled',
  official_at timestamptz,
  unique (meet_event_id, number)
);

create table heat_lanes (
  heat_id uuid not null references heats on delete cascade,
  entry_id uuid not null references entries on delete cascade,
  lane int not null,                   -- bane (basseng) eller startposisjon (strand)
  primary key (heat_id, entry_id),
  unique (heat_id, lane)
);

create table dq_codes (
  code text primary key,
  discipline discipline,
  description_nb text not null
);

create table results (
  id uuid primary key default gen_random_uuid(),
  meet_id uuid not null references meets on delete cascade,
  meet_event_id uuid not null references meet_events on delete cascade,
  heat_id uuid references heats on delete set null,
  entry_id uuid references entries on delete set null,
  athlete_id uuid references athletes on delete cascade,
  team_id uuid references teams on delete cascade,
  club_id uuid references clubs,
  lane int,
  time_cs int check (time_cs is null or time_cs > 0),
  place int check (place is null or place > 0),       -- plass i heatet / finalen
  judge_points numeric,                                -- SERC
  code result_code not null default 'OK',
  dq_code text references dq_codes,
  splits jsonb not null default '[]',                  -- [{distance, time_cs}]
  status result_status not null default 'provisional',
  source result_source not null default 'manual',
  published boolean not null default true,
  updated_by uuid references auth.users default auth.uid(),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check ((athlete_id is null) <> (team_id is null))
);
create unique index results_entry_once on results (meet_event_id, entry_id) where entry_id is not null;
create index results_athlete_idx on results (athlete_id) where athlete_id is not null;
create index results_meet_idx on results (meet_id);
create index results_status_idx on results (status);

create table records (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events,
  age_class_id uuid not null references age_classes,
  gender gender not null,
  course text not null default 'LCM',
  result_id uuid references results on delete set null,
  athlete_id uuid references athletes,
  club_id uuid references clubs,
  time_cs int not null,
  set_on date,
  status record_status not null default 'pending',
  approved_by uuid references auth.users,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index records_one_pending_per_result on records (result_id, age_class_id) where result_id is not null;

-- ---------------------------------------------------------------- feed
create table posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users on delete cascade default auth.uid(),
  as_club_id uuid references clubs on delete set null,  -- postet på vegne av klubb
  athlete_id uuid references athletes on delete set null, -- utøveren innlegget handler om
  meet_id uuid references meets on delete set null,
  result_id uuid references results on delete set null,
  body text not null default '' check (length(body) <= 4000),
  visibility post_visibility not null default 'public',
  comments_enabled boolean not null default true,
  hidden_reason text,                                     -- satt når innlegget er skjult for gjennomgang
  created_at timestamptz not null default now()
);
create index posts_created_idx on posts (created_at desc);
create index posts_meet_idx on posts (meet_id);

create table post_images (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts on delete cascade,
  storage_path text not null,
  width int,
  height int,
  sort_order int not null default 0
);

create table photo_tags (
  image_id uuid not null references post_images on delete cascade,
  athlete_id uuid not null references athletes on delete cascade,
  primary key (image_id, athlete_id)
);

create table reactions (
  post_id uuid not null references posts on delete cascade,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  kind text not null default 'heia' check (kind in ('heia', 'fire', 'strong', 'clap')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts on delete cascade,
  author_id uuid not null references auth.users on delete cascade default auth.uid(),
  body text not null check (length(body) between 1 and 2000),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table follows (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  target_type follow_target not null,
  target_id uuid not null,
  notify boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users on delete set null default auth.uid(),
  post_id uuid references posts on delete cascade,
  comment_id uuid references comments on delete cascade,
  reason text not null default '',
  kind text not null default 'report' check (kind in ('report', 'remove_me')),
  resolved_at timestamptz,
  resolved_by uuid references auth.users,
  created_at timestamptz not null default now()
);

create table push_tokens (
  token text primary key,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  platform text,
  updated_at timestamptz not null default now()
);

create table notifications_sent (
  heat_id uuid not null references heats on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (heat_id, user_id)
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  meet_id uuid not null references meets on delete cascade,
  club_id uuid references clubs,
  created_by uuid references auth.users default auth.uid(),
  amount_ore int not null,
  method text not null check (method in ('vipps', 'invoice')),
  reference text not null unique,
  status text not null default 'created',
  entry_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
