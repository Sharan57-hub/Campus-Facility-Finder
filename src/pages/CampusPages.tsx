import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowUpDown, Building2, DoorOpen, Heart, Layers, MapPin, Navigation, Search, X } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, EmptyState, ErrorState, FormField, LoadingState, PageTitle, StatusBadge } from "@/components/ui";
import { MapCanvas, type MapMarkerView } from "@/components/MapCanvas";
import {
  computeRouteMetrics,
  describeRouteSteps,
  findDefaultStartNodeId,
  resolveDestinationNodeId,
  type GraphNode,
} from "@/features/navigation/findRoute";
import {
  buildLocationChoices,
  buildNetworkEdges,
  computeCampusRoute,
} from "@/features/navigation/planCampusRoute";
import { requireSupabase } from "@/lib/supabase";
import {
  getBuildingDetails,
  getCampus,
  getCampusMap,
  getMapImageUrl,
  listCampusBuildings,
  listMapMarkers,
  searchFacilities,
  searchRooms,
} from "@/services/campus";
import type { RouteEdge } from "@/types/database";

const feedbackSchema = z.object({
  category: z.enum(["map", "facility", "accessibility", "general"]),
  subject: z.string().min(3).max(120),
  message: z.string().min(10).max(4000),
});

export function CampusDashboardPage({ mode = "student" }: { mode?: "student" | "faculty" }) {
  const { campusId = "" } = useParams();
  const campusQuery = useQuery({ queryKey: ["campus", campusId], queryFn: () => getCampus(campusId) });
  const facilitiesQuery = useQuery({
    queryKey: ["facility-count", campusId],
    queryFn: async () => {
      const { count, error } = await requireSupabase()
        .from("facilities")
        .select("id", { count: "exact", head: true })
        .eq("campus_id", campusId)
        .eq("is_public", true);
      if (error) throw error;
      return count ?? 0;
    },
    enabled: Boolean(campusId),
  });
  const announcementsQuery = useQuery({
    queryKey: ["announcements", campusId],
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from("announcements")
        .select("id,title,body,published_at,expires_at")
        .eq("campus_id", campusId)
        .eq("is_public", true)
        .not("published_at", "is", null)
        .order("published_at", { ascending: false })
        .limit(3);
      if (error) throw error;
      return data;
    },
    enabled: Boolean(campusId),
  });

  if (campusQuery.isLoading) return <LoadingState />;
  if (campusQuery.error) return <ErrorState error={campusQuery.error} />;
  if (!campusQuery.data) return <EmptyState title="Campus not found" description="This campus may be private or unavailable." />;
  return (
    <>
      <PageTitle title={`Good morning`} description={`Find your next class, explore ${campusQuery.data.name}, or pick up where you left off.`} />
      <Card className="finder-panel">
        <p className="eyebrow">REVA UNIVERSITY</p>
        <h2>Where are you headed?</h2>
        <CampusSearch campusId={campusId} mode={mode} />
      </Card>
      <div className="quick-links">
          {[
            { label: "Classrooms", category: "Academic" },
            { label: "Libraries", category: "Library" },
            { label: "Labs", category: "Academic" },
            { label: "Dining", category: "Dining" },
            { label: "Health", category: "Health" },
            { label: "Parking", category: "Parking" },
          ].map((item) => (
            <Link className="quick-link" key={item.label} to={`/app/${campusId}/${mode}/facilities?category=${encodeURIComponent(item.category)}`}>
              <span className="icon-tile"><MapPin size={17} /></span><strong>{item.label}</strong>
          </Link>
        ))}
      </div>
      <div className="dashboard-columns">
        <CampusMapPanel campusId={campusId} mode={mode} />
        <Card>
          <div className="section-heading compact"><h2>Campus essentials</h2><span className="muted">{facilitiesQuery.data ?? "—"} facilities</span></div>
          <div className="stack-list">
            {announcementsQuery.isLoading && <LoadingState label="Loading announcements…" />}
            {announcementsQuery.error && <ErrorState error={announcementsQuery.error} />}
            {announcementsQuery.data?.map((announcement) => (
              <article className="list-row" key={announcement.id}>
                <strong>{announcement.title}</strong><p>{announcement.body}</p>
              </article>
            ))}
            {!announcementsQuery.isLoading && !announcementsQuery.data?.length && (
              <p className="muted">No current announcements.</p>
            )}
          </div>
          <Button to={`/app/${campusId}/${mode}/announcements`} variant="secondary">All announcements</Button>
        </Card>
      </div>
      <Card className="recent-panel">
        <div className="section-heading compact"><h2>Recently viewed</h2><Link to={`/app/${campusId}/${mode}/facilities`}>Search facilities</Link></div>
        <p className="muted">Recent browsing history is not saved until a dedicated history feature is enabled.</p>
      </Card>
      <p className="form-note">{mode === "faculty" ? "Faculty workspace" : "Student workspace"} · Campus access is enforced by your account membership.</p>
    </>
  );
}

function CampusSearch({ campusId, mode }: { campusId: string; mode: "student" | "faculty" }) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  return (
    <form className="inline-search" onSubmit={(event) => {
      event.preventDefault();
      navigate(`/app/${campusId}/${mode}/facilities?q=${encodeURIComponent(query)}`);
    }}>
      <Search size={16} aria-hidden="true" />
      <input aria-label="Search a building, facility, or room" onChange={(event) => setQuery(event.target.value)} placeholder="Search a building, facility, or room" value={query} />
      <Button type="submit">Search</Button>
    </form>
  );
}

function CampusMapPanel({ campusId, mode }: { campusId: string; mode: "student" | "faculty" }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["campus-map", campusId],
    queryFn: async () => {
      const map = await getCampusMap(campusId);
      if (!map?.image_path) return { map, imageUrl: null, markers: [] };
      const [imageUrl, markers] = await Promise.all([
        getMapImageUrl(map.image_path),
        listMapMarkers(map.id),
      ]);
      return { map, imageUrl, markers };
    },
    enabled: Boolean(campusId),
  });
  return (
    <Card>
      <div className="section-heading compact"><h2>Campus map</h2><Button to={`/app/${campusId}/${mode}/map`} variant="secondary">Open full map</Button></div>
      {isLoading && <LoadingState label="Loading published campus map…" />}
      {error && <ErrorState error={error} />}
      {!isLoading && !error && !data?.imageUrl && <EmptyState title="Map unavailable" description="A campus administrator has not published a map for this campus." />}
      {data?.imageUrl && (
        <MapCanvas
          imageHeight={data.map?.image_height}
          imageUrl={data.imageUrl}
          imageWidth={data.map?.image_width}
          markers={data.markers}
        />
      )}
    </Card>
  );
}

