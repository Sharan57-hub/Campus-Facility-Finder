create or replace function public.has_campus_membership(target_campus_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campuses c
    join public.institution_members m
      on m.institution_id = c.institution_id
     and (m.campus_id is null or m.campus_id = c.id)
    where c.id = target_campus_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function public.can_access_campus(target_campus_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campuses c
    join public.institutions i on i.id = c.institution_id
    where c.id = target_campus_id
      and c.is_active
      and (
        public.has_campus_membership(c.id)
        or (c.is_public and i.is_public and i.is_active)
      )
  );
$$;

create or replace function public.can_manage_campus(target_campus_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campuses c
    join public.institution_members m
      on m.institution_id = c.institution_id
     and (m.campus_id is null or m.campus_id = c.id)
    where c.id = target_campus_id
      and m.user_id = (select auth.uid())
      and m.role = 'campus_admin'
      and m.status = 'active'
  );
$$;

create or replace function public.can_manage_institution(target_institution_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.institution_members m
    where m.institution_id = target_institution_id
      and m.campus_id is null
      and m.user_id = (select auth.uid())
      and m.role = 'campus_admin'
      and m.status = 'active'
  );
$$;

revoke all on function public.has_campus_membership(uuid) from public;
revoke all on function public.can_access_campus(uuid) from public;
revoke all on function public.can_manage_campus(uuid) from public;
revoke all on function public.can_manage_institution(uuid) from public;
grant execute on function public.has_campus_membership(uuid) to anon, authenticated;
grant execute on function public.can_access_campus(uuid) to anon, authenticated;
grant execute on function public.can_manage_campus(uuid) to authenticated;
grant execute on function public.can_manage_institution(uuid) to authenticated;

create or replace function public.publish_campus_map(target_map_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_map public.campus_maps%rowtype;
begin
  select * into target_map
  from public.campus_maps
  where id = target_map_id;

  if not found then
    raise exception 'Campus map not found or unavailable';
  end if;
  if not public.can_manage_campus(target_map.campus_id) then
    raise exception 'Campus administrator access is required' using errcode = '42501';
  end if;
  if target_map.image_path is null then
    raise exception 'Upload a map image before publishing';
  end if;

  update public.campus_maps
  set is_published = false
  where campus_id = target_map.campus_id
    and floor_id is not distinct from target_map.floor_id
    and id <> target_map.id;

  update public.campus_maps
  set is_public = true, is_published = true
  where id = target_map.id;
end;
$$;

revoke all on function public.publish_campus_map(uuid) from public, anon;
grant execute on function public.publish_campus_map(uuid) to authenticated;

alter table public.institutions enable row level security;
alter table public.campuses enable row level security;
alter table public.profiles enable row level security;
alter table public.institution_members enable row level security;
alter table public.buildings enable row level security;
alter table public.floors enable row level security;
alter table public.rooms enable row level security;
alter table public.campus_maps enable row level security;
alter table public.facilities enable row level security;
alter table public.map_markers enable row level security;
alter table public.route_nodes enable row level security;
alter table public.route_edges enable row level security;
alter table public.favourites enable row level security;
alter table public.feedback enable row level security;
alter table public.announcements enable row level security;
alter table public.qr_codes enable row level security;

create policy institutions_public_or_admin_read on public.institutions
  for select to anon, authenticated
  using (
    (is_public and is_active)
    or public.can_manage_institution(id)
  );
create policy institutions_admin_update on public.institutions
  for update to authenticated
  using (public.can_manage_institution(id))
  with check (public.can_manage_institution(id));

create policy campuses_accessible_read on public.campuses
  for select to anon, authenticated
  using (public.can_access_campus(id));
create policy campuses_admin_insert on public.campuses
  for insert to authenticated
  with check (public.can_manage_institution(institution_id));
create policy campuses_admin_update on public.campuses
  for update to authenticated
  using (public.can_manage_campus(id))
  with check (public.can_manage_campus(id));
create policy campuses_admin_delete on public.campuses
  for delete to authenticated
  using (public.can_manage_campus(id));

create policy profiles_self_read on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_admin_read on public.profiles
  for select to authenticated
  using (
    exists (
      select 1
      from public.institution_members own_membership
      join public.institution_members target_membership
        on target_membership.institution_id = own_membership.institution_id
      where own_membership.user_id = (select auth.uid())
        and own_membership.role = 'campus_admin'
        and own_membership.status = 'active'
        and (own_membership.campus_id is null or own_membership.campus_id = target_membership.campus_id)
        and target_membership.user_id = profiles.id
        and target_membership.status = 'active'
    )
  );
create policy profiles_self_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy memberships_self_or_admin_read on public.institution_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.can_manage_institution(institution_id)
    or (campus_id is not null and public.can_manage_campus(campus_id))
  );
create policy memberships_admin_insert_other_user on public.institution_members
  for insert to authenticated
  with check (
    user_id <> (select auth.uid())
    and (
      (campus_id is null and public.can_manage_institution(institution_id))
      or (campus_id is not null and public.can_manage_campus(campus_id))
    )
  );
create policy memberships_admin_update_other_user on public.institution_members
  for update to authenticated
  using (
    user_id <> (select auth.uid())
    and (
      (campus_id is null and public.can_manage_institution(institution_id))
      or (campus_id is not null and public.can_manage_campus(campus_id))
    )
  )
  with check (
    user_id <> (select auth.uid())
    and (
      (campus_id is null and public.can_manage_institution(institution_id))
      or (campus_id is not null and public.can_manage_campus(campus_id))
    )
  );
create policy memberships_admin_delete_other_user on public.institution_members
  for delete to authenticated
  using (
    user_id <> (select auth.uid())
    and (
      (campus_id is null and public.can_manage_institution(institution_id))
      or (campus_id is not null and public.can_manage_campus(campus_id))
    )
  );

create policy buildings_accessible_read on public.buildings
  for select to anon, authenticated
  using (public.can_access_campus(campus_id) and (is_public or public.can_manage_campus(campus_id)));
create policy buildings_admin_insert on public.buildings
  for insert to authenticated with check (public.can_manage_campus(campus_id));
create policy buildings_admin_update on public.buildings
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy buildings_admin_delete on public.buildings
  for delete to authenticated using (public.can_manage_campus(campus_id));

create policy floors_accessible_read on public.floors
  for select to anon, authenticated
  using (
    public.can_access_campus(campus_id)
    and (exists (
      select 1 from public.buildings b
      where b.id = floors.building_id and b.is_public
    ) or public.can_manage_campus(campus_id))
  );
create policy floors_admin_insert on public.floors
  for insert to authenticated with check (public.can_manage_campus(campus_id));
create policy floors_admin_update on public.floors
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy floors_admin_delete on public.floors
  for delete to authenticated using (public.can_manage_campus(campus_id));

create policy rooms_accessible_read on public.rooms
  for select to anon, authenticated
  using (
    public.can_access_campus(campus_id)
    and (is_public or public.can_manage_campus(campus_id))
  );
create policy rooms_admin_insert on public.rooms
  for insert to authenticated with check (public.can_manage_campus(campus_id));
create policy rooms_admin_update on public.rooms
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy rooms_admin_delete on public.rooms
  for delete to authenticated using (public.can_manage_campus(campus_id));

create policy maps_accessible_read on public.campus_maps
  for select to anon, authenticated
  using (
    public.can_access_campus(campus_id)
    and ((is_public and is_published) or public.can_manage_campus(campus_id))
  );
create policy maps_admin_insert on public.campus_maps
  for insert to authenticated with check (public.can_manage_campus(campus_id));
create policy maps_admin_update on public.campus_maps
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy maps_admin_delete on public.campus_maps
  for delete to authenticated using (public.can_manage_campus(campus_id));

create policy facilities_accessible_read on public.facilities
  for select to anon, authenticated
  using (
    public.can_access_campus(campus_id)
    and (is_public or public.can_manage_campus(campus_id))
  );
create policy facilities_admin_insert on public.facilities
  for insert to authenticated with check (public.can_manage_campus(campus_id));
create policy facilities_admin_update on public.facilities
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy facilities_admin_delete on public.facilities
  for delete to authenticated using (public.can_manage_campus(campus_id));

create policy markers_accessible_read on public.map_markers
  for select to anon, authenticated
  using (
    public.can_access_campus(campus_id)
    and exists (
      select 1 from public.campus_maps m
      where m.id = map_markers.map_id
        and ((m.is_public and m.is_published) or public.can_manage_campus(campus_id))
    )
  );
create policy markers_admin_insert on public.map_markers
  for insert to authenticated with check (public.can_manage_campus(campus_id));
create policy markers_admin_update on public.map_markers
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy markers_admin_delete on public.map_markers
  for delete to authenticated using (public.can_manage_campus(campus_id));

create policy route_nodes_accessible_read on public.route_nodes
  for select to anon, authenticated
  using (
    public.can_access_campus(campus_id)
    and exists (
      select 1 from public.campus_maps m
      where m.id = route_nodes.map_id
        and ((m.is_public and m.is_published) or public.can_manage_campus(campus_id))
    )
  );
create policy route_nodes_admin_insert on public.route_nodes
  for insert to authenticated with check (public.can_manage_campus(campus_id));
create policy route_nodes_admin_update on public.route_nodes
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy route_nodes_admin_delete on public.route_nodes
  for delete to authenticated using (public.can_manage_campus(campus_id));

create policy route_edges_accessible_read on public.route_edges
  for select to anon, authenticated
  using (
    public.can_access_campus(campus_id)
    and (
      public.can_manage_campus(campus_id)
      or (
        exists (
          select 1
          from public.route_nodes source_node
          join public.campus_maps source_map
            on source_map.id = source_node.map_id
           and source_map.campus_id = source_node.campus_id
          where source_node.id = route_edges.from_node_id
            and source_map.is_public and source_map.is_published
        )
        and exists (
          select 1
          from public.route_nodes destination_node
          join public.campus_maps destination_map
            on destination_map.id = destination_node.map_id
           and destination_map.campus_id = destination_node.campus_id
          where destination_node.id = route_edges.to_node_id
            and destination_map.is_public and destination_map.is_published
        )
      )
    )
  );
create policy route_edges_admin_insert on public.route_edges
  for insert to authenticated with check (public.can_manage_campus(campus_id));
create policy route_edges_admin_update on public.route_edges
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy route_edges_admin_delete on public.route_edges
  for delete to authenticated using (public.can_manage_campus(campus_id));

create policy favourites_owner_read on public.favourites
  for select to authenticated using (user_id = (select auth.uid()));
create policy favourites_owner_insert on public.favourites
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.has_campus_membership(campus_id)
  );
