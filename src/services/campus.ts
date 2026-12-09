import { requireSupabase } from "@/lib/supabase";

export async function listPublicCampuses() {
  const { data, error } = await requireSupabase()
    .from("campuses")
    .select("id,institution_id,name,slug,description,is_public,is_active")
    .eq("is_public", true)
    .eq("is_active", true)
    .order("name");
  if (error) throw error;
  return data;
}

export async function getCampus(campusId: string) {
  const { data, error } = await requireSupabase()
    .from("campuses")
    .select("id,institution_id,name,slug,description,is_public,is_active")
    .eq("id", campusId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function listPublicInstitutions() {
  const { data, error } = await requireSupabase()
    .from("institutions")
    .select("id,name,slug,is_public,is_active")
    .eq("is_public", true)
    .eq("is_active", true)
    .order("name");
  if (error) throw error;
  return data;
}

export async function searchFacilities({
  campusId,
  search,
  category,
  floorId,
  from = 0,
  pageSize = 20,
}: {
  campusId: string;
  search?: string;
  category?: string;
  floorId?: string;
  from?: number;
  pageSize?: number;
}) {
  const client = requireSupabase();
  let query = client
    .from("facilities")
    .select(
      "id,name,category,description,availability,building_id,floor_id,room_id,campus_id,institution_id",
      { count: "exact" },
    )
    .eq("campus_id", campusId)
    .eq("is_public", true)
    .order("name")
    .range(from, from + pageSize - 1);

  if (search?.trim()) {
    const escaped = search.trim().replace(/[%_,]/g, " ");
    query = query.or(`name.ilike.%${escaped}%,description.ilike.%${escaped}%`);
  }
  if (category && category !== "All") query = query.eq("category", category);
  if (floorId) query = query.eq("floor_id", floorId);

  const { data, error, count } = await query;
  if (error) throw error;

  const buildingIds = [...new Set(data.flatMap((item) => (item.building_id ? [item.building_id] : [])))];
  const floorIds = [...new Set(data.flatMap((item) => (item.floor_id ? [item.floor_id] : [])))];
  const roomIds = [...new Set(data.flatMap((item) => (item.room_id ? [item.room_id] : [])))];

  const [buildingsRes, floorsRes, roomsRes] = await Promise.all([
    buildingIds.length
      ? client.from("buildings").select("id,name,code").in("id", buildingIds)
      : Promise.resolve({ data: [], error: null }),
    floorIds.length
      ? client.from("floors").select("id,name,level").in("id", floorIds)
      : Promise.resolve({ data: [], error: null }),
    roomIds.length
      ? client.from("rooms").select("id,name,code,department").in("id", roomIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (buildingsRes.error) throw buildingsRes.error;
  if (floorsRes.error) throw floorsRes.error;
  if (roomsRes.error) throw roomsRes.error;

  const buildingMap = new Map((buildingsRes.data ?? []).map((item) => [item.id, item]));
  const floorMap = new Map((floorsRes.data ?? []).map((item) => [item.id, item]));
  const roomMap = new Map((roomsRes.data ?? []).map((item) => [item.id, item]));

  const items = data.map((facility) => ({
    ...facility,
    building: facility.building_id ? buildingMap.get(facility.building_id) ?? null : null,
    floor: facility.floor_id ? floorMap.get(facility.floor_id) ?? null : null,
    room: facility.room_id ? roomMap.get(facility.room_id) ?? null : null,
  }));

  return { items, count: count ?? 0 };
}

export async function searchRooms({
  campusId,
  search,
  floorId,
  limit = 12,
}: {
  campusId: string;
  search?: string;
  floorId?: string;
  limit?: number;
}) {
  const client = requireSupabase();
  let query = client
    .from("rooms")
    .select("id,name,code,department,building_id,floor_id")
    .eq("campus_id", campusId)
    .eq("is_public", true)
    .order("code")
    .limit(limit);

  if (search?.trim()) {
    const escaped = search.trim().replace(/[%_,]/g, " ");
    query = query.or(`name.ilike.%${escaped}%,code.ilike.%${escaped}%,department.ilike.%${escaped}%`);
  }
  if (floorId) query = query.eq("floor_id", floorId);

  const { data, error } = await query;
  if (error) throw error;

  const buildingIds = [...new Set(data.map((item) => item.building_id))];
  const floorIds = [...new Set(data.map((item) => item.floor_id))];

  const [buildingsRes, floorsRes] = await Promise.all([
    buildingIds.length
      ? client.from("buildings").select("id,name,code").in("id", buildingIds)
      : Promise.resolve({ data: [], error: null }),
    floorIds.length
      ? client.from("floors").select("id,name,level").in("id", floorIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (buildingsRes.error) throw buildingsRes.error;
  if (floorsRes.error) throw floorsRes.error;

  const buildingMap = new Map((buildingsRes.data ?? []).map((item) => [item.id, item]));
  const floorMap = new Map((floorsRes.data ?? []).map((item) => [item.id, item]));

  return data.map((room) => ({
    ...room,
    building: buildingMap.get(room.building_id) ?? null,
    floor: floorMap.get(room.floor_id) ?? null,
  }));
}

export async function listCampusBuildings(campusId: string) {
  const client = requireSupabase();
  const [{ data: buildings, error: buildingsError }, { data: floors, error: floorsError }, { data: rooms, error: roomsError }] =
    await Promise.all([
      client
        .from("buildings")
        .select("id,name,code,description,address")
        .eq("campus_id", campusId)
        .eq("is_public", true)
        .order("name"),
      client
        .from("floors")
        .select("id,building_id")
        .eq("campus_id", campusId),
      client
        .from("rooms")
        .select("id,building_id")
        .eq("campus_id", campusId)
        .eq("is_public", true),
    ]);

  if (buildingsError) throw buildingsError;
  if (floorsError) throw floorsError;
  if (roomsError) throw roomsError;

  const floorCounts = new Map<string, number>();
  for (const floor of floors) {
    floorCounts.set(floor.building_id, (floorCounts.get(floor.building_id) ?? 0) + 1);
  }
  const roomCounts = new Map<string, number>();
  for (const room of rooms) {
    roomCounts.set(room.building_id, (roomCounts.get(room.building_id) ?? 0) + 1);
  }

  return buildings.map((building) => ({
    ...building,
    floorCount: floorCounts.get(building.id) ?? 0,
    roomCount: roomCounts.get(building.id) ?? 0,
  }));
}

export async function getBuildingDetails(buildingId: string) {
  const client = requireSupabase();
  const [
    { data: building, error: buildingError },
    { data: floors, error: floorsError },
    { data: rooms, error: roomsError },
  ] = await Promise.all([
    client
      .from("buildings")
      .select("id,name,code,description,address,campus_id,institution_id")
      .eq("id", buildingId)
      .maybeSingle(),
    client
      .from("floors")
      .select("id,name,level,building_id,campus_id,institution_id")
      .eq("building_id", buildingId)
      .order("level"),
    client
      .from("rooms")
      .select("id,name,code,department,floor_id")
      .eq("building_id", buildingId)
      .eq("is_public", true)
      .order("code"),
  ]);
  if (buildingError) throw buildingError;
  if (floorsError) throw floorsError;
  if (roomsError) throw roomsError;
  return { building, floors, rooms };
}

export async function getCampusMap(campusId: string, floorId?: string) {
  let query = requireSupabase()
    .from("campus_maps")
    .select("*")
    .eq("campus_id", campusId)
    .eq("is_published", true)
    .order("updated_at", { ascending: false })
    .order("created_at", { ascending: false });
  query = floorId ? query.eq("floor_id", floorId) : query.is("floor_id", null);
  const { data, error } = await query.limit(1).maybeSingle();
  if (error) throw error;
  if (data || floorId) return data;

  const { data: fallback, error: fallbackError } = await requireSupabase()
    .from("campus_maps")
    .select("*")
    .eq("campus_id", campusId)
    .eq("is_published", true)
    .order("updated_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (fallbackError) throw fallbackError;
  return fallback;
}

export async function listMapMarkers(mapId: string) {
  const { data, error } = await requireSupabase()
    .from("map_markers")
    .select("id,map_id,label,x,y,marker_type,building_id,floor_id,room_id,facility_id,campus_id,institution_id,created_at,updated_at")
    .eq("map_id", mapId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function listMapNodes(mapId: string) {
  const { data, error } = await requireSupabase()
    .from("route_nodes")
    .select("id,map_id,label,node_type,x,y,building_id,floor_id,marker_id,campus_id,institution_id,created_at,updated_at")
    .eq("map_id", mapId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function getMapImageUrl(imagePath: string) {
  const { data, error } = await requireSupabase()
    .storage.from("campus-maps")
    .createSignedUrl(imagePath, 60 * 15);
  if (error) throw error;
  return data.signedUrl;
}
