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
  from = 0,
  pageSize = 20,
}: {
  campusId: string;
  search?: string;
  category?: string;
  from?: number;
  pageSize?: number;
}) {
  let query = requireSupabase()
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

  const { data, error, count } = await query;
  if (error) throw error;
  return { items: data, count: count ?? 0 };
}

export async function getBuildingDetails(buildingId: string) {
  const client = requireSupabase();
  const [{ data: building, error: buildingError }, { data: floors, error: floorsError }] =
    await Promise.all([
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
    ]);
  if (buildingError) throw buildingError;
  if (floorsError) throw floorsError;
  return { building, floors };
}

export async function getCampusMap(campusId: string, floorId?: string) {
  let query = requireSupabase()
    .from("campus_maps")
    .select("*")
    .eq("campus_id", campusId)
    .eq("is_published", true)
    .order("created_at", { ascending: false });
  query = floorId ? query.eq("floor_id", floorId) : query.is("floor_id", null);
  const { data, error } = await query.limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

export async function listMapMarkers(mapId: string) {
  const { data, error } = await requireSupabase()
    .from("map_markers")
    .select("id,map_id,label,x,y,marker_type,building_id,floor_id,room_id,facility_id,campus_id,institution_id")
    .eq("map_id", mapId)
    .order("label");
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
