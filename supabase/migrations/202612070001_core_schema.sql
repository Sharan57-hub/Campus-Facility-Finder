create extension if not exists pgcrypto with schema extensions;

create type public.member_role as enum ('student', 'faculty', 'campus_admin');
create type public.member_status as enum ('pending', 'active', 'suspended');
create type public.map_type as enum ('outdoor', 'floor');
create type public.feedback_status as enum ('pending', 'in_progress', 'resolved');

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  is_public boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete restrict,
  name text not null check (length(btrim(name)) between 2 and 160),
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  is_public boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, institution_id),
  unique (institution_id, slug)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (length(display_name) <= 120),
  avatar_path text,
  preferred_accessible_routes boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.institution_members (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete restrict,
  campus_id uuid,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null,
  status public.member_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, institution_id)
    references public.campuses(id, institution_id) on delete restrict,
  unique (id, institution_id, campus_id)
);

create unique index institution_members_institution_wide_unique
  on public.institution_members (institution_id, user_id)
  where campus_id is null;
create unique index institution_members_campus_unique
  on public.institution_members (institution_id, campus_id, user_id)
  where campus_id is not null;
create index institution_members_user_active_idx
  on public.institution_members (user_id, status, institution_id);
create index institution_members_campus_role_idx
  on public.institution_members (campus_id, role, status);

create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 160),
  code text,
  description text,
  address text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, institution_id)
    references public.campuses(id, institution_id) on delete restrict,
  unique (id, campus_id, institution_id),
  unique (campus_id, code)
);

create index buildings_campus_name_idx on public.buildings (campus_id, name);

create table public.floors (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  building_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  level integer not null,
  map_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (building_id, campus_id, institution_id)
    references public.buildings(id, campus_id, institution_id) on delete restrict,
  unique (id, campus_id, institution_id),
  unique (id, building_id, campus_id, institution_id),
  unique (building_id, level),
  unique (building_id, name)
);

create index floors_campus_building_level_idx on public.floors (campus_id, building_id, level);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  building_id uuid not null,
  floor_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 160),
  code text not null check (length(btrim(code)) between 1 and 80),
  department text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (building_id, campus_id, institution_id)
    references public.buildings(id, campus_id, institution_id) on delete restrict,
  foreign key (floor_id, building_id, campus_id, institution_id)
    references public.floors(id, building_id, campus_id, institution_id) on delete restrict,
  unique (id, campus_id, institution_id),
  unique (floor_id, code)
);

create index rooms_campus_building_floor_idx on public.rooms (campus_id, building_id, floor_id);
create index rooms_name_search_idx on public.rooms using gin (to_tsvector('simple', name || ' ' || code));

create table public.campus_maps (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  floor_id uuid,
  name text not null check (length(btrim(name)) between 1 and 160),
  map_type public.map_type not null,
  image_path text,
  image_width integer check (image_width is null or image_width > 0),
  image_height integer check (image_height is null or image_height > 0),
  is_public boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, institution_id)
    references public.campuses(id, institution_id) on delete restrict,
  foreign key (floor_id, campus_id, institution_id)
    references public.floors(id, campus_id, institution_id) on delete restrict,
  unique (id, campus_id, institution_id),
  check (
    (map_type = 'outdoor' and floor_id is null)
    or (map_type = 'floor' and floor_id is not null)
  ),
  check ((image_width is null) = (image_height is null))
);

create index campus_maps_campus_published_idx
  on public.campus_maps (campus_id, is_published, map_type);

alter table public.floors
  add constraint floors_map_campus_fk
  foreign key (map_id, campus_id, institution_id)
  references public.campus_maps(id, campus_id, institution_id) on delete restrict;

create table public.facilities (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  building_id uuid,
  floor_id uuid,
  room_id uuid,
  name text not null check (length(btrim(name)) between 1 and 160),
  category text not null check (length(btrim(category)) between 1 and 80),
  description text,
  opening_hours jsonb,
  availability text not null default 'open'
    check (availability in ('open', 'closed', 'appointment', 'timetable')),
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, institution_id)
    references public.campuses(id, institution_id) on delete restrict,
  foreign key (building_id, campus_id, institution_id)
    references public.buildings(id, campus_id, institution_id) on delete restrict,
  foreign key (floor_id, campus_id, institution_id)
    references public.floors(id, campus_id, institution_id) on delete restrict,
  foreign key (room_id, campus_id, institution_id)
    references public.rooms(id, campus_id, institution_id) on delete restrict,
  check (room_id is null or floor_id is not null),
  check (floor_id is null or building_id is not null),
  unique (id, campus_id, institution_id)
);

create index facilities_campus_category_name_idx
  on public.facilities (campus_id, category, name);
create index facilities_public_search_idx
  on public.facilities using gin (to_tsvector('simple', name || ' ' || coalesce(description, '')));

create table public.map_markers (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  map_id uuid not null,
  building_id uuid,
  floor_id uuid,
  room_id uuid,
  facility_id uuid,
  label text not null check (length(btrim(label)) between 1 and 160),
  x double precision not null check (x between 0 and 1),
  y double precision not null check (y between 0 and 1),
  marker_type text not null default 'facility',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (map_id, campus_id, institution_id)
    references public.campus_maps(id, campus_id, institution_id) on delete restrict,
  foreign key (building_id, campus_id, institution_id)
    references public.buildings(id, campus_id, institution_id) on delete restrict,
  foreign key (floor_id, campus_id, institution_id)
    references public.floors(id, campus_id, institution_id) on delete restrict,
  foreign key (room_id, campus_id, institution_id)
    references public.rooms(id, campus_id, institution_id) on delete restrict,
  foreign key (facility_id, campus_id, institution_id)
    references public.facilities(id, campus_id, institution_id) on delete restrict,
  check (num_nonnulls(building_id, floor_id, room_id, facility_id) = 1),
  unique (id, campus_id, institution_id)
);

