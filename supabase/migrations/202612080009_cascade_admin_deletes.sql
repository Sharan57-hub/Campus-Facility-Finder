create or replace function public.delete_campus_resource(
  target_campus_id uuid,
  resource_type text,
  target_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_campus(target_campus_id) then
    raise exception 'Campus administrator access is required' using errcode = '42501';
  end if;

  if resource_type = 'buildings' then
    update public.floors
      set map_id = null
    where campus_id = target_campus_id
      and building_id = target_id;

    delete from public.route_edges
    where campus_id = target_campus_id
      and (
        from_node_id in (
          select id from public.route_nodes
          where campus_id = target_campus_id
            and (
              building_id = target_id
              or floor_id in (select id from public.floors where campus_id = target_campus_id and building_id = target_id)
              or map_id in (
                select id from public.campus_maps
                where campus_id = target_campus_id
                  and floor_id in (select id from public.floors where campus_id = target_campus_id and building_id = target_id)
              )
            )
        )
        or to_node_id in (
          select id from public.route_nodes
          where campus_id = target_campus_id
            and (
              building_id = target_id
              or floor_id in (select id from public.floors where campus_id = target_campus_id and building_id = target_id)
              or map_id in (
                select id from public.campus_maps
                where campus_id = target_campus_id
                  and floor_id in (select id from public.floors where campus_id = target_campus_id and building_id = target_id)
              )
            )
        )
      );

    delete from public.route_nodes
    where campus_id = target_campus_id
      and (
        building_id = target_id
        or floor_id in (select id from public.floors where campus_id = target_campus_id and building_id = target_id)
        or map_id in (
          select id from public.campus_maps
          where campus_id = target_campus_id
            and floor_id in (select id from public.floors where campus_id = target_campus_id and building_id = target_id)
        )
      );

    delete from public.map_markers
    where campus_id = target_campus_id
      and (
        building_id = target_id
        or floor_id in (select id from public.floors where campus_id = target_campus_id and building_id = target_id)
        or room_id in (select id from public.rooms where campus_id = target_campus_id and building_id = target_id)
        or facility_id in (select id from public.facilities where campus_id = target_campus_id and building_id = target_id)
        or map_id in (
          select id from public.campus_maps
          where campus_id = target_campus_id
            and floor_id in (select id from public.floors where campus_id = target_campus_id and building_id = target_id)
        )
      );

    delete from public.qr_codes
    where campus_id = target_campus_id
      and (
        building_id = target_id
        or room_id in (select id from public.rooms where campus_id = target_campus_id and building_id = target_id)
        or facility_id in (select id from public.facilities where campus_id = target_campus_id and building_id = target_id)
      );

    delete from public.favourites
    where campus_id = target_campus_id
      and (
        building_id = target_id
        or room_id in (select id from public.rooms where campus_id = target_campus_id and building_id = target_id)
        or facility_id in (select id from public.facilities where campus_id = target_campus_id and building_id = target_id)
      );

    delete from public.facilities
    where campus_id = target_campus_id
      and building_id = target_id;

    delete from public.rooms
    where campus_id = target_campus_id
      and building_id = target_id;

    delete from public.campus_maps
    where campus_id = target_campus_id
      and floor_id in (select id from public.floors where campus_id = target_campus_id and building_id = target_id);

    delete from public.floors
    where campus_id = target_campus_id
      and building_id = target_id;

    delete from public.buildings
    where campus_id = target_campus_id
      and id = target_id;

  elsif resource_type = 'floors' then
    update public.floors
      set map_id = null
    where campus_id = target_campus_id
      and id = target_id;

    delete from public.route_edges
    where campus_id = target_campus_id
      and (
        from_node_id in (
          select id from public.route_nodes
          where campus_id = target_campus_id
            and (
              floor_id = target_id
              or map_id in (select id from public.campus_maps where campus_id = target_campus_id and floor_id = target_id)
            )
        )
        or to_node_id in (
          select id from public.route_nodes
          where campus_id = target_campus_id
            and (
              floor_id = target_id
              or map_id in (select id from public.campus_maps where campus_id = target_campus_id and floor_id = target_id)
            )
        )
      );

    delete from public.route_nodes
    where campus_id = target_campus_id
      and (
        floor_id = target_id
        or map_id in (select id from public.campus_maps where campus_id = target_campus_id and floor_id = target_id)
      );

    delete from public.map_markers
    where campus_id = target_campus_id
      and (
        floor_id = target_id
        or room_id in (select id from public.rooms where campus_id = target_campus_id and floor_id = target_id)
        or facility_id in (select id from public.facilities where campus_id = target_campus_id and floor_id = target_id)
        or map_id in (select id from public.campus_maps where campus_id = target_campus_id and floor_id = target_id)
      );

    delete from public.qr_codes
    where campus_id = target_campus_id
      and (
        room_id in (select id from public.rooms where campus_id = target_campus_id and floor_id = target_id)
        or facility_id in (select id from public.facilities where campus_id = target_campus_id and floor_id = target_id)
      );

    delete from public.favourites
    where campus_id = target_campus_id
      and (
        room_id in (select id from public.rooms where campus_id = target_campus_id and floor_id = target_id)
        or facility_id in (select id from public.facilities where campus_id = target_campus_id and floor_id = target_id)
      );

    delete from public.facilities
    where campus_id = target_campus_id
      and floor_id = target_id;

    delete from public.rooms
    where campus_id = target_campus_id
      and floor_id = target_id;

    delete from public.campus_maps
    where campus_id = target_campus_id
      and floor_id = target_id;

    delete from public.floors
    where campus_id = target_campus_id
      and id = target_id;

  elsif resource_type = 'rooms' then
    update public.facilities
      set room_id = null
    where campus_id = target_campus_id
      and room_id = target_id;

    delete from public.map_markers
    where campus_id = target_campus_id
      and room_id = target_id;

    delete from public.qr_codes
    where campus_id = target_campus_id
      and room_id = target_id;

    delete from public.favourites
    where campus_id = target_campus_id
      and room_id = target_id;

    delete from public.rooms
    where campus_id = target_campus_id
      and id = target_id;

  elsif resource_type = 'facilities' then
    delete from public.map_markers
    where campus_id = target_campus_id
      and facility_id = target_id;

    delete from public.qr_codes
    where campus_id = target_campus_id
      and facility_id = target_id;

    delete from public.favourites
    where campus_id = target_campus_id
      and facility_id = target_id;

    delete from public.facilities
    where campus_id = target_campus_id
      and id = target_id;

  else
    raise exception 'Unsupported resource type: %', resource_type;
  end if;
end;
$$;

revoke all on function public.delete_campus_resource(uuid, text, uuid) from public, anon;
grant execute on function public.delete_campus_resource(uuid, text, uuid) to authenticated;