export function FacilitySearchPage({ visitor = false, mode = "student" }: { visitor?: boolean; mode?: "student" | "faculty" }) {
  const { campusId = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const campusBase = visitor ? `/campus/${campusId}` : `/app/${campusId}/${mode}`;
  const urlQuery = searchParams.get("q") ?? "";
  const urlCategory = searchParams.get("category") ?? "All";
  const floorId = searchParams.get("floor") ?? "";
  const [query, setQuery] = useState(urlQuery);
  const [category, setCategory] = useState(urlCategory);
  const [page, setPage] = useState(0);

  useEffect(() => {
    setQuery(urlQuery);
    setCategory(urlCategory);
    setPage(0);
  }, [urlQuery, urlCategory, floorId]);

  const queryResult = useQuery({
    queryKey: ["facility-search", campusId, urlQuery, category, floorId, page],
    queryFn: () => searchFacilities({
      campusId,
      search: urlQuery,
      category,
      floorId: floorId || undefined,
      from: page * 20,
      pageSize: 20,
    }),
    enabled: Boolean(campusId),
  });
  const roomsQuery = useQuery({
    queryKey: ["room-search", campusId, urlQuery, floorId, category],
    queryFn: () => searchRooms({
      campusId,
      search: urlQuery,
      floorId: floorId || undefined,
    }),
    enabled: Boolean(campusId) && (Boolean(urlQuery.trim()) || Boolean(floorId) || category === "All" || category === "Academic"),
  });
  const categories = ["All", "Academic", "Library", "Dining", "Sports", "Health", "Parking"];
  const hasFilters = Boolean(urlQuery.trim() || category !== "All" || floorId);

  function applySearch(nextQuery: string, nextCategory: string, nextFloor = floorId) {
    const next = new URLSearchParams();
    if (nextQuery.trim()) next.set("q", nextQuery.trim());
    if (nextCategory && nextCategory !== "All") next.set("category", nextCategory);
    if (nextFloor) next.set("floor", nextFloor);
    setSearchParams(next);
    setPage(0);
  }

  return (
    <>
      <PageTitle
        eyebrow="REVA UNIVERSITY"
        title="Search facilities & rooms"
        description="Find a place by facility name, room number, building, floor, or category."
      />
      <Card>
        <form className="search-panel" onSubmit={(event) => { event.preventDefault(); applySearch(query, category); }}>
          <div className="inline-search"><Search size={16} /><input aria-label="Search facilities or room numbers" placeholder="Search by facility name, room number (e.g. E-204), or department" onChange={(event) => setQuery(event.target.value)} value={query} /><Button type="submit">Search</Button></div>
          <div className="filter-row">
            <label className="sr-only" htmlFor="facility-category">Category</label>
            <select id="facility-category" onChange={(event) => { const nextCat = event.target.value; setCategory(nextCat); applySearch(query, nextCat); }} value={category}>
              {categories.map((item) => <option key={item} value={item}>{item === "All" ? "All categories" : item}</option>)}
            </select>
            {hasFilters && (
              <Button variant="secondary" onClick={() => { setCategory("All"); setQuery(""); applySearch("", "All", ""); }}>
                Clear filters
              </Button>
            )}
          </div>
        </form>
      </Card>
      {roomsQuery.data && roomsQuery.data.length > 0 && (
        <>
          <div className="section-heading result-heading"><h2>Matching rooms ({roomsQuery.data.length})</h2><span className="muted">Sorted by room number</span></div>
          <div className="result-grid">
            {roomsQuery.data.map((room) => (
              <Card className="facility-card" key={room.id}>
                <div className="section-heading compact">
                  <span className="room-badge room-badge-accent"><DoorOpen size={14} /> Room {room.code}</span>
                  <span className="category-badge">{room.department ?? "Room"}</span>
                </div>
                <h3>{room.name}</h3>
                <div className="meta-chips">
                  {room.building && (
                    <span className="meta-chip"><Building2 size={13} /> {room.building.name}{room.building.code ? ` (${room.building.code})` : ""}</span>
                  )}
                  {room.floor && (
                    <span className="meta-chip"><Layers size={13} /> {room.floor.name}</span>
                  )}
                </div>
                <div className="card-actions">
                  <Button to={`${campusBase}/buildings/${room.building_id}`} variant="secondary">Building & floors</Button>
                  <Button to={`${campusBase}/directions?destination=${room.building_id}`}>Get directions</Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
      {queryResult.isLoading && <LoadingState label="Searching campus facilities…" />}
      {queryResult.error && <ErrorState error={queryResult.error} />}
      {queryResult.data && (
        <>
          <div className="section-heading result-heading"><h2>{queryResult.data.count} facilities found</h2><span className="muted">Sorted by name</span></div>
          {!queryResult.data.items.length ? (
            <EmptyState
              title="No facilities found"
              description={
                hasFilters
                  ? "Try another search term or clear your filters."
                  : "No public facilities are published for this campus yet. Run migration 202612080007_seed_reva_campus_data.sql or add facilities from the Admin workspace."
              }
            />
          ) : (
            <div className="result-grid">
              {queryResult.data.items.map((facility) => (
                <Card className="facility-card" key={facility.id}>
                  <div className="section-heading compact">
                    <span className="category-badge">{facility.category}</span>
                    <StatusBadge>{facility.availability}</StatusBadge>
                  </div>
                  {facility.room && (
                    <span className="room-badge"><DoorOpen size={14} /> Room {facility.room.code}</span>
                  )}
                  <h3>{facility.name}</h3>
                  <p className="muted">{facility.description ?? "Campus facility"}</p>
                  <div className="meta-chips">
                    {facility.building && (
                      <span className="meta-chip"><Building2 size={13} /> {facility.building.name}{facility.building.code ? ` (${facility.building.code})` : ""}</span>
                    )}
                    {facility.floor && (
                      <span className="meta-chip"><Layers size={13} /> {facility.floor.name}</span>
                    )}
                    {facility.room && (
                      <span className="meta-chip"><DoorOpen size={13} /> {facility.room.name}</span>
                    )}
                  </div>
                  <div className="card-actions">
                    {facility.building_id
                      ? <Button to={`${campusBase}/buildings/${facility.building_id}`} variant="secondary">Building details</Button>
                      : <Button to={`${campusBase}/map`} variant="secondary">View on map</Button>}
                    <Button to={`${campusBase}/directions?destination=${facility.id}`}>Get directions</Button>
                    {!visitor && <FavouriteButton campusId={campusId} facilityId={facility.id} institutionId={facility.institution_id} />}
                  </div>
                </Card>
              ))}
            </div>
          )}
          {queryResult.data.count > 20 && (
            <div className="pagination">
              <Button disabled={page === 0} variant="secondary" onClick={() => setPage((value) => value - 1)}>Previous</Button>
              <span>Page {page + 1}</span>
              <Button disabled={(page + 1) * 20 >= queryResult.data.count} variant="secondary" onClick={() => setPage((value) => value + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

export function BuildingsDirectoryPage({ mode = "student" }: { mode?: "student" | "faculty" }) {
  const { campusId = "" } = useParams();
  const campusBase = `/app/${campusId}/${mode}`;
  const query = useQuery({
    queryKey: ["campus-buildings", campusId],
    queryFn: () => listCampusBuildings(campusId),
    enabled: Boolean(campusId),
  });
  return (
    <>
      <PageTitle
        eyebrow="REVA UNIVERSITY"
        title="Buildings & floors"
        description="Browse campus buildings to view floor directories and room numbers."
      />
      {query.isLoading && <LoadingState label="Loading campus buildings…" />}
      {query.error && <ErrorState error={query.error} />}
      {!query.isLoading && !query.error && !query.data?.length && (
        <EmptyState title="No buildings published" description="A campus administrator has not published buildings for this campus yet." />
      )}
      {!!query.data?.length && (
        <div className="result-grid">
          {query.data.map((building) => (
            <Card className="facility-card" key={building.id}>
              <div className="section-heading compact">
                <span className="icon-tile"><Building2 size={17} /></span>
                {building.code && <span className="room-badge">{building.code}</span>}
              </div>
              <h3>{building.name}</h3>
              <p className="muted">{building.description ?? building.address ?? "Campus building"}</p>
              <div className="meta-chips">
                <span className="meta-chip"><Layers size={13} /> {building.floorCount} floors</span>
                <span className="meta-chip"><DoorOpen size={13} /> {building.roomCount} rooms</span>
              </div>
              <div className="card-actions">
                <Button to={`${campusBase}/buildings/${building.id}`}>Floors & rooms</Button>
                <Button to={`${campusBase}/directions?destination=${building.id}`} variant="secondary">Get directions</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function FavouriteButton({ campusId, institutionId, facilityId }: { campusId: string; institutionId: string; facilityId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [errorText, setErrorText] = useState("");
  const mutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to save favourites.");
      const { error } = await requireSupabase().from("favourites").insert({
        user_id: user.id,
        institution_id: institutionId,
        campus_id: campusId,
        facility_id: facilityId,
        building_id: null,
        room_id: null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setErrorText("");
      void queryClient.invalidateQueries({ queryKey: ["favourites", user?.id] });
    },
    onError: (error) => setErrorText(error instanceof Error ? error.message : "Could not save this favourite."),
  });
  return (
    <span>
      <Button aria-label="Save to favourites" disabled={mutation.isPending} variant="secondary" onClick={() => mutation.mutate()}>
        <Heart size={16} />{user ? "Save" : "Sign in to save"}
      </Button>
      {errorText && <span className="field-error">{errorText}</span>}
    </span>
  );
}

export function BuildingDetailsPage({ visitor = false, mode = "student" }: { visitor?: boolean; mode?: "student" | "faculty" }) {
  const { campusId = "", buildingId = "" } = useParams();
  const campusBase = visitor ? `/campus/${campusId}` : `/app/${campusId}/${mode}`;
  const query = useQuery({ queryKey: ["building", buildingId], queryFn: () => getBuildingDetails(buildingId), enabled: Boolean(buildingId) });
  if (query.isLoading) return <LoadingState label="Loading building details…" />;
  if (query.error) return <ErrorState error={query.error} />;
  if (!query.data?.building) return <EmptyState title="Building not found" description="This building is unavailable or not public." />;
  const { building, floors, rooms } = query.data;
  const roomsByFloor = new Map<string, typeof rooms>();
  for (const room of rooms) {
    const list = roomsByFloor.get(room.floor_id) ?? [];
    list.push(room);
    roomsByFloor.set(room.floor_id, list);
  }
  return (
    <>
      <PageTitle eyebrow={building.code ?? "BUILDING"} title={building.name} description={building.description ?? "Building details, floors, and room directory."} actions={<Button to={`${campusBase}/directions?destination=${building.id}`}>Get directions</Button>} />
      <div className="dashboard-columns">
        <Card><p className="eyebrow">BUILDING OVERVIEW</p><h2>{building.name}</h2><p>{building.address ?? "Reva University campus location"}</p><Button to={`${campusBase}/map`} variant="secondary">View on map</Button></Card>
        <Card>
          <h2>Floors & rooms</h2>
          {floors.length ? floors.map((floor) => {
            const floorRooms = roomsByFloor.get(floor.id) ?? [];
            return (
              <div className="floor-section" key={floor.id}>
                <div className="floor-header">
                  <div>
                    <strong>{floor.name}</strong>
                  </div>
                  <Link className="text-link" to={`${campusBase}/facilities?floor=${floor.id}`}>Browse facilities</Link>
                </div>
                {floorRooms.length ? (
                  <div className="room-chip-grid">
                    {floorRooms.map((room) => (
                      <div className="room-chip-card" key={room.id}>
                        <span className="room-badge">{room.code}</span>
                        <strong>{room.name}</strong>
                        {room.department && <small>{room.department}</small>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="muted">No public rooms listed on this floor.</p>
                )}
              </div>
            );
          }) : <p className="muted">No public floors are listed for this building.</p>}
        </Card>
      </div>
      {visitor && <p className="form-note">Visitor view shows only information published for public access.</p>}
    </>
  );
}

export function CampusMapPage({ editor = false }: { editor?: boolean }) {
  const { campusId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const requestedDestination = searchParams.get("destination") ?? "";
  const [startId, setStartId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [landmarkQuery, setLandmarkQuery] = useState("");
  const [route, setRoute] = useState<GraphNode[]>([]);
  const [routeSource, setRouteSource] = useState<"graph" | "analysis" | null>(null);
  const [planningRoute, setPlanningRoute] = useState(false);
  const [routeError, setRouteError] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: ["campus-map", campusId],
    queryFn: async () => {
      const map = await getCampusMap(campusId);
      if (!map?.image_path) return { map, imageUrl: null, markers: [] };
      const [imageUrl, markers] = await Promise.all([getMapImageUrl(map.image_path), listMapMarkers(map.id)]);
      return { map, imageUrl, markers };
    },
    enabled: Boolean(campusId),
  });
  const graphQuery = useQuery({
    queryKey: ["route-graph", campusId],
    queryFn: async () => {
      const client = requireSupabase();
      const [
        { data: nodes, error: nodesError },
        { data: edges, error: edgesError },
        { data: buildings, error: buildingsError },
        { data: facilities, error: facilitiesError },
      ] = await Promise.all([
        client.from("route_nodes").select("*").eq("campus_id", campusId),
        client.from("route_edges").select("*").eq("campus_id", campusId),
        client.from("buildings").select("id,name,code").eq("campus_id", campusId).eq("is_public", true).order("name"),
        client.from("facilities").select("id,name,building_id").eq("campus_id", campusId).eq("is_public", true).order("name"),
      ]);
      if (nodesError) throw nodesError;
      if (edgesError) throw edgesError;
      if (buildingsError) throw buildingsError;
      if (facilitiesError) throw facilitiesError;
      return {
        nodes: nodes as GraphNode[],
        edges: edges as RouteEdge[],
        buildings,
        facilities,
      };
    },
    enabled: Boolean(campusId) && !editor,
  });
  const queryClient = useQueryClient();
  const [savedMessage, setSavedMessage] = useState("");
  const saveMarker = useMutation({
    mutationFn: async (point: { x: number; y: number }) => {
      if (!data?.map) throw new Error("No published map is available.");
      const client = requireSupabase();
      const { data: campus, error: campusError } = await client.from("campuses").select("institution_id").eq("id", campusId).single();
      if (campusError) throw campusError;
      const { error } = await client.from("map_markers").insert({
        campus_id: campusId,
        institution_id: campus.institution_id,
        map_id: data.map.id,
        label: `Marker ${data.markers.length + 1}`,
        x: Math.min(1, Math.max(0, point.x)),
        y: Math.min(1, Math.max(0, point.y)),
        marker_type: "facility",
        building_id: null,
        floor_id: data.map.floor_id,
        room_id: null,
        facility_id: null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setSavedMessage("Map marker saved.");
      void queryClient.invalidateQueries({ queryKey: ["campus-map", campusId] });
    },
    onError: (saveError) => setSavedMessage(saveError instanceof Error ? saveError.message : "Could not save marker."),
  });

  const locationChoices = useMemo(
    () =>
      buildLocationChoices(
        graphQuery.data?.nodes ?? [],
        graphQuery.data?.buildings ?? [],
        data?.markers ?? [],
      ),
    [data?.markers, graphQuery.data?.buildings, graphQuery.data?.nodes],
  );

  const networkEdges = useMemo(
    () => buildNetworkEdges(graphQuery.data?.nodes ?? [], graphQuery.data?.edges ?? []),
    [graphQuery.data?.edges, graphQuery.data?.nodes],
  );

  const filteredChoices = useMemo(() => {
    const term = landmarkQuery.trim().toLowerCase();
    if (!term) return locationChoices;
    return locationChoices.filter((choice) =>
      (choice.label ?? choice.node_type).toLowerCase().includes(term),
    );
  }, [landmarkQuery, locationChoices]);

  const highlightedMarkerId = useMemo(() => {
    const destNode = locationChoices.find((choice) => choice.id === destinationId);
    if (!destNode || !data?.markers.length) return undefined;
    const match = destNode.building_id
      ? data.markers.find((marker) => marker.building_id === destNode.building_id)
      : data.markers.find((marker) => Math.hypot(marker.x - destNode.x, marker.y - destNode.y) < 0.02);
    return match?.id;
  }, [data?.markers, destinationId, locationChoices]);

  async function planDirections(chosenStartId: string, chosenDestinationId: string, onlyAccessible = accessibleOnly) {
    if (!graphQuery.data || !chosenStartId || !chosenDestinationId) return;
    setRouteError("");
    setPlanningRoute(true);
    try {
      const result = await computeCampusRoute({
        nodes: graphQuery.data.nodes,
        edges: graphQuery.data.edges,
        buildings: graphQuery.data.buildings,
        markers: data?.markers ?? [],
        locationChoices,
        imageUrl: data?.imageUrl,
        startId: chosenStartId,
        destinationId: chosenDestinationId,
        accessibleOnly: onlyAccessible,
      });
      setRoute(result.route);
      setRouteSource(result.source);
    } catch (err) {
      setRoute([]);
      setRouteSource(null);
      setRouteError(err instanceof Error ? err.message : "Could not calculate directions.");
    } finally {
      setPlanningRoute(false);
    }
  }

  useEffect(() => {
    if (editor || !graphQuery.data || !locationChoices.length) return;
    const defaultStart = findDefaultStartNodeId(locationChoices);
    if (!startId && defaultStart) {
      setStartId(defaultStart);
    }
    if (requestedDestination) {
      const resolvedDest = resolveDestinationNodeId(requestedDestination, locationChoices, {
        markers: data?.markers,
        buildings: graphQuery.data.buildings,
        facilities: graphQuery.data.facilities,
      });
      if (resolvedDest && resolvedDest !== destinationId) {
        setDestinationId(resolvedDest);
        const activeStart = startId || defaultStart;
        if (activeStart) {
          void planDirections(activeStart, resolvedDest, accessibleOnly);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, graphQuery.data, locationChoices, requestedDestination]);

  function handleMarkerDestination(marker: MapMarkerView) {
    if (!locationChoices.length) return;
    const targetNodeId = resolveDestinationNodeId(marker.building_id ?? marker.label, locationChoices, {
      markers: data?.markers,
      buildings: graphQuery.data?.buildings,
      facilities: graphQuery.data?.facilities,
    });
    const fallbackNode =
      targetNodeId ||
      locationChoices.reduce<GraphNode | null>((closest, item) => {
        const dist = Math.hypot(item.x - marker.x, item.y - marker.y);
        if (!closest) return item;
        return dist < Math.hypot(closest.x - marker.x, closest.y - marker.y) ? item : closest;
      }, null)?.id ||
      "";
    if (!fallbackNode) return;
    setDestinationId(fallbackNode);
    const activeStart = startId || findDefaultStartNodeId(locationChoices);
    if (activeStart) {
      if (!startId) setStartId(activeStart);
      void planDirections(activeStart, fallbackNode, accessibleOnly);
    }
  }

  const routeMetrics = useMemo(
    () => computeRouteMetrics(route, graphQuery.data?.edges ?? []),
    [graphQuery.data?.edges, route],
  );
  const routeSteps = useMemo(
    () => describeRouteSteps(route, graphQuery.data?.edges ?? []),
    [graphQuery.data?.edges, route],
  );

  if (isLoading) return <LoadingState label="Loading published campus map…" />;
  if (error) return <ErrorState error={error} />;
  if (!data?.imageUrl) return <EmptyState title="Campus map unavailable" description="A campus administrator must upload and publish a map before it can be viewed." />;
  return (
    <>
      <PageTitle eyebrow="REVA UNIVERSITY" title={editor ? "Map management" : "Explore campus"} description={editor ? "Select the published map and manage location markers." : "Search blocks, click any marker on the map, or trace turn-by-turn walking directions."} />
      {editor ? (
        <Card>
          <div className="map-toolbar">
            <p className="muted">{data.map?.name}</p>
            <p className="form-note">Click the map to add a marker. Marker association and deletion can be managed from the marker list.</p>
            {savedMessage && <p className="alert alert-success" role="status">{savedMessage}</p>}
          </div>
          <MapCanvas
            imageHeight={data.map?.image_height}
            imageUrl={data.imageUrl}
            imageWidth={data.map?.image_width}
            markers={data.markers}
            onMapClick={(point) => saveMarker.mutate(point)}
            tall
          />
          <MarkerList campusId={campusId} markers={data.markers} />
        </Card>
      ) : (
        <div className="map-explorer-layout">
          <Card className="map-explorer-panel">
            <div className="section-heading compact">
              <h2><Navigation size={18} aria-hidden="true" /> Directions &amp; search</h2>
              {route.length > 0 && (
                <button
                  aria-label="Clear active route"
                  className="icon-clear-btn"
                  onClick={() => {
                    setRoute([]);
                    setRouteSource(null);
                    setRouteError("");
                  }}
                  type="button"
                >
                  <X size={15} aria-hidden="true" /> Clear
                </button>
              )}
            </div>

            <div className="map-search-box">
              <Search size={16} aria-hidden="true" />
              <input
                aria-label="Filter campus blocks and facilities"
                onChange={(event) => setLandmarkQuery(event.target.value)}
                placeholder="Search a block or facility…"
                value={landmarkQuery}
              />
            </div>

            <form
              className="explorer-route-form"
              onSubmit={(event) => {
                event.preventDefault();
                void planDirections(startId, destinationId, accessibleOnly);
              }}
            >
              <FormField label="Start (A)">
                <select onChange={(event) => setStartId(event.target.value)} required value={startId}>
                  <option value="">Choose starting point</option>
                  {locationChoices.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.label ?? node.node_type}
                    </option>
                  ))}
                </select>
              </FormField>

              <div className="swap-row">
                <button
                  aria-label="Swap start and destination"
                  className="swap-btn"
                  disabled={!startId && !destinationId}
                  onClick={() => {
                    const prevStart = startId;
                    const prevDest = destinationId;
                    setStartId(prevDest);
                    setDestinationId(prevStart);
                    if (prevDest && prevStart) {
                      void planDirections(prevDest, prevStart, accessibleOnly);
                    }
                  }}
                  type="button"
                >
                  <ArrowUpDown size={14} aria-hidden="true" /> Swap
                </button>
              </div>

              <FormField label="Destination (B)">
                <select onChange={(event) => setDestinationId(event.target.value)} required value={destinationId}>
                  <option value="">Choose destination block</option>
                  {locationChoices.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.label ?? node.node_type}
                    </option>
                  ))}
                </select>
              </FormField>

              <label className="checkbox-field">
                <input
                  checked={accessibleOnly}
                  onChange={(event) => setAccessibleOnly(event.target.checked)}
                  type="checkbox"
                />
                Accessible route only
              </label>

              <Button disabled={planningRoute || !startId || !destinationId} type="submit">
                {planningRoute ? "Finding route…" : "Show directions"}
              </Button>
            </form>

            {routeError && <ErrorState error={routeError} />}

            {route.length > 0 && (
              <div className="route-steps-card">
                <div className="route-summary">
                  <StatusBadge>
                    {routeSource === "analysis" ? "Map path analysis" : "Campus walkway network"}
                  </StatusBadge>
                  <span className="meta-chip">{routeMetrics.totalMeters} m</span>
                  <span className="meta-chip">{routeMetrics.estimatedMinutes} min walk</span>
                </div>
                <ol className="route-steps">
                  {routeSteps.map((step, index) => (
                    <li key={`${step.nodeId}-${index}`}>
                      {index + 1}. {step.instruction}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {filteredChoices.length > 0 && (
              <div className="quick-landmarks">
                <span className="eyebrow">Quick route destinations</span>
                <div className="chip-row">
                  {filteredChoices.slice(0, 10).map((choice) => (
                    <button
                      className={destinationId === choice.id ? "chip-btn active" : "chip-btn"}
                      key={choice.id}
                      onClick={() => {
                        setDestinationId(choice.id);
                        const activeStart = startId || findDefaultStartNodeId(locationChoices);
                        if (activeStart) {
                          if (!startId) setStartId(activeStart);
                          void planDirections(activeStart, choice.id, accessibleOnly);
                        }
                      }}
                      type="button"
                    >
                      {choice.label ?? choice.node_type}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card className="map-stage-card">
            <div className="map-toolbar">
              <p className="muted">
                <strong>{data.map?.name}</strong> — Click any pin to set destination, or use controls to zoom &amp; toggle paths.
              </p>
            </div>
            <MapCanvas
              highlightedNodeId={highlightedMarkerId}
              imageHeight={data.map?.image_height}
              imageUrl={data.imageUrl}
              imageWidth={data.map?.image_width}
              markers={data.markers}
              networkEdges={networkEdges}
              onSelectDestination={handleMarkerDestination}
              route={route}
              tall
            />
          </Card>
        </div>
      )}
      <Card><h2>Map legend</h2><div className="legend-row"><span>Academic</span><span>Library</span><span>Dining</span><span>Sports</span><span>Health</span><span>Parking</span><span>Entrance</span><span>Walking path</span></div></Card>
    </>
  );
}

function MarkerList({ campusId, markers }: { campusId: string; markers: { id: string; label: string; map_id: string }[] }) {
  const queryClient = useQueryClient();
  const [errorText, setErrorText] = useState("");
  const remove = useMutation({
    mutationFn: async (markerId: string) => {
      const { error } = await requireSupabase().from("map_markers").delete().eq("id", markerId);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["campus-map", campusId] }),
    onError: (error) => setErrorText(error instanceof Error ? error.message : "Could not remove marker."),
  });
  return (
    <div className="marker-list">
      <h2>Map markers</h2>
      {errorText && <ErrorState error={errorText} />}
      {!markers.length && <p className="muted">No markers on this map yet.</p>}
      {markers.map((marker) => <div className="list-row" key={marker.id}><span>{marker.label}</span><Button disabled={remove.isPending} variant="danger" onClick={() => remove.mutate(marker.id)}>Remove</Button></div>)}
    </div>
  );
}

export function DirectionsPage({ visitor = false }: { visitor?: boolean }) {
  const { campusId = "" } = useParams();
  const [searchParams] = useSearchParams();
  const requestedDestination = searchParams.get("destination") ?? "";
  const requestedStart = searchParams.get("start") ?? "";
  const [startId, setStartId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [route, setRoute] = useState<GraphNode[]>([]);
  const [routeSource, setRouteSource] = useState<"graph" | "analysis" | null>(null);
  const [analyzingFallback, setAnalyzingFallback] = useState(false);
  const [errorText, setErrorText] = useState("");
  const data = useQuery({
    queryKey: ["route-graph", campusId],
    queryFn: async () => {
      const client = requireSupabase();
      const [
        { data: nodes, error: nodesError },
        { data: edges, error: edgesError },
        { data: buildings, error: buildingsError },
        { data: facilities, error: facilitiesError },
      ] = await Promise.all([
        client.from("route_nodes").select("*").eq("campus_id", campusId),
        client.from("route_edges").select("*").eq("campus_id", campusId),
        client.from("buildings").select("id,name,code").eq("campus_id", campusId).eq("is_public", true).order("name"),
        client.from("facilities").select("id,name,building_id").eq("campus_id", campusId).eq("is_public", true).order("name"),
      ]);
      if (nodesError) throw nodesError;
      if (edgesError) throw edgesError;
      if (buildingsError) throw buildingsError;
      if (facilitiesError) throw facilitiesError;
      return {
        nodes: nodes as GraphNode[],
        edges: edges as RouteEdge[],
        buildings,
        facilities,
      };
    },
    enabled: Boolean(campusId),
  });
  const markerQuery = useQuery({
    queryKey: ["route-map", campusId],
    queryFn: async () => {
      const map = await getCampusMap(campusId);
      if (!map?.image_path) return { map, imageUrl: null, markers: [] };
      const [imageUrl, markers] = await Promise.all([getMapImageUrl(map.image_path), listMapMarkers(map.id)]);
      return { map, imageUrl, markers };
    },
    enabled: Boolean(campusId),
  });

  // Build selectable endpoints: saved route nodes plus any public building/block without a saved node
  const locationChoices = useMemo(
    () =>
      buildLocationChoices(
        data.data?.nodes ?? [],
        data.data?.buildings ?? [],
        markerQuery.data?.markers ?? [],
      ),
    [data.data?.buildings, data.data?.nodes, markerQuery.data?.markers],
  );

  const networkEdges = useMemo(
    () => buildNetworkEdges(data.data?.nodes ?? [], data.data?.edges ?? []),
    [data.data?.edges, data.data?.nodes],
  );

  async function processRoute(chosenStartId: string, chosenDestinationId: string, onlyAccessible = accessibleOnly) {
    setErrorText("");
    if (!data.data) {
      setErrorText("Navigation data is unavailable.");
      return;
    }

    setAnalyzingFallback(true);
    try {
      const result = await computeCampusRoute({
        nodes: data.data.nodes,
        edges: data.data.edges,
        buildings: data.data.buildings,
        markers: markerQuery.data?.markers ?? [],
        locationChoices,
        imageUrl: markerQuery.data?.imageUrl,
        startId: chosenStartId,
        destinationId: chosenDestinationId,
        accessibleOnly: onlyAccessible,
      });
      setRoute(result.route);
      setRouteSource(result.source);
    } catch (analysisError) {
      setRoute([]);
      setRouteSource(null);
      setErrorText(
        analysisError instanceof Error
          ? analysisError.message
          : "Could not calculate walking directions.",
      );
    } finally {
      setAnalyzingFallback(false);
    }
  }

  useEffect(() => {
    if (!data.data || !locationChoices.length) return;
    const resolvedDest = requestedDestination
      ? resolveDestinationNodeId(requestedDestination, locationChoices, {
          markers: markerQuery.data?.markers,
          buildings: data.data.buildings,
          facilities: data.data.facilities,
        })
      : "";
    const resolvedStart = requestedStart
      ? resolveDestinationNodeId(requestedStart, locationChoices, {
          markers: markerQuery.data?.markers,
          buildings: data.data.buildings,
          facilities: data.data.facilities,
        })
      : findDefaultStartNodeId(locationChoices);

    const nextStart = startId || resolvedStart;
    const nextDest = resolvedDest || destinationId;
    if (nextStart && nextStart !== startId) setStartId(nextStart);
    if (nextDest && nextDest !== destinationId) setDestinationId(nextDest);

    if (requestedDestination && nextStart && nextDest && route.length === 0 && !analyzingFallback) {
      void processRoute(nextStart, nextDest, accessibleOnly);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.data, locationChoices, requestedDestination, requestedStart, markerQuery.data?.markers]);

  function calculateRoute(event: FormEvent) {
    event.preventDefault();
    void processRoute(startId, destinationId, accessibleOnly);
  }

  const routeMetrics = useMemo(
    () => computeRouteMetrics(route, data.data?.edges ?? []),
    [data.data?.edges, route],
  );
  const routeSteps = useMemo(
    () => describeRouteSteps(route, data.data?.edges ?? []),
    [data.data?.edges, route],
  );

  return (
    <>
      <PageTitle title="Walking directions" description="Choose a starting point and destination block to process walking directions from the campus map." />
      <Card>
        {data.isLoading && <LoadingState label="Loading navigation data…" />}
        {data.error && <ErrorState error={data.error} />}
        {errorText && <ErrorState error={errorText} />}
        {analyzingFallback && <LoadingState label="Analyzing campus map to process route…" />}
        {!data.isLoading && !data.error && !locationChoices.length && <EmptyState title="No route data available" description="A campus administrator must upload and analyze a campus map or add buildings." />}
        {!!locationChoices.length && (
          <form className="route-form" onSubmit={calculateRoute}>
            <FormField label="Starting location"><select required onChange={(event) => setStartId(event.target.value)} value={startId}><option value="">Select a start</option>{locationChoices.map((node) => <option key={node.id} value={node.id}>{node.label ?? node.node_type}</option>)}</select></FormField>
            <FormField label="Destination block / location"><select required onChange={(event) => setDestinationId(event.target.value)} value={destinationId}><option value="">Select a destination</option>{locationChoices.map((node) => <option key={node.id} value={node.id}>{node.label ?? node.node_type}</option>)}</select></FormField>
            <label className="checkbox-field"><input checked={accessibleOnly} onChange={(event) => setAccessibleOnly(event.target.checked)} type="checkbox" /> Accessible route only</label>
            <Button disabled={data.isLoading || analyzingFallback} type="submit">Plan route</Button>
          </form>
        )}
        {route.length > 0 && (
          <div className="route-summary">
            <StatusBadge>
              {routeSource === "analysis" ? "Processed via map analysis" : "Published route network"}
            </StatusBadge>
            <span className="meta-chip">Distance: {routeMetrics.totalMeters} m</span>
            <span className="meta-chip">Est. walk: {routeMetrics.estimatedMinutes} min</span>
          </div>
        )}
        {markerQuery.error && <ErrorState error={markerQuery.error} />}
        {markerQuery.data?.imageUrl && (
          <MapCanvas
            imageHeight={markerQuery.data.map?.image_height}
            imageUrl={markerQuery.data.imageUrl}
            imageWidth={markerQuery.data.map?.image_width}
            markers={markerQuery.data.markers}
            networkEdges={networkEdges}
            route={route}
            tall
          />
        )}
        {routeSteps.length > 0 && (
          <ol className="route-steps">
            {routeSteps.map((step, index) => (
              <li key={`${step.nodeId}-${index}`}>
                {index + 1}. {step.instruction}
              </li>
            ))}
          </ol>
        )}
        {visitor && <p className="form-note">Directions use published map analysis and manual start selection; live positioning is not available.</p>}
      </Card>
    </>
  );
}

export function FavouritesPage({ mode = "student" }: { mode?: "student" | "faculty" }) {
  const { user } = useAuth();
  const { campusId = "" } = useParams();
  const queryClient = useQueryClient();
  const campusBase = `/app/${campusId}/${mode}`;
  const query = useQuery({
    queryKey: ["favourites", user?.id, campusId],
    queryFn: async () => {
      if (!user) return [];
      const client = requireSupabase();
      const { data, error } = await client
        .from("favourites")
        .select("id,building_id,room_id,facility_id,campus_id")
        .eq("user_id", user.id)
        .eq("campus_id", campusId);
      if (error) throw error;
      const buildingIds = data.flatMap((item) => item.building_id ? [item.building_id] : []);
      const roomIds = data.flatMap((item) => item.room_id ? [item.room_id] : []);
      const facilityIds = data.flatMap((item) => item.facility_id ? [item.facility_id] : []);
      const [buildings, rooms, facilities] = await Promise.all([
        buildingIds.length ? client.from("buildings").select("id,name").in("id", buildingIds) : Promise.resolve({ data: [], error: null }),
        roomIds.length ? client.from("rooms").select("id,name").in("id", roomIds) : Promise.resolve({ data: [], error: null }),
        facilityIds.length ? client.from("facilities").select("id,name").in("id", facilityIds) : Promise.resolve({ data: [], error: null }),
      ]);
      for (const targetError of [buildings.error, rooms.error, facilities.error]) if (targetError) throw targetError;
      const targetNames = new Map<string, string>([
        ...(buildings.data ?? []).map((item) => [`building:${item.id}`, item.name] as const),
        ...(rooms.data ?? []).map((item) => [`room:${item.id}`, item.name] as const),
        ...(facilities.data ?? []).map((item) => [`facility:${item.id}`, item.name] as const),
      ]);
      return data.map((item) => {
        const type = item.facility_id ? "facility" : item.room_id ? "room" : "building";
        const targetId = item.facility_id ?? item.room_id ?? item.building_id;
        return {
          ...item,
          name: targetId ? targetNames.get(`${type}:${targetId}`) ?? "Saved location" : "Saved location",
          href: type === "building" && targetId
            ? `${campusBase}/buildings/${targetId}`
            : `${campusBase}/facilities`,
        };
      });
    },
    enabled: Boolean(user),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from("favourites").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["favourites", user?.id, campusId] }),
  });
  if (query.isLoading) return <LoadingState />;
  if (query.error) return <ErrorState error={query.error} />;
  return (
    <>
      <PageTitle title="Favourites" description="Your saved campus places." />
      {!query.data?.length ? <EmptyState title="No saved places yet" description="Save a facility from the search results to see it here." action={<Button to={`${campusBase}/facilities`}>Search facilities</Button>} /> : (
        <div className="result-grid">{query.data.map((favourite) => {
          return <Card key={favourite.id}><h2>{favourite.name}</h2><div className="card-actions"><Button to={favourite.href} variant="secondary">Open saved place</Button><Button disabled={remove.isPending} variant="danger" onClick={() => remove.mutate(favourite.id)}>Remove favourite</Button></div></Card>;
        })}</div>
      )}
    </>
  );
}

export function FeedbackPage({ admin = false }: { admin?: boolean }) {
  const { campusId = "" } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const form = useForm<z.infer<typeof feedbackSchema>>({
    resolver: zodResolver(feedbackSchema),
    defaultValues: { category: "general" },
  });
  const list = useQuery({
    queryKey: ["feedback", campusId, user?.id, admin],
    queryFn: async () => {
      let request = requireSupabase()
        .from("feedback")
        .select("id,subject,message,status,category,created_at,user_id")
        .eq("campus_id", campusId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (!admin && user) request = request.eq("user_id", user.id);
      const { data, error } = await request;
      if (error) throw error;
      return data;
    },
    enabled: Boolean(campusId),
  });
  const submit = useMutation({
    mutationFn: async (values: z.infer<typeof feedbackSchema>) => {
      if (!user) throw new Error("Sign in to submit feedback.");
      const { data: campus, error: campusError } = await requireSupabase().from("campuses").select("institution_id").eq("id", campusId).single();
      if (campusError) throw campusError;
      const { error } = await requireSupabase().from("feedback").insert({
        ...values,
        user_id: user.id,
        institution_id: campus.institution_id,
        campus_id: campusId,
        status: "pending",
        is_public: false,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      form.reset({ category: "general", subject: "", message: "" });
      void queryClient.invalidateQueries({ queryKey: ["feedback", campusId, user?.id, admin] });
    },
  });
  return (
    <>
      <PageTitle title={admin ? "Feedback management" : "Feedback"} description={admin ? "Review and update campus feedback." : "Send feedback to your campus team."} />
      {admin ? (
        <Card>
          {list.isLoading && <LoadingState />}
          {list.error && <ErrorState error={list.error} />}
          {list.data?.map((item) => <div className="list-row" key={item.id}><div><strong>{item.subject}</strong><p>{item.message}</p><small>{item.category} · {new Date(item.created_at).toLocaleDateString()}</small></div><StatusBadge>{item.status}</StatusBadge><FeedbackStatusSelect feedbackId={item.id} status={item.status} campusId={campusId} /></div>)}
          {!list.isLoading && !list.data?.length && <EmptyState title="No feedback" description="New campus feedback will appear here." />}
        </Card>
      ) : (
        <div className="dashboard-columns">
          <Card><h2>Send feedback</h2>
            {submit.error && <ErrorState error={submit.error} />}
            {submit.isSuccess && <p className="alert alert-success" role="status">Feedback submitted.</p>}
            <form className="form-stack" onSubmit={(event) => { event.preventDefault(); void form.handleSubmit((values) => submit.mutateAsync(values))(event); }}>
              <FormField label="Category"><select {...form.register("category")}><option value="general">General</option><option value="map">Map</option><option value="facility">Facility</option><option value="accessibility">Accessibility</option></select></FormField>
              <FormField label="Subject" error={form.formState.errors.subject?.message}><input {...form.register("subject")} /></FormField>
              <FormField label="Message" error={form.formState.errors.message?.message}><textarea rows={5} {...form.register("message")} /></FormField>
              <Button disabled={submit.isPending} type="submit">Submit feedback</Button>
            </form>
          </Card>
          <Card><h2>Feedback history</h2>{list.isLoading && <LoadingState />}{list.error && <ErrorState error={list.error} />}{list.data?.map((item) => <div className="list-row" key={item.id}><div><strong>{item.subject}</strong><p>{item.message}</p></div><StatusBadge>{item.status}</StatusBadge></div>)}{!list.isLoading && !list.data?.length && <p className="muted">Your submitted feedback will appear here.</p>}</Card>
        </div>
      )}
    </>
  );
}

function FeedbackStatusSelect({ feedbackId, status, campusId }: { feedbackId: string; status: string; campusId: string }) {
  const client = useQueryClient();
  const [errorText, setErrorText] = useState("");
  return (
    <label className="status-select">
      <span className="sr-only">Update feedback status</span>
      <select value={status} onChange={(event) => {
        setErrorText("");
        void requireSupabase().from("feedback").update({ status: event.target.value as "pending" | "in_progress" | "resolved" }).eq("id", feedbackId)
          .then(({ error }) => {
            if (error) setErrorText(error.message);
            else void client.invalidateQueries({ queryKey: ["feedback", campusId] });
          });
      }}>
        <option value="pending">Pending</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option>
      </select>
      {errorText && <span className="field-error">{errorText}</span>}
    </label>
  );
}

export function ProfilePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      if (!user) throw new Error("Sign in to view your profile.");
      const { data, error } = await requireSupabase().from("profiles").select("*").eq("id", user.id).single();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(user),
  });
  const [errorText, setErrorText] = useState("");
  const [saved, setSaved] = useState(false);
  const update = useMutation({
    mutationFn: async (formData: FormData) => {
      if (!user) throw new Error("Sign in to update your profile.");
      const { error } = await requireSupabase().from("profiles").update({
        display_name: String(formData.get("display_name")),
        preferred_accessible_routes: formData.get("accessible") === "on",
      }).eq("id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      setSaved(true);
      void queryClient.invalidateQueries({ queryKey: ["profile", user?.id] });
    },
    onError: (error) => setErrorText(error instanceof Error ? error.message : "Profile update failed."),
  });
  if (query.isLoading) return <LoadingState />;
  if (query.error) return <ErrorState error={query.error} />;
  if (!query.data) return <EmptyState title="Profile unavailable" description="Your account profile has not been initialized." />;
  return (
    <>
      <PageTitle title="Profile" description="Manage your account and routing preferences." />
      <Card className="form-card">
        {errorText && <ErrorState error={errorText} />}
        {saved && <p className="alert alert-success" role="status">Profile updated.</p>}
        <form className="form-stack" onSubmit={(event) => { event.preventDefault(); void update.mutateAsync(new FormData(event.currentTarget)); }}>
          <FormField label="Display name"><input defaultValue={query.data.display_name} name="display_name" required /></FormField>
          <FormField label="Email"><input disabled value={user?.email ?? ""} /></FormField>
          <label className="checkbox-field"><input defaultChecked={query.data.preferred_accessible_routes} name="accessible" type="checkbox" /> Prefer accessible routes</label>
          <Button disabled={update.isPending} type="submit">Save changes</Button>
        </form>
      </Card>
    </>
  );
}

export function AnnouncementsPage() {
  const { campusId = "" } = useParams();
  const query = useQuery({
    queryKey: ["announcements", campusId],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from("announcements")
        .select("id,title,body,published_at,expires_at")
        .eq("campus_id", campusId)
        .eq("is_public", true)
        .not("published_at", "is", null)
        .order("published_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });
  return (
    <>
      <PageTitle title="Campus announcements" description="Published updates for this campus." />
      {query.isLoading && <LoadingState />}
      {query.error && <ErrorState error={query.error} />}
      {!query.isLoading && !query.data?.length && <EmptyState title="No announcements" description="There are no current public announcements." />}
      <div className="stack-list">{query.data?.map((item) => <Card key={item.id}><h2>{item.title}</h2><p>{item.body}</p><small>{item.published_at ? new Date(item.published_at).toLocaleDateString() : ""}</small></Card>)}</div>
    </>
  );
}