create index map_markers_map_idx on public.map_markers (map_id);

create table public.route_nodes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  map_id uuid not null,
  building_id uuid,
  floor_id uuid,
  marker_id uuid,
  label text,
  node_type text not null check (node_type in ('entrance', 'junction', 'room', 'elevator', 'stairs', 'other')),
  x double precision not null check (x between 0 and 1),
  y double precision not null check (y between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (map_id, campus_id, institution_id)
    references public.campus_maps(id, campus_id, institution_id) on delete restrict,
  foreign key (building_id, campus_id, institution_id)
    references public.buildings(id, campus_id, institution_id) on delete restrict,
  foreign key (floor_id, campus_id, institution_id)
    references public.floors(id, campus_id, institution_id) on delete restrict,
  foreign key (marker_id, campus_id, institution_id)
    references public.map_markers(id, campus_id, institution_id) on delete set null,
  unique (id, campus_id, institution_id)
);

create index route_nodes_campus_map_idx on public.route_nodes (campus_id, map_id);

create table public.route_edges (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  from_node_id uuid not null,
  to_node_id uuid not null,
  distance_m double precision not null check (distance_m > 0),
  is_accessible boolean not null default true,
  connection_type text not null default 'walkway'
    check (connection_type in ('walkway', 'stairs', 'elevator', 'ramp', 'door', 'other')),
  is_bidirectional boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (from_node_id, campus_id, institution_id)
    references public.route_nodes(id, campus_id, institution_id) on delete restrict,
  foreign key (to_node_id, campus_id, institution_id)
    references public.route_nodes(id, campus_id, institution_id) on delete restrict,
  check (from_node_id <> to_node_id),
  unique (from_node_id, to_node_id)
);

create index route_edges_campus_from_idx on public.route_edges (campus_id, from_node_id);
create index route_edges_campus_to_idx on public.route_edges (campus_id, to_node_id);

create table public.favourites (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  building_id uuid,
  room_id uuid,
  facility_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, institution_id)
    references public.campuses(id, institution_id) on delete restrict,
  foreign key (building_id, campus_id, institution_id)
    references public.buildings(id, campus_id, institution_id) on delete restrict,
  foreign key (room_id, campus_id, institution_id)
    references public.rooms(id, campus_id, institution_id) on delete restrict,
  foreign key (facility_id, campus_id, institution_id)
    references public.facilities(id, campus_id, institution_id) on delete restrict,
  check (num_nonnulls(building_id, room_id, facility_id) = 1)
);

create unique index favourites_user_building_unique on public.favourites (user_id, building_id) where building_id is not null;
create unique index favourites_user_room_unique on public.favourites (user_id, room_id) where room_id is not null;
create unique index favourites_user_facility_unique on public.favourites (user_id, facility_id) where facility_id is not null;
create index favourites_user_campus_idx on public.favourites (user_id, campus_id);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  user_id uuid references auth.users(id) on delete set null,
  category text not null check (category in ('map', 'facility', 'accessibility', 'general')),
  subject text not null check (length(btrim(subject)) between 3 and 120),
  message text not null check (length(btrim(message)) between 10 and 4000),
  status public.feedback_status not null default 'pending',
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, institution_id)
    references public.campuses(id, institution_id) on delete restrict
);

create index feedback_campus_status_created_idx
  on public.feedback (campus_id, status, created_at desc);
create index feedback_owner_created_idx on public.feedback (user_id, created_at desc);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  author_id uuid not null references auth.users(id) on delete restrict,
  title text not null check (length(btrim(title)) between 3 and 180),
  body text not null check (length(btrim(body)) between 1 and 8000),
  published_at timestamptz,
  expires_at timestamptz,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, institution_id)
    references public.campuses(id, institution_id) on delete restrict,
  check (expires_at is null or published_at is null or expires_at > published_at)
);

create index announcements_campus_published_idx
  on public.announcements (campus_id, published_at desc)
  where is_public and published_at is not null;

create table public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  campus_id uuid not null,
  building_id uuid,
  room_id uuid,
  facility_id uuid,
  token uuid not null unique default gen_random_uuid(),
  label text not null check (length(btrim(label)) between 1 and 160),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (campus_id, institution_id)
    references public.campuses(id, institution_id) on delete restrict,
  foreign key (building_id, campus_id, institution_id)
    references public.buildings(id, campus_id, institution_id) on delete restrict,
  foreign key (room_id, campus_id, institution_id)
    references public.rooms(id, campus_id, institution_id) on delete restrict,
  foreign key (facility_id, campus_id, institution_id)
    references public.facilities(id, campus_id, institution_id) on delete restrict,
  check (num_nonnulls(building_id, room_id, facility_id) = 1)
);

create index qr_codes_campus_active_idx on public.qr_codes (campus_id, is_active);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), ''), 120)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'institutions', 'campuses', 'profiles', 'institution_members', 'buildings',
    'floors', 'rooms', 'campus_maps', 'facilities', 'map_markers', 'route_nodes',
    'route_edges', 'favourites', 'feedback', 'announcements', 'qr_codes'
  ]
  loop
    execute format(
      'create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      table_name,
      table_name
    );
  end loop;
end;
$$;