create policy favourites_owner_delete on public.favourites
  for delete to authenticated using (user_id = (select auth.uid()));

create policy feedback_owner_or_admin_read on public.feedback
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.can_manage_campus(campus_id)
  );
create policy feedback_public_insert on public.feedback
  for insert to anon, authenticated
  with check (
    (user_id is null and public.can_access_campus(campus_id))
    or (user_id = (select auth.uid()) and public.can_access_campus(campus_id))
  );
create policy feedback_admin_update on public.feedback
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));

create policy announcements_public_read on public.announcements
  for select to anon, authenticated
  using (
    public.can_access_campus(campus_id)
    and (
      (is_public and published_at is not null and published_at <= now()
        and (expires_at is null or expires_at > now()))
      or public.can_manage_campus(campus_id)
    )
  );
create policy announcements_admin_insert on public.announcements
  for insert to authenticated with check (
    public.can_manage_campus(campus_id) and author_id = (select auth.uid())
  );
create policy announcements_admin_update on public.announcements
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy announcements_admin_delete on public.announcements
  for delete to authenticated using (public.can_manage_campus(campus_id));

create policy qr_public_or_admin_read on public.qr_codes
  for select to anon, authenticated
  using (
    is_active
    and public.can_access_campus(campus_id)
    and (
      public.can_manage_campus(campus_id)
      or exists (select 1 from public.buildings b where b.id = qr_codes.building_id and b.is_public)
      or exists (select 1 from public.rooms r where r.id = qr_codes.room_id and r.is_public)
      or exists (select 1 from public.facilities f where f.id = qr_codes.facility_id and f.is_public)
    )
  );
create policy qr_admin_insert on public.qr_codes
  for insert to authenticated with check (public.can_manage_campus(campus_id));
create policy qr_admin_update on public.qr_codes
  for update to authenticated using (public.can_manage_campus(campus_id))
  with check (public.can_manage_campus(campus_id));
create policy qr_admin_delete on public.qr_codes
  for delete to authenticated using (public.can_manage_campus(campus_id));

grant usage on schema public to anon, authenticated;
grant select on public.institutions, public.campuses, public.buildings, public.floors,
  public.rooms, public.campus_maps, public.facilities, public.map_markers,
  public.route_nodes, public.route_edges, public.announcements, public.qr_codes
  to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.institution_members,
  public.favourites, public.feedback to authenticated;
grant insert, update, delete on public.campuses, public.buildings, public.floors,
  public.rooms, public.campus_maps, public.facilities, public.map_markers,
  public.route_nodes, public.route_edges, public.announcements, public.qr_codes
  to authenticated;
