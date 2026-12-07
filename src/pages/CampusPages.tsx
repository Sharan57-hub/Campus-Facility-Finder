import { useMemo, useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Heart, MapPin, Search } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, EmptyState, ErrorState, FormField, LoadingState, PageTitle, StatusBadge } from "@/components/ui";
import { MapCanvas } from "@/components/MapCanvas";
import { findShortestRoute, type GraphNode } from "@/features/navigation/findRoute";
import { requireSupabase } from "@/lib/supabase";
import {
  getBuildingDetails,
  getCampus,
  getCampusMap,
  getMapImageUrl,
  listMapMarkers,
  searchFacilities,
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
        <p className="eyebrow">WESTBRIDGE UNIVERSITY</p>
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
      {data?.imageUrl && <MapCanvas imageUrl={data.imageUrl} markers={data.markers} />}
    </Card>
  );
}

export function FacilitySearchPage({ visitor = false, mode = "student" }: { visitor?: boolean; mode?: "student" | "faculty" }) {
  const { campusId = "" } = useParams();
  const campusBase = visitor ? `/campus/${campusId}` : `/app/${campusId}/${mode}`;
  const searchParams = new URLSearchParams(window.location.search);
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [category, setCategory] = useState(searchParams.get("category") ?? "All");
  const [page, setPage] = useState(0);
  const queryResult = useQuery({
    queryKey: ["facility-search", campusId, query, category, page],
    queryFn: () => searchFacilities({
      campusId,
      search: query,
      category,
      from: page * 20,
      pageSize: 20,
    }),
    enabled: Boolean(campusId),
  });
  const categories = ["All", "Academic", "Library", "Dining", "Sports", "Health", "Parking"];
  return (
    <>
      <PageTitle title="Search facilities" description="Find a place by name, building, department, or room number." />
      <Card>
        <form className="search-panel" onSubmit={(event) => { event.preventDefault(); setPage(0); }}>
          <div className="inline-search"><Search size={16} /><input aria-label="Search facilities" placeholder="Search by name, building, department, or room" onChange={(event) => setQuery(event.target.value)} value={query} /><Button type="submit">Search</Button></div>
          <div className="filter-row">
            <label className="sr-only" htmlFor="facility-category">Category</label>
            <select id="facility-category" onChange={(event) => { setCategory(event.target.value); setPage(0); }} value={category}>
              {categories.map((item) => <option key={item} value={item}>{item === "All" ? "All categories" : item}</option>)}
            </select>
            {category !== "All" && <Button variant="secondary" onClick={() => { setCategory("All"); setQuery(""); }}>Clear filters</Button>}
          </div>
        </form>
      </Card>
      {queryResult.isLoading && <LoadingState label="Searching campus facilities…" />}
      {queryResult.error && <ErrorState error={queryResult.error} />}
      {queryResult.data && (
        <>
          <div className="section-heading result-heading"><h2>{queryResult.data.count} facilities found</h2><span className="muted">Sorted by name</span></div>
          {!queryResult.data.items.length ? (
            <EmptyState title="No facilities found" description="Try another search term or clear your filters." />
          ) : (
            <div className="result-grid">
              {queryResult.data.items.map((facility) => (
                <Card className="facility-card" key={facility.id}>
                  <div className="section-heading compact"><span className="icon-tile"><MapPin size={16} /></span><StatusBadge>{facility.availability}</StatusBadge></div>
                  <p className="eyebrow">{facility.category}</p>
                  <h3>{facility.name}</h3>
                  <p className="muted">{facility.description ?? "Campus facility"}</p>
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
  const { building, floors } = query.data;
  return (
    <>
      <PageTitle eyebrow={building.code ?? "BUILDING"} title={building.name} description={building.description ?? "Building details and floor directory."} actions={<Button to={`${campusBase}/directions?destination=${building.id}`}>Get directions</Button>} />
      <div className="dashboard-columns">
        <Card><p className="eyebrow">BUILDING OVERVIEW</p><h2>{building.name}</h2><p>{building.address ?? "Campus location"}</p><Button to={`${campusBase}/map`} variant="secondary">View on map</Button></Card>
        <Card><h2>Floor directory</h2>{floors.length ? floors.map((floor) => <div className="list-row" key={floor.id}><strong>{floor.name}</strong><span>Level {floor.level}</span><Link to={`${campusBase}/facilities?floor=${floor.id}`}>Browse facilities</Link></div>) : <p className="muted">No public floors are listed for this building.</p>}</Card>
      </div>
      {visitor && <p className="form-note">Visitor view shows only information published for public access.</p>}
    </>
  );
}

export function CampusMapPage({ editor = false }: { editor?: boolean }) {
  const { campusId = "" } = useParams();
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
  if (isLoading) return <LoadingState label="Loading published campus map…" />;
  if (error) return <ErrorState error={error} />;
  if (!data?.imageUrl) return <EmptyState title="Campus map unavailable" description="A campus administrator must upload and publish a map before it can be viewed." />;
  return (
    <>
      <PageTitle eyebrow="WESTBRIDGE UNIVERSITY" title={editor ? "Map management" : "Explore campus"} description={editor ? "Select the published map and manage location markers." : "Find buildings, facilities, and walking routes across campus."} />
      <Card>
        <div className="map-toolbar">
          <p className="muted">{data.map.name}</p>
          {editor && <p className="form-note">Click the map to add a marker. Marker association and deletion can be managed from the marker list.</p>}
          {savedMessage && <p className="alert alert-success" role="status">{savedMessage}</p>}
        </div>
        <MapCanvas
          imageUrl={data.imageUrl}
          markers={data.markers}
          onMapClick={editor ? (point) => saveMarker.mutate(point) : undefined}
        />
        {editor && <MarkerList campusId={campusId} markers={data.markers} />}
      </Card>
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
  const [startId, setStartId] = useState("");
  const [destinationId, setDestinationId] = useState(new URLSearchParams(window.location.search).get("destination") ?? "");
  const [accessibleOnly, setAccessibleOnly] = useState(false);
  const [route, setRoute] = useState<GraphNode[]>([]);
  const [errorText, setErrorText] = useState("");
  const data = useQuery({
    queryKey: ["route-graph", campusId],
    queryFn: async () => {
      const client = requireSupabase();
      const [{ data: nodes, error: nodesError }, { data: edges, error: edgesError }] = await Promise.all([
        client.from("route_nodes").select("*").eq("campus_id", campusId),
        client.from("route_edges").select("*").eq("campus_id", campusId),
      ]);
      if (nodesError) throw nodesError;
      if (edgesError) throw edgesError;
      return { nodes, edges: edges as RouteEdge[] };
    },
    enabled: Boolean(campusId),
  });
  const markerQuery = useQuery({
    queryKey: ["route-map", campusId],
    queryFn: async () => {
      const map = await getCampusMap(campusId);
      if (!map?.image_path) return { imageUrl: null, markers: [] };
      const [imageUrl, markers] = await Promise.all([getMapImageUrl(map.image_path), listMapMarkers(map.id)]);
      return { imageUrl, markers };
    },
    enabled: Boolean(campusId),
  });
  const nodeChoices = useMemo(() => data.data?.nodes ?? [], [data.data?.nodes]);
  function calculateRoute(event: FormEvent) {
    event.preventDefault();
    setErrorText("");
    try {
      if (!data.data) throw new Error("Navigation data is unavailable.");
      setRoute(findShortestRoute(data.data.nodes, data.data.edges, startId, destinationId, accessibleOnly));
    } catch (routeError) {
      setRoute([]);
      setErrorText(routeError instanceof Error ? routeError.message : "Could not calculate a route.");
    }
  }
  return (
    <>
      <PageTitle title="Walking directions" description="Choose map locations to calculate a route. Your current position is not tracked." />
      <Card>
        {data.isLoading && <LoadingState label="Loading navigation data…" />}
        {data.error && <ErrorState error={data.error} />}
        {errorText && <ErrorState error={errorText} />}
        {!data.isLoading && !data.error && !nodeChoices.length && <EmptyState title="No route data available" description="A campus administrator must configure navigation nodes and paths." />}
        {!!nodeChoices.length && (
          <form className="route-form" onSubmit={calculateRoute}>
            <FormField label="Starting location"><select required onChange={(event) => setStartId(event.target.value)} value={startId}><option value="">Select a start</option>{nodeChoices.map((node) => <option key={node.id} value={node.id}>{node.label ?? node.node_type}</option>)}</select></FormField>
            <FormField label="Destination"><select required onChange={(event) => setDestinationId(event.target.value)} value={destinationId}><option value="">Select a destination</option>{nodeChoices.map((node) => <option key={node.id} value={node.id}>{node.label ?? node.node_type}</option>)}</select></FormField>
            <label className="checkbox-field"><input checked={accessibleOnly} onChange={(event) => setAccessibleOnly(event.target.checked)} type="checkbox" /> Accessible route only</label>
            <Button disabled={data.isLoading} type="submit">Plan route</Button>
          </form>
        )}
        {markerQuery.error && <ErrorState error={markerQuery.error} />}
        {markerQuery.data?.imageUrl && <MapCanvas imageUrl={markerQuery.data.imageUrl} markers={markerQuery.data.markers} route={route} />}
        {route.length > 0 && <ol className="route-steps">{route.map((node, index) => <li key={node.id}>{index + 1}. {node.label ?? node.node_type}</li>)}</ol>}
        {visitor && <p className="form-note">Directions use published route data and manual start selection; live positioning is not available.</p>}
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
