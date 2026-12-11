import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useParams } from "react-router-dom";
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, FormField, LoadingState, PageTitle, StatusBadge } from "@/components/ui";
import { useAuth } from "@/auth/AuthProvider";
import { MapCanvas } from "@/components/MapCanvas";
import { WebsiteQrPoster } from "@/components/WebsiteQrPoster";
import { buildWebsiteQrPosterSvg, renderPosterSvgToPngBlob } from "@/components/websiteQrPosterSvg";
import {
  cleanupBuildingAfterNodeRemoval,
  getCampus,
  getMapImageUrl,
  listMapMarkers,
  syncBuildingLabelOnRename,
  syncNodeBuildingStatus,
} from "@/services/campus";
import { generateFloorSpecs } from "@/lib/floors";
import { formatMapTimestamp, getLatestMapTimestamp, mergeMapDisplayMarkers } from "@/lib/mapDetails";
import { requireSupabase } from "@/lib/supabase";

type AdminResource = "buildings" | "floors" | "facilities" | "rooms" | "users";
type AdminRecord = {
  id: string;
  name: string;
  detail: string;
  status: string;
  code?: string;
  description?: string;
  buildingId?: string;
  buildingName?: string;
  floorId?: string;
  floorName?: string;
  level?: number;
  category?: string;
  role?: "student" | "faculty" | "campus_admin";
  userId?: string;
};
type AdminValues = {
  name: string;
  code: string;
  description: string;
  category: string;
  buildingId: string;
  floorId: string;
  userId: string;
  role: "student" | "faculty" | "campus_admin";
};

const facilityCategories = ["Academic", "Library", "Dining", "Sports", "Health", "Parking"];

const resourceTitles: Record<AdminResource, string> = {
  buildings: "Buildings",
  floors: "Floors",
  facilities: "Facilities",
  rooms: "Rooms",
  users: "User management",
};

const singularLabels: Record<AdminResource, string> = {
  buildings: "building",
  floors: "floor",
  facilities: "facility",
  rooms: "room",
  users: "member",
};

function extractErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return fallback;
}

async function loadAdminRecords(resource: AdminResource, campusId: string): Promise<AdminRecord[]> {
  const client = requireSupabase();
  switch (resource) {
    case "buildings": {
      const { data, error } = await client.from("buildings").select("id,name,code,address,description").eq("campus_id", campusId).order("name");
      if (error) throw error;
      return data.map((item) => ({ id: item.id, name: item.name, detail: item.code ?? item.address ?? "", code: item.code ?? "", description: item.description ?? "", status: "Active" }));
    }
    case "floors": {
      const { data, error } = await client.from("floors").select("id,name,level,building_id").eq("campus_id", campusId).order("level");
      if (error) throw error;
      const buildingIds = [...new Set(data.map((item) => item.building_id))];
      const buildings = buildingIds.length
        ? await client.from("buildings").select("id,name").in("id", buildingIds)
        : { data: [], error: null };
      if (buildings.error) throw buildings.error;
      const names = new Map((buildings.data ?? []).map((item) => [item.id, item.name]));
      return data.map((item) => ({
        id: item.id,
        name: item.name,
        detail: `${names.get(item.building_id) ?? "Building"} · Level ${item.level}`,
        buildingId: item.building_id,
        buildingName: names.get(item.building_id) ?? "Building",
        level: item.level,
        status: "Active",
      }));
    }
    case "facilities": {
      const { data, error } = await client.from("facilities").select("id,name,category,availability,description,building_id,floor_id").eq("campus_id", campusId).order("name");
      if (error) throw error;
      return data.map((item) => ({
        id: item.id,
        name: item.name,
        detail: item.category,
        category: item.category,
        description: item.description ?? "",
        buildingId: item.building_id ?? "",
        floorId: item.floor_id ?? "",
        status: item.availability,
      }));
    }
    case "rooms": {
      const { data, error } = await client.from("rooms").select("id,name,code,building_id,floor_id").eq("campus_id", campusId).order("code");
      if (error) throw error;
      const buildingIds = [...new Set(data.map((item) => item.building_id))];
      const floorIds = [...new Set(data.map((item) => item.floor_id))];
      const [buildings, floors] = await Promise.all([
        buildingIds.length
          ? client.from("buildings").select("id,name").in("id", buildingIds)
          : Promise.resolve({ data: [], error: null }),
        floorIds.length
          ? client.from("floors").select("id,name").in("id", floorIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (buildings.error) throw buildings.error;
      if (floors.error) throw floors.error;
      const buildingNames = new Map((buildings.data ?? []).map((item) => [item.id, item.name]));
      const floorNames = new Map((floors.data ?? []).map((item) => [item.id, item.name]));
      return data.map((item) => {
        const buildingName = buildingNames.get(item.building_id) ?? "Building";
        const floorName = floorNames.get(item.floor_id) ?? "Floor";
        return {
          id: item.id,
          name: item.name,
          detail: `${item.code} · ${buildingName} · ${floorName}`,
          code: item.code,
          buildingId: item.building_id,
          buildingName,
          floorId: item.floor_id,
          floorName,
          status: "Listed",
        };
      });
    }
    case "users": {
      const { data: memberRows, error: rpcError } = await client.rpc("list_campus_members_with_profiles", {
        target_campus_id: campusId,
      });
      if (!rpcError && Array.isArray(memberRows)) {
        return memberRows.map((item) => ({
          id: item.id,
          name: item.display_name || item.email || item.user_id,
          detail: item.email ? `${item.role} · ${item.email}` : item.role,
          role: item.role,
          userId: item.user_id,
          status: item.status,
        }));
      }
      const { data, error } = await client.from("institution_members")
        .select("id,user_id,role,status,campus_id")
        .eq("campus_id", campusId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const userIds = [...new Set(data.map((item) => item.user_id))];
      const profiles = userIds.length
        ? await client.from("profiles").select("id,display_name").in("id", userIds)
        : { data: [], error: null };
      if (profiles.error) throw profiles.error;
      const names = new Map((profiles.data ?? []).map((item) => [item.id, item.display_name.trim()]));
      return data.map((item) => ({ id: item.id, name: names.get(item.user_id) || item.user_id, detail: item.role, role: item.role, userId: item.user_id, status: item.status }));
    }
  }
}

async function saveAdminRecord(resource: AdminResource, campusId: string, values: AdminValues, recordId?: string) {
  const client = requireSupabase();
  const { data: campus, error: campusError } = await client.from("campuses").select("institution_id").eq("id", campusId).single();
  if (campusError) throw campusError;

  if (resource === "users") {
    if (recordId) {
      const { error } = await client.from("institution_members").update({ role: values.role }).eq("id", recordId);
      if (error) throw error;
    } else {
      const { error } = await client.from("institution_members").insert({
        institution_id: campus.institution_id,
        campus_id: campusId,
        user_id: values.userId,
        role: values.role,
        status: "active",
      });
      if (error) throw error;
    }
    return;
  }

  if (resource === "buildings") {
    const fields = { name: values.name, code: values.code || null, description: values.description || null };
    const result = recordId
      ? await client.from("buildings").update(fields).eq("id", recordId).eq("campus_id", campusId)
      : await client.from("buildings").insert({ ...fields, institution_id: campus.institution_id, campus_id: campusId, address: null, is_public: true });
    if (result.error) throw result.error;
    if (recordId) {
      await client
        .from("route_nodes")
        .update({ label: values.name })
        .eq("building_id", recordId)
        .eq("campus_id", campusId);
    }
    return;
  }
  if (resource === "floors") {
    if (recordId) {
      const { error } = await client
        .from("floors")
        .update({ name: values.name, building_id: values.buildingId })
        .eq("id", recordId)
        .eq("campus_id", campusId);
      if (error) throw error;
      return;
    }
    const { data: existingFloors, error: existingError } = await client
      .from("floors")
      .select("level")
      .eq("building_id", values.buildingId)
      .order("level", { ascending: false })
      .limit(1);
    if (existingError) throw existingError;
    const nextLevel = (existingFloors?.[0]?.level ?? -1) + 1;
    const { error } = await client.from("floors").insert({
      name: values.name,
      level: nextLevel,
      building_id: values.buildingId,
      institution_id: campus.institution_id,
      campus_id: campusId,
      map_id: null,
    });
    if (error) throw error;
    return;
  }
  if (resource === "facilities") {
    const fields = {
      name: values.name,
      category: values.category,
      description: values.description || null,
      building_id: values.buildingId || null,
      floor_id: values.floorId || null,
    };
    const result = recordId
      ? await client.from("facilities").update(fields).eq("id", recordId).eq("campus_id", campusId)
      : await client.from("facilities").insert({
          ...fields, institution_id: campus.institution_id, campus_id: campusId,
          room_id: null, availability: "open", opening_hours: null, is_public: true,
        });
    if (result.error) throw result.error;
    return;
  }
  const fields = { name: values.name, code: values.code, building_id: values.buildingId, floor_id: values.floorId };
  const result = recordId
    ? await client.from("rooms").update(fields).eq("id", recordId).eq("campus_id", campusId)
    : await client.from("rooms").insert({
        ...fields, institution_id: campus.institution_id, campus_id: campusId,
        department: null, is_public: true,
      });
  if (result.error) throw result.error;
}

async function deleteAdminRecord(resource: AdminResource, campusId: string, recordId: string) {
  const client = requireSupabase();
  if (resource === "users") {
    const { error } = await client.from("institution_members").delete().eq("id", recordId).eq("campus_id", campusId);
    if (error) throw error;
    return;
  }

  const { error: rpcError } = await client.rpc("delete_campus_resource", {
    target_campus_id: campusId,
    resource_type: resource,
    target_id: recordId,
  });

  if (!rpcError) return;

  const missingRpc =
    rpcError.code === "PGRST202" ||
    rpcError.message.includes("delete_campus_resource") ||
    rpcError.message.includes("Could not find the function");

  if (!missingRpc) {
    throw rpcError;
  }

  // Fallback client-side cascading cleanup when migration 0009 has not been applied yet.
  if (resource === "buildings") {
    const [{ data: floors }, { data: rooms }, { data: facilities }] = await Promise.all([
      client.from("floors").select("id").eq("campus_id", campusId).eq("building_id", recordId),
      client.from("rooms").select("id").eq("campus_id", campusId).eq("building_id", recordId),
      client.from("facilities").select("id").eq("campus_id", campusId).eq("building_id", recordId),
    ]);
    const floorIds = (floors ?? []).map((item) => item.id);
    const roomIds = (rooms ?? []).map((item) => item.id);
    const facilityIds = (facilities ?? []).map((item) => item.id);

    if (floorIds.length) {
      const { error: unlinkFloorError } = await client.from("floors").update({ map_id: null }).in("id", floorIds);
      if (unlinkFloorError) throw unlinkFloorError;
    }

    const { data: maps } = floorIds.length
      ? await client.from("campus_maps").select("id").eq("campus_id", campusId).in("floor_id", floorIds)
      : { data: [] };
    const mapIds = (maps ?? []).map((item) => item.id);

    const nodeQueries = [
      client.from("route_nodes").select("id").eq("campus_id", campusId).eq("building_id", recordId),
      floorIds.length ? client.from("route_nodes").select("id").eq("campus_id", campusId).in("floor_id", floorIds) : null,
      mapIds.length ? client.from("route_nodes").select("id").eq("campus_id", campusId).in("map_id", mapIds) : null,
    ].filter((item): item is NonNullable<typeof item> => item !== null);
    const nodeResults = await Promise.all(nodeQueries);
    const nodeIds = [...new Set(nodeResults.flatMap((res) => (res.data ?? []).map((n) => n.id)))];

    if (nodeIds.length) {
      await client.from("route_edges").delete().eq("campus_id", campusId).in("from_node_id", nodeIds);
      await client.from("route_edges").delete().eq("campus_id", campusId).in("to_node_id", nodeIds);
      await client.from("route_nodes").delete().eq("campus_id", campusId).in("id", nodeIds);
    }

    await client.from("map_markers").delete().eq("campus_id", campusId).eq("building_id", recordId);
    if (floorIds.length) await client.from("map_markers").delete().eq("campus_id", campusId).in("floor_id", floorIds);
    if (roomIds.length) await client.from("map_markers").delete().eq("campus_id", campusId).in("room_id", roomIds);
    if (facilityIds.length) await client.from("map_markers").delete().eq("campus_id", campusId).in("facility_id", facilityIds);
    if (mapIds.length) await client.from("map_markers").delete().eq("campus_id", campusId).in("map_id", mapIds);

    await client.from("qr_codes").delete().eq("campus_id", campusId).eq("building_id", recordId);
    if (roomIds.length) await client.from("qr_codes").delete().eq("campus_id", campusId).in("room_id", roomIds);
    if (facilityIds.length) await client.from("qr_codes").delete().eq("campus_id", campusId).in("facility_id", facilityIds);

    if (facilityIds.length) {
      const { error: facErr } = await client.from("facilities").delete().eq("campus_id", campusId).in("id", facilityIds);
      if (facErr) throw facErr;
    }
    if (roomIds.length) {
      const { error: roomErr } = await client.from("rooms").delete().eq("campus_id", campusId).in("id", roomIds);
      if (roomErr) throw roomErr;
    }
    if (mapIds.length) {
      const { error: mapErr } = await client.from("campus_maps").delete().eq("campus_id", campusId).in("id", mapIds);
      if (mapErr) throw mapErr;
    }
    if (floorIds.length) {
      const { error: floorErr } = await client.from("floors").delete().eq("campus_id", campusId).in("id", floorIds);
      if (floorErr) throw floorErr;
    }
    const { error: bldErr } = await client.from("buildings").delete().eq("id", recordId).eq("campus_id", campusId);
    if (bldErr) throw bldErr;
    return;
  }

  if (resource === "floors") {
    const [{ data: rooms }, { data: facilities }, { data: maps }] = await Promise.all([
      client.from("rooms").select("id").eq("campus_id", campusId).eq("floor_id", recordId),
      client.from("facilities").select("id").eq("campus_id", campusId).eq("floor_id", recordId),
      client.from("campus_maps").select("id").eq("campus_id", campusId).eq("floor_id", recordId),
    ]);
    const roomIds = (rooms ?? []).map((item) => item.id);
    const facilityIds = (facilities ?? []).map((item) => item.id);
    const mapIds = (maps ?? []).map((item) => item.id);

    await client.from("floors").update({ map_id: null }).eq("id", recordId).eq("campus_id", campusId);
    const { data: nodes } = await client.from("route_nodes").select("id").eq("campus_id", campusId).eq("floor_id", recordId);
    const nodeIds = (nodes ?? []).map((item) => item.id);
    if (nodeIds.length) {
      await client.from("route_edges").delete().eq("campus_id", campusId).in("from_node_id", nodeIds);
      await client.from("route_edges").delete().eq("campus_id", campusId).in("to_node_id", nodeIds);
      await client.from("route_nodes").delete().eq("campus_id", campusId).in("id", nodeIds);
    }

    await client.from("map_markers").delete().eq("campus_id", campusId).eq("floor_id", recordId);
    if (roomIds.length) await client.from("map_markers").delete().eq("campus_id", campusId).in("room_id", roomIds);
    if (facilityIds.length) await client.from("map_markers").delete().eq("campus_id", campusId).in("facility_id", facilityIds);
    if (mapIds.length) await client.from("map_markers").delete().eq("campus_id", campusId).in("map_id", mapIds);

    if (roomIds.length) await client.from("qr_codes").delete().eq("campus_id", campusId).in("room_id", roomIds);
    if (facilityIds.length) await client.from("qr_codes").delete().eq("campus_id", campusId).in("facility_id", facilityIds);

    if (facilityIds.length) {
      const { error: facErr } = await client.from("facilities").delete().eq("campus_id", campusId).in("id", facilityIds);
      if (facErr) throw facErr;
    }
    if (roomIds.length) {
      const { error: roomErr } = await client.from("rooms").delete().eq("campus_id", campusId).in("id", roomIds);
      if (roomErr) throw roomErr;
    }
    if (mapIds.length) {
      const { error: mapErr } = await client.from("campus_maps").delete().eq("campus_id", campusId).in("id", mapIds);
      if (mapErr) throw mapErr;
    }
    const { error: floorErr } = await client.from("floors").delete().eq("id", recordId).eq("campus_id", campusId);
    if (floorErr) throw floorErr;
    return;
  }

  if (resource === "rooms") {
    await client.from("facilities").update({ room_id: null }).eq("campus_id", campusId).eq("room_id", recordId);
    await client.from("map_markers").delete().eq("campus_id", campusId).eq("room_id", recordId);
    await client.from("qr_codes").delete().eq("campus_id", campusId).eq("room_id", recordId);
    const { error } = await client.from("rooms").delete().eq("id", recordId).eq("campus_id", campusId);
    if (error) throw error;
    return;
  }

  await client.from("map_markers").delete().eq("campus_id", campusId).eq("facility_id", recordId);
  await client.from("qr_codes").delete().eq("campus_id", campusId).eq("facility_id", recordId);
  const { error } = await client.from("facilities").delete().eq("id", recordId).eq("campus_id", campusId);
  if (error) throw error;
}

export function AdminDashboardPage() {
  const { campusId = "" } = useParams();
  const dashboard = useQuery({
    queryKey: ["admin-overview", campusId],
    queryFn: async () => {
      const client = requireSupabase();
      const [{ count: buildings, error: buildingError }, { count: floors, error: floorError }, { count: facilities, error: facilityError }, { count: users, error: usersError }, { data: feedback, error: feedbackError }] = await Promise.all([
        client.from("buildings").select("id", { count: "exact", head: true }).eq("campus_id", campusId),
        client.from("floors").select("id", { count: "exact", head: true }).eq("campus_id", campusId),
        client.from("facilities").select("id", { count: "exact", head: true }).eq("campus_id", campusId),
        client.from("institution_members").select("id", { count: "exact", head: true }).eq("campus_id", campusId),
        client.from("feedback").select("id,subject,status,created_at").eq("campus_id", campusId).order("created_at", { ascending: false }).limit(5),
      ]);
      for (const error of [buildingError, floorError, facilityError, usersError, feedbackError]) if (error) throw error;
      return { buildings: buildings ?? 0, floors: floors ?? 0, facilities: facilities ?? 0, users: users ?? 0, feedback: feedback ?? [] };
    },
    enabled: Boolean(campusId),
  });
  return (
    <>
      <PageTitle title="Campus overview" description="Monitor campus data, map activity, and feedback in one place." actions={<Button to={`/admin/${campusId}/map`}>Open map editor</Button>} />
      {dashboard.isLoading && <LoadingState />}
      {dashboard.error && <ErrorState error={dashboard.error} />}
      {dashboard.data && <>
        <div className="metric-grid">
          <Metric label="Buildings" value={dashboard.data.buildings} />
          <Metric label="Floors" value={dashboard.data.floors} />
          <Metric label="Facilities" value={dashboard.data.facilities} />
          <Metric label="Campus memberships" value={dashboard.data.users} />
        </div>
        <div className="dashboard-columns">
          <Card><h2>Recent campus feedback</h2>{dashboard.data.feedback.map((item) => <div className="list-row" key={item.id}><strong>{item.subject}</strong><StatusBadge>{item.status}</StatusBadge></div>)}{!dashboard.data.feedback.length && <p className="muted">No feedback has been submitted.</p>}<Button to={`/admin/${campusId}/feedback`} variant="secondary">Open feedback inbox</Button></Card>
          <Card><h2>Administration</h2><p>Manage campus records, maps, feedback, and reporting from the workspace navigation.</p><Button to={`/admin/${campusId}/buildings`} variant="secondary">Manage buildings</Button></Card>
        </div>
      </>}
    </>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <Card className="metric-card"><span className="muted">{label}</span><strong>{value.toLocaleString()}</strong></Card>;
}

export function AdminResourcePage({ resource }: { resource: AdminResource }) {
  const { campusId = "" } = useParams();
  const client = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selected, setSelected] = useState<AdminRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminRecord | null>(null);
  const [errorText, setErrorText] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const rows = useQuery({
    queryKey: ["admin-records", resource, campusId],
    queryFn: () => loadAdminRecords(resource, campusId),
    enabled: Boolean(campusId),
  });
  const invalidateCampusQueries = () => {
    void client.invalidateQueries({ queryKey: ["admin-records", resource, campusId] });
    void client.invalidateQueries({ queryKey: ["admin-overview", campusId] });
    void client.invalidateQueries({ queryKey: ["campus-buildings", campusId] });
    void client.invalidateQueries({ queryKey: ["facility-search", campusId] });
    void client.invalidateQueries({ queryKey: ["room-search", campusId] });
  };
  const save = useMutation({
    mutationFn: (values: AdminValues) => saveAdminRecord(resource, campusId, values, selected?.id),
    onSuccess: () => {
      setDialogOpen(false);
      setSelected(null);
      setErrorText("");
      invalidateCampusQueries();
    },
    onError: (error) => setErrorText(extractErrorMessage(error, "The record could not be saved.")),
  });
  const remove = useMutation({
    mutationFn: (row: AdminRecord) => deleteAdminRecord(resource, campusId, row.id),
    onSuccess: () => {
      setDeleteTarget(null);
      setDeleteError("");
      setErrorText("");
      invalidateCampusQueries();
    },
    onError: (error) => setDeleteError(extractErrorMessage(error, "The record could not be deleted.")),
  });
  if (resource === "floors") {
    return (
      <FloorsManagementView
        campusId={campusId}
        onInvalidate={invalidateCampusQueries}
      />
    );
  }
  if (resource === "users") {
    return (
      <UserManagementView
        campusId={campusId}
        onInvalidate={invalidateCampusQueries}
      />
    );
  }
  return (
    <>
      <PageTitle title={resourceTitles[resource]} description={`Manage ${resourceTitles[resource].toLowerCase()} for this campus.`} actions={
        <Button onClick={() => { setSelected(null); setErrorText(""); setDialogOpen(true); }}>Add {singularLabels[resource]}</Button>
      } />
      {errorText && <ErrorState error={errorText} />}
      {rows.isLoading && <LoadingState />}
      {rows.error && <ErrorState error={rows.error} />}
      {rows.data && !rows.data.length && <EmptyState title={`No ${resourceTitles[resource].toLowerCase()} yet`} description="Create the first record to make it available in the campus directory." />}
      {rows.data?.length ? (
        <Card className="table-card">
          <div className="table-scroll">
            <table className="responsive-table">
              <thead>
                {resource === "rooms" ? (
                  <tr><th>Room No</th><th>Name</th><th>Building</th><th>Floor</th><th>Status</th><th>Actions</th></tr>
                ) : (
                  <tr><th>Name</th><th>Details</th><th>Status</th><th>Actions</th></tr>
                )}
              </thead>
              <tbody>
                {rows.data.map((row) => (
                  <tr key={row.id}>
                    {resource === "rooms" ? (
                      <>
                        <td data-label="Room No"><span className="room-badge">{row.code || "—"}</span></td>
                        <td data-label="Name">{row.name}</td>
                        <td data-label="Building">{row.buildingName ?? "—"}</td>
                        <td data-label="Floor">{row.floorName ?? "—"}</td>
                      </>
                    ) : (
                      <>
                        <td data-label="Name">{row.name}</td>
                        <td data-label="Details">{row.detail}</td>
                      </>
                    )}
                    <td data-label="Status"><StatusBadge>{row.status}</StatusBadge></td>
                    <td className="table-actions" data-label="Actions">
                      <Button variant="secondary" onClick={() => { setSelected(row); setErrorText(""); setDialogOpen(true); }}>Edit</Button>
                      <Button variant="danger" onClick={() => { setDeleteError(""); setDeleteTarget(row); }}>Delete</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
      {dialogOpen && <AdminRecordDialog resource={resource} record={selected} campusId={campusId} busy={save.isPending} errorText={errorText} onClose={() => { setDialogOpen(false); setErrorText(""); }} onSave={(values) => save.mutate(values)} />}
      {deleteTarget && (
        <ConfirmDialog
          title={`Delete ${deleteTarget.name}?`}
          message={
            resource === "buildings"
              ? "Deleting this block will also remove its floors, rooms, facilities, and related map markers."
              : "Are you sure you want to remove this record?"
          }
          confirmLabel="Delete"
          busy={remove.isPending}
          errorText={deleteError}
          onCancel={() => { setDeleteTarget(null); setDeleteError(""); }}
          onConfirm={() => remove.mutate(deleteTarget)}
        />
      )}
    </>
  );
}

function AdminRecordDialog({
  resource,
  record,
  campusId,
  defaultRole = "student",
  busy,
  errorText,
  onClose,
  onSave,
}: {
  resource: AdminResource;
  record: AdminRecord | null;
  campusId: string;
  defaultRole?: AdminValues["role"];
  busy: boolean;
  errorText: string;
  onClose: () => void;
  onSave: (values: AdminValues) => void;
}) {
  const [buildings, setBuildings] = useState<Array<{ id: string; name: string }>>([]);
  const [floors, setFloors] = useState<Array<{ id: string; name: string; building_id: string }>>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState(record?.buildingId ?? "");
  const [dataError, setDataError] = useState("");
  useEffect(() => {
    if (!["floors", "facilities", "rooms"].includes(resource)) return;
    let active = true;
    void (async () => {
      const client = requireSupabase();
      const { data: buildingData, error: buildingError } = await client.from("buildings").select("id,name").eq("campus_id", campusId).order("name");
      if (!active) return;
      if (buildingError) { setDataError(buildingError.message); return; }
      setBuildings(buildingData);
      const { data: floorData, error: floorError } = await client.from("floors").select("id,name,building_id").eq("campus_id", campusId).order("level");
      if (!active) return;
      if (floorError) setDataError(floorError.message);
      else setFloors(floorData);
    })();
    return () => { active = false; };
  }, [campusId, resource]);
  const visibleFloors = selectedBuildingId
    ? floors.filter((item) => item.building_id === selectedBuildingId)
    : floors;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({
      name: String(form.get("name") ?? "").trim(),
      code: String(form.get("code") ?? "").trim(),
      description: String(form.get("description") ?? "").trim(),
      category: String(form.get("category") ?? "Academic").trim(),
      buildingId: String(form.get("buildingId") ?? ""),
      floorId: String(form.get("floorId") ?? ""),
      userId: String(form.get("userId") ?? "").trim(),
      role: String(form.get("role") ?? "student") as AdminValues["role"],
    });
  }
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section aria-modal="true" className="dialog form-dialog" role="dialog" onMouseDown={(event) => event.stopPropagation()}>
        <div className="section-heading compact"><h2>{record ? "Edit" : "Add"} {singularLabels[resource]}</h2><Button variant="ghost" onClick={onClose}>Close</Button></div>
        {(errorText || dataError) && <ErrorState error={errorText || dataError} />}
        <form className="form-stack" onSubmit={submit}>
          {resource === "users" ? <>
            <FormField label="Existing user's auth UUID"><input defaultValue={record?.userId ?? ""} disabled={Boolean(record)} name="userId" required /></FormField>
            <FormField label="Role"><select defaultValue={record?.role ?? defaultRole} name="role"><option value="student">Student</option><option value="faculty">Faculty</option><option value="campus_admin">Campus administrator</option></select></FormField>
          </> : <>
              <FormField label={resource === "rooms" ? "Room name" : "Name"}><input defaultValue={record?.name ?? ""} name="name" required /></FormField>
              {(resource === "buildings" || resource === "rooms") && <FormField label={resource === "rooms" ? "Room no" : "Building code"}><input defaultValue={record?.code ?? ""} name="code" required={resource === "rooms"} /></FormField>}
            {resource === "facilities" && (
              <FormField label="Category">
                <select defaultValue={record?.category ?? ""} name="category" required>
                  <option value="">Select a category</option>
                  {facilityCategories.map((item) => (
                    <option key={item} value={item}>{item === "Academic" ? "Academics" : item}</option>
                  ))}
                  {record?.category && !facilityCategories.includes(record.category) && (
                    <option value={record.category}>{record.category}</option>
                  )}
                </select>
              </FormField>
            )}
            {(resource === "floors" || resource === "rooms" || resource === "facilities") && <FormField label="Building"><select name="buildingId" required value={selectedBuildingId} onChange={(event) => setSelectedBuildingId(event.target.value)}><option value="">Select a building</option>{buildings.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FormField>}
            {resource === "rooms" && <FormField label="Floor"><select defaultValue={record?.floorId ?? ""} name="floorId" required><option value="">Select a floor</option>{visibleFloors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FormField>}
            {resource === "facilities" && <FormField label="Floor (optional)"><select defaultValue={record?.floorId ?? ""} name="floorId"><option value="">No floor</option>{visibleFloors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FormField>}
            {resource !== "floors" && <FormField label="Description"><textarea defaultValue={record?.description ?? ""} name="description" rows={3} /></FormField>}
          </>}
          <Button disabled={busy || Boolean(dataError)} type="submit">{busy ? "Saving…" : "Save"}</Button>
        </form>
      </section>
    </div>
  );
}

function FloorsManagementView({
  campusId,
  onInvalidate,
}: {
  campusId: string;
  onInvalidate: () => void;
}) {
  const queryClient = useQueryClient();
  const [selectedBuildingId, setSelectedBuildingId] = useState("");
  const [floorCountInput, setFloorCountInput] = useState("3");
  const [includeGroundFloor, setIncludeGroundFloor] = useState(true);
  const [filterBuildingId, setFilterBuildingId] = useState("all");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorText, setErrorText] = useState("");
  const [editFloor, setEditFloor] = useState<AdminRecord | null>(null);
  const [editError, setEditError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AdminRecord | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const buildingsQuery = useQuery({
    queryKey: ["admin-records", "buildings", campusId],
    queryFn: () => loadAdminRecords("buildings", campusId),
    enabled: Boolean(campusId),
  });

  const floorsQuery = useQuery({
    queryKey: ["admin-records", "floors", campusId],
    queryFn: () => loadAdminRecords("floors", campusId),
    enabled: Boolean(campusId),
  });

  const buildings = buildingsQuery.data ?? [];
  const allFloors = floorsQuery.data ?? [];
  const activeBuildingId =
    selectedBuildingId && buildings.some((b) => b.id === selectedBuildingId)
      ? selectedBuildingId
      : (buildings[0]?.id ?? "");

  const buildingFloors = allFloors.filter((item) => item.buildingId === activeBuildingId);
  const hasGroundFloor = buildingFloors.some((item) => item.level === 0);
  const parsedCount = Number.parseInt(floorCountInput, 10);
  const safeCount = Number.isFinite(parsedCount) && parsedCount > 0 ? Math.min(50, parsedCount) : 0;

  const previewFloors = activeBuildingId && safeCount > 0
    ? generateFloorSpecs({
        count: safeCount,
        includeGroundFloor: hasGroundFloor ? false : includeGroundFloor,
        existingLevels: buildingFloors.flatMap((item) => (typeof item.level === "number" ? [item.level] : [])),
        existingNames: buildingFloors.map((item) => item.name),
      })
    : [];

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-records", "floors", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["admin-records", "buildings", campusId] });
    onInvalidate();
  };

  const batchAddFloors = useMutation({
    mutationFn: async () => {
      if (!activeBuildingId) throw new Error("Select a building first.");
      if (safeCount <= 0 || previewFloors.length === 0) {
        throw new Error("Enter a valid number of floors (1 to 50).");
      }
      const client = requireSupabase();
      const { data: campus, error: campusError } = await client
        .from("campuses")
        .select("institution_id")
        .eq("id", campusId)
        .single();
      if (campusError) throw campusError;

      const payload = previewFloors.map((floor) => ({
        institution_id: campus.institution_id,
        campus_id: campusId,
        building_id: activeBuildingId,
        name: floor.name,
        level: floor.level,
        map_id: null,
      }));
      const { error } = await client.from("floors").insert(payload);
      if (error) throw error;
      return payload.length;
    },
    onSuccess: (createdCount) => {
      setErrorText("");
      setStatusMessage(`Added ${createdCount} floor${createdCount === 1 ? "" : "s"} successfully.`);
      refreshAll();
    },
    onError: (err) => {
      setStatusMessage("");
      setErrorText(extractErrorMessage(err, "Could not add floors."));
    },
  });

  const saveEdit = useMutation({
    mutationFn: (values: AdminValues) => saveAdminRecord("floors", campusId, values, editFloor?.id),
    onSuccess: () => {
      setEditFloor(null);
      setEditError("");
      setStatusMessage("Floor updated.");
      refreshAll();
    },
    onError: (err) => setEditError(extractErrorMessage(err, "Could not update floor.")),
  });

  const removeFloor = useMutation({
    mutationFn: (row: AdminRecord) => deleteAdminRecord("floors", campusId, row.id),
    onSuccess: () => {
      setDeleteTarget(null);
      setDeleteError("");
      setStatusMessage("Floor deleted.");
      refreshAll();
    },
    onError: (err) => setDeleteError(extractErrorMessage(err, "Could not delete floor.")),
  });

  const filteredRows = (
    filterBuildingId === "all"
      ? allFloors
      : allFloors.filter((item) => item.buildingId === filterBuildingId)
  ).slice().sort((a, b) => {
    const bCompare = (a.buildingName ?? "").localeCompare(b.buildingName ?? "");
    if (bCompare !== 0) return bCompare;
    return (a.level ?? 0) - (b.level ?? 0);
  });

  return (
    <>
      <PageTitle
        title="Floors"
        description="Select a building and enter how many floors to create for it."
        actions={<Button to={`/admin/${campusId}/buildings`} variant="secondary">Manage buildings</Button>}
      />
      {statusMessage && <p className="alert alert-success" role="status">{statusMessage}</p>}
      {errorText && <ErrorState error={errorText} />}
      {(buildingsQuery.error || floorsQuery.error) && (
        <ErrorState error={buildingsQuery.error ?? floorsQuery.error} />
      )}

      <Card className="form-stack">
        <h2>Add floors to a building</h2>
        {buildingsQuery.isLoading ? (
          <LoadingState label="Loading buildings…" />
        ) : !buildings.length ? (
          <EmptyState
            title="No buildings added yet"
            description="Add a building first, then select it here and enter how many floors it has."
            action={<Button to={`/admin/${campusId}/buildings`}>Add building</Button>}
          />
        ) : (
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              batchAddFloors.mutate();
            }}
          >
            <div className="route-form">
              <FormField label="Select building">
                <select
                  onChange={(event) => {
                    setSelectedBuildingId(event.target.value);
                    setErrorText("");
                  }}
                  required
                  value={activeBuildingId}
                >
                  {buildings.map((building) => {
                    const count = allFloors.filter((f) => f.buildingId === building.id).length;
                    return (
                      <option key={building.id} value={building.id}>
                        {building.name}{building.code ? ` (${building.code})` : ""} — {count} {count === 1 ? "floor" : "floors"}
                      </option>
                    );
                  })}
                </select>
              </FormField>

              <FormField label={buildingFloors.length ? "Number of floors to add" : "Number of floors"}>
                <input
                  max={50}
                  min={1}
                  onChange={(event) => setFloorCountInput(event.target.value)}
                  required
                  type="number"
                  value={floorCountInput}
                />
              </FormField>

              {!hasGroundFloor ? (
                <label className="checkbox-field">
                  <input
                    checked={includeGroundFloor}
                    onChange={(event) => setIncludeGroundFloor(event.target.checked)}
                    type="checkbox"
                  />
                  Include Ground Floor (Level 0)
                </label>
              ) : (
                <p className="form-note">
                  Appending after {buildingFloors.length} existing floor{buildingFloors.length === 1 ? "" : "s"}.
                </p>
              )}

              <Button disabled={batchAddFloors.isPending || previewFloors.length === 0} type="submit">
                {batchAddFloors.isPending
                  ? "Adding floors…"
                  : `Add ${previewFloors.length || ""} floor${previewFloors.length === 1 ? "" : "s"}`}
              </Button>
            </div>

            {previewFloors.length > 0 && (
              <div className="quick-landmarks">
                <span className="eyebrow">Floors to be created</span>
                <div className="meta-chips">
                  {previewFloors.map((floor) => (
                    <span className="meta-chip" key={floor.level}>
                      Level {floor.level}: {floor.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </form>
        )}
      </Card>

      {floorsQuery.isLoading && <LoadingState label="Loading floors…" />}
      {!floorsQuery.isLoading && allFloors.length === 0 && (
        <EmptyState
          title="No floors yet"
          description="Select a building above and enter the number of floors to create them."
        />
      )}

      {allFloors.length > 0 && (
        <Card className="table-card">
          <div className="section-heading compact" style={{ padding: "16px 16px 0" }}>
            <h2>Building floors ({filteredRows.length})</h2>
            <select
              aria-label="Filter floors by building"
              className="compact-select"
              onChange={(event) => setFilterBuildingId(event.target.value)}
              value={filterBuildingId}
            >
              <option value="all">All buildings</option>
              {buildings.map((building) => (
                <option key={building.id} value={building.id}>
                  {building.name}
                </option>
              ))}
            </select>
          </div>
          <div className="table-scroll">
            <table className="responsive-table">
              <thead>
                <tr><th>Building</th><th>Level</th><th>Floor name</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td data-label="Building">{row.buildingName ?? "—"}</td>
                    <td data-label="Level"><span className="room-badge">Level {row.level ?? 0}</span></td>
                    <td data-label="Floor name">{row.name}</td>
                    <td data-label="Status"><StatusBadge>{row.status}</StatusBadge></td>
                    <td className="table-actions" data-label="Actions">
                      <Button variant="secondary" onClick={() => { setEditFloor(row); setEditError(""); }}>Edit</Button>
                      <Button variant="danger" onClick={() => { setDeleteError(""); setDeleteTarget(row); }}>Delete</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {editFloor && (
        <AdminRecordDialog
          busy={saveEdit.isPending}
          campusId={campusId}
          errorText={editError}
          onClose={() => { setEditFloor(null); setEditError(""); }}
          onSave={(values) => saveEdit.mutate(values)}
          record={editFloor}
          resource="floors"
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          busy={removeFloor.isPending}
          confirmLabel="Delete"
          errorText={deleteError}
          message="Deleting this floor will also remove its rooms, facilities, and floor map markers."
          onCancel={() => { setDeleteTarget(null); setDeleteError(""); }}
          onConfirm={() => removeFloor.mutate(deleteTarget)}
          title={`Delete ${deleteTarget.name}?`}
        />
      )}
    </>
  );
}

type VisitorRecord = {
  id: string;
  visitor_name: string;
  email: string | null;
  phone: string | null;
  purpose: string;
  status: "active" | "checked_out" | "blocked";
  notes: string | null;
  visited_at: string;
};

function isMissingVisitorTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : "";
  const message = "message" in error ? String((error as { message?: unknown }).message ?? "") : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("campus_visitors") ||
    message.includes("Could not find the table")
  );
}

function UserManagementView({
  campusId,
  onInvalidate,
}: {
  campusId: string;
  onInvalidate: () => void;
}) {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"students" | "visitors" | "admins">("students");
  const [searchTerm, setSearchTerm] = useState("");
  const [memberDialogOpen, setMemberDialogOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<AdminRecord | null>(null);
  const [defaultMemberRole, setDefaultMemberRole] = useState<"student" | "faculty" | "campus_admin">("student");
  const [deleteMemberTarget, setDeleteMemberTarget] = useState<AdminRecord | null>(null);
  const [visitorDialogOpen, setVisitorDialogOpen] = useState(false);
  const [selectedVisitor, setSelectedVisitor] = useState<VisitorRecord | null>(null);
  const [deleteVisitorTarget, setDeleteVisitorTarget] = useState<VisitorRecord | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorText, setErrorText] = useState("");

  const campusQuery = useQuery({
    queryKey: ["campus", campusId],
    queryFn: () => getCampus(campusId),
    enabled: Boolean(campusId),
  });

  const membersQuery = useQuery({
    queryKey: ["admin-records", "users", campusId],
    queryFn: () => loadAdminRecords("users", campusId),
    enabled: Boolean(campusId),
  });

  const visitorsQuery = useQuery({
    queryKey: ["admin-visitors", campusId],
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from("campus_visitors")
        .select("id,visitor_name,email,phone,purpose,status,notes,visited_at")
        .eq("campus_id", campusId)
        .order("visited_at", { ascending: false })
        .limit(200);
      if (error) {
        if (isMissingVisitorTableError(error)) {
          return { tableMissing: true, items: [] as VisitorRecord[] };
        }
        throw error;
      }
      return {
        tableMissing: false,
        items: (data ?? []) as VisitorRecord[],
      };
    },
    enabled: Boolean(campusId),
  });

  const visitorInquiriesQuery = useQuery({
    queryKey: ["admin-visitor-inquiries", campusId],
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from("feedback")
        .select("id,subject,message,status,created_at")
        .eq("campus_id", campusId)
        .is("user_id", null)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(campusId),
  });

  const refreshUsers = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-records", "users", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["admin-visitors", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["admin-visitor-inquiries", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["campus", campusId] });
    onInvalidate();
  };

  const saveMember = useMutation({
    mutationFn: (values: AdminValues) => saveAdminRecord("users", campusId, values, selectedMember?.id),
    onSuccess: () => {
      setMemberDialogOpen(false);
      setSelectedMember(null);
      setErrorText("");
      setStatusMessage("Member saved.");
      refreshUsers();
    },
    onError: (err) => setErrorText(extractErrorMessage(err, "Could not save member.")),
  });

  const updateMemberStatus = useMutation({
    mutationFn: async ({ memberId, nextStatus }: { memberId: string; nextStatus: "active" | "suspended" }) => {
      const { error } = await requireSupabase()
        .from("institution_members")
        .update({ status: nextStatus })
        .eq("id", memberId);
      if (error) throw error;
    },
    onSuccess: () => {
      setErrorText("");
      setStatusMessage("Account status updated.");
      refreshUsers();
    },
    onError: (err) => setErrorText(extractErrorMessage(err, "Could not update member status.")),
  });

  const removeMember = useMutation({
    mutationFn: (row: AdminRecord) => deleteAdminRecord("users", campusId, row.id),
    onSuccess: () => {
      setDeleteMemberTarget(null);
      setErrorText("");
      setStatusMessage("Member removed.");
      refreshUsers();
    },
    onError: (err) => setErrorText(extractErrorMessage(err, "Could not remove member.")),
  });

  const togglePublicVisitorAccess = useMutation({
    mutationFn: async (nextPublic: boolean) => {
      const { error } = await requireSupabase()
        .from("campuses")
        .update({ is_public: nextPublic })
        .eq("id", campusId);
      if (error) throw error;
      return nextPublic;
    },
    onSuccess: (nextPublic) => {
      setErrorText("");
      setStatusMessage(nextPublic ? "Visitor portal access enabled." : "Visitor portal access disabled.");
      refreshUsers();
    },
    onError: (err) => setErrorText(extractErrorMessage(err, "Could not update visitor portal access.")),
  });

  const saveVisitor = useMutation({
    mutationFn: async (formData: FormData) => {
      const client = requireSupabase();
      const institutionId = campusQuery.data?.institution_id;
      if (!institutionId) throw new Error("Campus details unavailable.");
      const fields = {
        visitor_name: String(formData.get("visitor_name") ?? "").trim(),
        email: String(formData.get("email") ?? "").trim() || null,
        phone: String(formData.get("phone") ?? "").trim() || null,
        purpose: String(formData.get("purpose") ?? "").trim() || "Campus visit",
        status: (String(formData.get("status") ?? "active") as VisitorRecord["status"]),
        notes: String(formData.get("notes") ?? "").trim() || null,
      };
      if (!fields.visitor_name) throw new Error("Visitor name is required.");
      const res = selectedVisitor
        ? await client.from("campus_visitors").update(fields).eq("id", selectedVisitor.id).eq("campus_id", campusId)
        : await client.from("campus_visitors").insert({ ...fields, institution_id: institutionId, campus_id: campusId });
      if (res.error) throw res.error;
    },
    onSuccess: () => {
      setVisitorDialogOpen(false);
      setSelectedVisitor(null);
      setErrorText("");
      setStatusMessage("Visitor record saved.");
      refreshUsers();
    },
    onError: (err) => setErrorText(extractErrorMessage(err, "Could not save visitor.")),
  });

  const updateVisitorStatus = useMutation({
    mutationFn: async ({ visitorId, status }: { visitorId: string; status: VisitorRecord["status"] }) => {
      const { error } = await requireSupabase()
        .from("campus_visitors")
        .update({ status })
        .eq("id", visitorId)
        .eq("campus_id", campusId);
      if (error) throw error;
    },
    onSuccess: () => {
      setErrorText("");
      setStatusMessage("Visitor status updated.");
      refreshUsers();
    },
    onError: (err) => setErrorText(extractErrorMessage(err, "Could not update visitor status.")),
  });

  const removeVisitor = useMutation({
    mutationFn: async (visitorId: string) => {
      const { error } = await requireSupabase()
        .from("campus_visitors")
        .delete()
        .eq("id", visitorId)
        .eq("campus_id", campusId);
      if (error) throw error;
    },
    onSuccess: () => {
      setDeleteVisitorTarget(null);
      setErrorText("");
      setStatusMessage("Visitor removed.");
      refreshUsers();
    },
    onError: (err) => setErrorText(extractErrorMessage(err, "Could not remove visitor.")),
  });

  const allMembers = membersQuery.data ?? [];
  const studentMembers = allMembers.filter((m) => m.role === "student" || m.role === "faculty");
  const adminMembers = allMembers.filter((m) => m.role === "campus_admin");
  const visitorsList = visitorsQuery.data?.items ?? [];
  const inquiriesList = visitorInquiriesQuery.data ?? [];

  const q = searchTerm.trim().toLowerCase();
  const filteredStudents = q
    ? studentMembers.filter((m) => `${m.name} ${m.detail}`.toLowerCase().includes(q))
    : studentMembers;
  const filteredAdmins = q
    ? adminMembers.filter((m) => `${m.name} ${m.detail}`.toLowerCase().includes(q))
    : adminMembers;
  const filteredVisitors = q
    ? visitorsList.filter((v) =>
        `${v.visitor_name} ${v.email ?? ""} ${v.phone ?? ""} ${v.purpose}`.toLowerCase().includes(q),
      )
    : visitorsList;

  return (
    <>
      <PageTitle
        title="User management"
        description="Manage Students, Visitors, and Administrators separately for this campus."
        actions={
          activeTab === "visitors" ? (
            <Button
              disabled={Boolean(visitorsQuery.data?.tableMissing)}
              onClick={() => {
                setSelectedVisitor(null);
                setErrorText("");
                setVisitorDialogOpen(true);
              }}
            >
              Add visitor
            </Button>
          ) : (
            <Button
              onClick={() => {
                setSelectedMember(null);
                setDefaultMemberRole(activeTab === "admins" ? "campus_admin" : "student");
                setErrorText("");
                setMemberDialogOpen(true);
              }}
            >
              {activeTab === "admins" ? "Add administrator" : "Add student"}
            </Button>
          )
        }
      />

      <div className="metric-grid user-mgmt-metrics">
        <Metric label="Students & Faculty" value={studentMembers.length} />
        <Metric label="Visitors" value={visitorsList.length} />
        <Metric label="Visitor Inquiries" value={inquiriesList.length} />
        <Metric label="Administrators" value={adminMembers.length} />
      </div>

      {statusMessage && <p className="alert alert-success" role="status">{statusMessage}</p>}
      {errorText && <ErrorState error={errorText} />}
      {(membersQuery.error || visitorsQuery.error || visitorInquiriesQuery.error) && (
        <ErrorState error={membersQuery.error ?? visitorsQuery.error ?? visitorInquiriesQuery.error} />
      )}

      <Card className="user-mgmt-toolbar">
        <div className="user-mgmt-tabs" role="tablist" aria-label="User management groups">
          <button
            aria-selected={activeTab === "students"}
            className={`user-tab-btn ${activeTab === "students" ? "active" : ""}`}
            onClick={() => setActiveTab("students")}
            role="tab"
            type="button"
          >
            Students ({studentMembers.length})
          </button>
          <button
            aria-selected={activeTab === "visitors"}
            className={`user-tab-btn ${activeTab === "visitors" ? "active" : ""}`}
            onClick={() => setActiveTab("visitors")}
            role="tab"
            type="button"
          >
            Visitors ({visitorsList.length + inquiriesList.length})
          </button>
          <button
            aria-selected={activeTab === "admins"}
            className={`user-tab-btn ${activeTab === "admins" ? "active" : ""}`}
            onClick={() => setActiveTab("admins")}
            role="tab"
            type="button"
          >
            Administrators ({adminMembers.length})
          </button>
        </div>
        <input
          aria-label="Filter users by name, email, or purpose"
          className="user-mgmt-search"
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder={`Search ${activeTab}…`}
          value={searchTerm}
        />
      </Card>

      {activeTab === "students" && (
        <>
          {membersQuery.isLoading && <LoadingState label="Loading students…" />}
          {!membersQuery.isLoading && !filteredStudents.length ? (
            <EmptyState
              title="No students found"
              description="Students who register through the Student Login portal or are added by an administrator will appear here."
            />
          ) : (
            <Card className="table-card">
              <div className="table-scroll">
                <table className="responsive-table">
                  <thead>
                    <tr><th>Name</th><th>Details</th><th>Role</th><th>Status</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((row) => (
                      <tr key={row.id}>
                        <td data-label="Name">{row.name}</td>
                        <td data-label="Details">{row.detail}</td>
                        <td data-label="Role"><span className="category-badge">{row.role === "faculty" ? "Faculty" : "Student"}</span></td>
                        <td data-label="Status"><StatusBadge>{row.status}</StatusBadge></td>
                        <td className="table-actions" data-label="Actions">
                          <Button variant="secondary" onClick={() => { setSelectedMember(row); setErrorText(""); setMemberDialogOpen(true); }}>Edit</Button>
                          <Button
                            disabled={updateMemberStatus.isPending}
                            variant="secondary"
                            onClick={() =>
                              updateMemberStatus.mutate({
                                memberId: row.id,
                                nextStatus: row.status === "suspended" ? "active" : "suspended",
                              })
                            }
                          >
                            {row.status === "suspended" ? "Activate" : "Suspend"}
                          </Button>
                          <Button variant="danger" onClick={() => setDeleteMemberTarget(row)}>Remove</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {activeTab === "visitors" && (
        <div className="simple-map-stack">
          <Card className="visitor-access-card">
            <div>
              <h2>Public visitor portal access</h2>
              <p className="muted">
                Control whether campus visitors can browse maps, buildings, and directions without signing in.
              </p>
            </div>
            <div className="simple-node-row-actions">
              <StatusBadge>{campusQuery.data?.is_public ? "Public access ON" : "Private"}</StatusBadge>
              <Button
                disabled={togglePublicVisitorAccess.isPending || !campusQuery.data}
                onClick={() => togglePublicVisitorAccess.mutate(!campusQuery.data?.is_public)}
                variant="secondary"
              >
                {campusQuery.data?.is_public ? "Disable visitor access" : "Enable visitor access"}
              </Button>
            </div>
          </Card>

          {visitorsQuery.data?.tableMissing ? (
            <Card>
              <h2>Visitor passes &amp; check-ins</h2>
              <p className="muted">
                Run migration <code>202612110011_visitor_management_and_sync.sql</code> in Supabase to enable visitor pass logging and visitor status management.
              </p>
            </Card>
          ) : visitorsQuery.isLoading ? (
            <LoadingState label="Loading visitors…" />
          ) : !filteredVisitors.length ? (
            <EmptyState
              title="No visitor records yet"
              description="Visitors entering via the Visitor portal or added manually here will appear in this list."
            />
          ) : (
            <Card className="table-card">
              <div className="section-heading compact" style={{ padding: "16px 16px 0" }}>
                <h2>Visitor check-ins ({filteredVisitors.length})</h2>
              </div>
              <div className="table-scroll">
                <table className="responsive-table">
                  <thead>
                    <tr><th>Visitor</th><th>Contact</th><th>Purpose</th><th>Status</th><th>Visited</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {filteredVisitors.map((visitor) => (
                      <tr key={visitor.id}>
                        <td data-label="Visitor"><strong>{visitor.visitor_name}</strong></td>
                        <td data-label="Contact">{visitor.email || visitor.phone || "Self-service visitor"}</td>
                        <td data-label="Purpose">{visitor.purpose}</td>
                        <td data-label="Status"><StatusBadge>{visitor.status}</StatusBadge></td>
                        <td data-label="Visited">{new Date(visitor.visited_at).toLocaleString()}</td>
                        <td className="table-actions" data-label="Actions">
                          <Button
                            variant="secondary"
                            onClick={() => {
                              setSelectedVisitor(visitor);
                              setErrorText("");
                              setVisitorDialogOpen(true);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            disabled={updateVisitorStatus.isPending}
                            variant="secondary"
                            onClick={() =>
                              updateVisitorStatus.mutate({
                                visitorId: visitor.id,
                                status: visitor.status === "active" ? "checked_out" : "active",
                              })
                            }
                          >
                            {visitor.status === "active" ? "Check out" : "Activate"}
                          </Button>
                          <Button variant="danger" onClick={() => setDeleteVisitorTarget(visitor)}>Delete</Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card>
            <div className="section-heading compact">
              <h2>Visitor desk inquiries ({inquiriesList.length})</h2>
              <Button to={`/admin/${campusId}/feedback`} variant="secondary">All feedback</Button>
            </div>
            {!inquiriesList.length ? (
              <p className="muted">No anonymous visitor inquiries submitted yet.</p>
            ) : (
              inquiriesList.map((inq) => (
                <div className="list-row" key={inq.id}>
                  <div>
                    <strong>{inq.subject}</strong>
                    <p>{inq.message}</p>
                    <small className="muted">{new Date(inq.created_at).toLocaleDateString()}</small>
                  </div>
                  <StatusBadge>{inq.status}</StatusBadge>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {activeTab === "admins" && (
        <>
          {membersQuery.isLoading && <LoadingState label="Loading administrators…" />}
          {!membersQuery.isLoading && !filteredAdmins.length ? (
            <EmptyState
              title="No administrators found"
              description="Add an administrator to help manage this campus."
            />
          ) : (
            <Card className="table-card">
              <div className="table-scroll">
                <table className="responsive-table">
                  <thead>
                    <tr><th>Name</th><th>Details</th><th>Status</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {filteredAdmins.map((row) => {
                      const isSelf = row.userId === currentUser?.id;
                      return (
                        <tr key={row.id}>
                          <td data-label="Name">
                            {row.name} {isSelf && <span className="category-badge">You</span>}
                          </td>
                          <td data-label="Details">{row.detail}</td>
                          <td data-label="Status"><StatusBadge>{row.status}</StatusBadge></td>
                          <td className="table-actions" data-label="Actions">
                            <Button
                              disabled={isSelf}
                              variant="secondary"
                              onClick={() => { setSelectedMember(row); setErrorText(""); setMemberDialogOpen(true); }}
                            >
                              Edit
                            </Button>
                            <Button
                              disabled={isSelf || updateMemberStatus.isPending}
                              variant="secondary"
                              onClick={() =>
                                updateMemberStatus.mutate({
                                  memberId: row.id,
                                  nextStatus: row.status === "suspended" ? "active" : "suspended",
                                })
                              }
                            >
                              {row.status === "suspended" ? "Activate" : "Suspend"}
                            </Button>
                            <Button
                              disabled={isSelf}
                              variant="danger"
                              onClick={() => setDeleteMemberTarget(row)}
                            >
                              Remove
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {memberDialogOpen && (
        <AdminRecordDialog
          busy={saveMember.isPending}
          campusId={campusId}
          defaultRole={defaultMemberRole}
          errorText={errorText}
          onClose={() => { setMemberDialogOpen(false); setErrorText(""); }}
          onSave={(values) => saveMember.mutate(values)}
          record={selectedMember}
          resource="users"
        />
      )}

      {visitorDialogOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setVisitorDialogOpen(false)}>
          <section aria-modal="true" className="dialog form-dialog" role="dialog" onMouseDown={(event) => event.stopPropagation()}>
            <div className="section-heading compact">
              <h2>{selectedVisitor ? "Edit visitor" : "Add visitor"}</h2>
              <Button variant="ghost" onClick={() => setVisitorDialogOpen(false)}>Close</Button>
            </div>
            <form
              className="form-stack"
              onSubmit={(event) => {
                event.preventDefault();
                saveVisitor.mutate(new FormData(event.currentTarget));
              }}
            >
              <FormField label="Visitor name">
                <input defaultValue={selectedVisitor?.visitor_name ?? ""} name="visitor_name" required />
              </FormField>
              <FormField label="Email (optional)">
                <input defaultValue={selectedVisitor?.email ?? ""} name="email" type="email" />
              </FormField>
              <FormField label="Phone (optional)">
                <input defaultValue={selectedVisitor?.phone ?? ""} name="phone" />
              </FormField>
              <FormField label="Purpose of visit">
                <input defaultValue={selectedVisitor?.purpose ?? "Campus tour / Enquiry"} name="purpose" required />
              </FormField>
              <FormField label="Status">
                <select defaultValue={selectedVisitor?.status ?? "active"} name="status">
                  <option value="active">Active</option>
                  <option value="checked_out">Checked out</option>
                  <option value="blocked">Blocked</option>
                </select>
              </FormField>
              <FormField label="Notes (optional)">
                <textarea defaultValue={selectedVisitor?.notes ?? ""} name="notes" rows={2} />
              </FormField>
              <Button disabled={saveVisitor.isPending} type="submit">
                {saveVisitor.isPending ? "Saving…" : "Save visitor"}
              </Button>
            </form>
          </section>
        </div>
      )}

      {deleteMemberTarget && (
        <ConfirmDialog
          busy={removeMember.isPending}
          confirmLabel="Remove"
          errorText={errorText}
          message={`Remove ${deleteMemberTarget.name} from this campus?`}
          onCancel={() => setDeleteMemberTarget(null)}
          onConfirm={() => removeMember.mutate(deleteMemberTarget)}
          title={`Remove ${deleteMemberTarget.name}?`}
        />
      )}

      {deleteVisitorTarget && (
        <ConfirmDialog
          busy={removeVisitor.isPending}
          confirmLabel="Delete"
          errorText={errorText}
          message={`Delete visitor pass for ${deleteVisitorTarget.visitor_name}?`}
          onCancel={() => setDeleteVisitorTarget(null)}
          onConfirm={() => removeVisitor.mutate(deleteVisitorTarget.id)}
          title={`Delete ${deleteVisitorTarget.visitor_name}?`}
        />
      )}
    </>
  );
}

export function MapManagementPage() {
  const { campusId = "" } = useParams();
  const queryClient = useQueryClient();
  const [selectedMapId, setSelectedMapId] = useState("");
  const [mapType, setMapType] = useState<"outdoor" | "floor">("outdoor");
  const [floorId, setFloorId] = useState("");
  const [routeNodeLabel, setRouteNodeLabel] = useState("");
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingNodeName, setEditingNodeName] = useState("");
  const [message, setMessage] = useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const campus = useQuery({ queryKey: ["campus", campusId], queryFn: () => getCampus(campusId) });
  const data = useQuery({
    queryKey: ["admin-maps", campusId],
    queryFn: async () => {
      const client = requireSupabase();
      const [
        { data: maps, error: mapError },
        { data: floors, error: floorError },
      ] = await Promise.all([
        client.from("campus_maps").select("*").eq("campus_id", campusId).order("created_at", { ascending: false }),
        client.from("floors").select("id,name,level,building_id").eq("campus_id", campusId).order("level"),
      ]);
      if (mapError) throw mapError;
      if (floorError) throw floorError;
      return { maps, floors };
    },
    enabled: Boolean(campusId),
  });
  const selectedMap = data.data?.maps.find((item) => item.id === selectedMapId) ?? data.data?.maps[0];
  const image = useQuery({
    queryKey: ["map-image", selectedMap?.image_path],
    queryFn: () => getMapImageUrl(selectedMap!.image_path!),
    enabled: Boolean(selectedMap?.image_path),
  });
  const markers = useQuery({
    queryKey: ["map-markers", selectedMap?.id],
    queryFn: () => listMapMarkers(selectedMap!.id),
    enabled: Boolean(selectedMap?.id),
  });
  const routeNodes = useQuery({
    queryKey: ["admin-route-nodes", selectedMap?.id],
    queryFn: async () => {
      const { data: rows, error } = await requireSupabase().from("route_nodes").select("*")
        .eq("map_id", selectedMap!.id).order("created_at");
      if (error) throw error;
      return rows;
    },
    enabled: Boolean(selectedMap?.id),
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-maps", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["campus-map", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["map-markers", selectedMap?.id] });
    void queryClient.invalidateQueries({ queryKey: ["admin-route-nodes", selectedMap?.id] });
    void queryClient.invalidateQueries({ queryKey: ["admin-route-edges", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["route-graph", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["route-map", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["campus-buildings", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["admin-records", "buildings", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["admin-overview", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["home-map-nodes"] });
    void queryClient.invalidateQueries({ queryKey: ["campus-ai-context"] });
  };
  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!campus.data) throw new Error("Campus details are unavailable.");
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Upload a PNG, JPEG, or WebP map image.");
      if (file.size > 10 * 1024 * 1024) throw new Error("Map images must be 10 MB or smaller.");
      if (mapType === "floor" && !floorId) throw new Error("Choose a floor before uploading an indoor map.");

      const dims = await readImageDimensions(file);
      const path = `${campus.data.institution_id}/${campusId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const client = requireSupabase();
      const { error: uploadError } = await client.storage.from("campus-maps").upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      const targetFloorId = mapType === "floor" ? floorId : null;
      const { data: map, error } = await client.from("campus_maps").insert({
        institution_id: campus.data.institution_id,
        campus_id: campusId,
        floor_id: targetFloorId,
        name: file.name,
        map_type: mapType,
        image_path: path,
        image_width: dims.width,
        image_height: dims.height,
        is_public: false,
        is_published: false,
      }).select("id").single();
      if (error) {
        const { error: cleanupError } = await client.storage.from("campus-maps").remove([path]);
        if (cleanupError) throw new Error(`${error.message}; uploaded file cleanup failed: ${cleanupError.message}`);
        throw error;
      }

      const { error: publishError } = await client.rpc("publish_campus_map", { target_map_id: map.id });
      if (publishError) throw publishError;
      return map.id;
    },
    onSuccess: (mapId) => {
      setSelectedMapId(mapId);
      setMessage("Map uploaded and published. Click anywhere on the map to add nodes.");
      refresh();
    },
    onError: (error) => setMessage(`Could not upload map: ${error instanceof Error ? error.message : "unexpected upload error."}`),
  });
  const publish = useMutation({
    mutationFn: async () => {
      if (!selectedMap) throw new Error("Select a map first.");
      const { error } = await requireSupabase().rpc("publish_campus_map", { target_map_id: selectedMap.id });
      if (error) throw error;
    },
    onSuccess: () => { setMessage("Map published."); refresh(); },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not publish map."),
  });
  const deleteMap = useMutation({
    mutationFn: async () => {
      if (!selectedMap) throw new Error("Select a map first.");
      const client = requireSupabase();
      const { error: floorUnlinkError } = await client
        .from("floors")
        .update({ map_id: null })
        .eq("map_id", selectedMap.id);
      if (floorUnlinkError) throw floorUnlinkError;

      const { data: nodesToDelete, error: nodesFetchError } = await client
        .from("route_nodes")
        .select("id")
        .eq("map_id", selectedMap.id);
      if (nodesFetchError) throw nodesFetchError;

      const nodeIds = (nodesToDelete ?? []).map((item) => item.id);
      if (nodeIds.length > 0) {
        const { error: fromEdgesError } = await client.from("route_edges").delete().in("from_node_id", nodeIds);
        if (fromEdgesError) throw fromEdgesError;
        const { error: toEdgesError } = await client.from("route_edges").delete().in("to_node_id", nodeIds);
        if (toEdgesError) throw toEdgesError;
        const { error: nodesDeleteError } = await client.from("route_nodes").delete().eq("map_id", selectedMap.id);
        if (nodesDeleteError) throw nodesDeleteError;
      }

      const { error: markersDeleteError } = await client.from("map_markers").delete().eq("map_id", selectedMap.id);
      if (markersDeleteError) throw markersDeleteError;

      const { error: mapDeleteError } = await client.from("campus_maps").delete().eq("id", selectedMap.id);
      if (mapDeleteError) throw mapDeleteError;

      if (selectedMap.image_path) {
        await client.storage.from("campus-maps").remove([selectedMap.image_path]);
      }
    },
    onSuccess: () => {
      setDeleteConfirmOpen(false);
      setDeleteError("");
      setSelectedMapId("");
      setMessage("Map deleted.");
      void queryClient.invalidateQueries({ queryKey: ["campus-map", campusId] });
      refresh();
    },
    onError: (err) => setDeleteError(err instanceof Error ? err.message : "Could not delete map."),
  });
  const touchCampusMap = async (mapId: string) => {
    const table = requireSupabase().from("campus_maps");
    if (typeof table.update !== "function") return;
    await table.update({ updated_at: new Date().toISOString() }).eq("id", mapId);
  };
  const addNode = useMutation({
    mutationFn: async (point: { x: number; y: number }) => {
      if (!selectedMap || !campus.data) throw new Error("Upload or select a map first.");
      const nextIndex = (routeNodes.data?.length ?? 0) + 1;
      const { error } = await requireSupabase().from("route_nodes").insert({
        institution_id: campus.data.institution_id,
        campus_id: campusId,
        map_id: selectedMap.id,
        building_id: selectedMap.floor_id
          ? data.data?.floors.find((floor) => floor.id === selectedMap.floor_id)?.building_id ?? null
          : null,
        floor_id: selectedMap.floor_id,
        marker_id: null,
        label: routeNodeLabel.trim() || `Node ${nextIndex}`,
        node_type: "entrance",
        x: Math.max(0, Math.min(1, point.x)),
        y: Math.max(0, Math.min(1, point.y)),
      });
      if (error) throw error;
      await touchCampusMap(selectedMap.id);
    },
    onSuccess: () => {
      setRouteNodeLabel("");
      setMessage("Node added.");
      refresh();
    },
    onError: (error) => setMessage(`Could not add node: ${error instanceof Error ? error.message : "unexpected error."}`),
  });
  const moveNode = useMutation({
    mutationFn: async ({ nodeId, point }: { nodeId: string; point: { x: number; y: number } }) => {
      const { error } = await requireSupabase().from("route_nodes").update({
        x: point.x,
        y: point.y,
      }).eq("id", nodeId).eq("campus_id", campusId);
      if (error) throw error;
      if (selectedMap) await touchCampusMap(selectedMap.id);
    },
    onSuccess: () => {
      setMessage("Node position updated.");
      refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not move node."),
  });
  const moveMarker = useMutation({
    mutationFn: async ({ markerId, point }: { markerId: string; point: { x: number; y: number } }) => {
      const { error } = await requireSupabase().from("map_markers").update({
        x: point.x,
        y: point.y,
      }).eq("id", markerId).eq("campus_id", campusId);
      if (error) throw error;
      if (selectedMap) await touchCampusMap(selectedMap.id);
    },
    onSuccess: () => {
      setMessage("Marker position updated.");
      refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not move marker."),
  });
  const renameNode = useMutation({
    mutationFn: async ({ nodeId, label }: { nodeId: string; label: string }) => {
      const trimmed = label.trim();
      if (!trimmed) throw new Error("Node name cannot be empty.");
      const targetNode = routeNodes.data?.find((item) => item.id === nodeId);
      const { error } = await requireSupabase().from("route_nodes").update({
        label: trimmed,
      }).eq("id", nodeId).eq("campus_id", campusId);
      if (error) throw error;
      if (targetNode?.building_id) {
        await syncBuildingLabelOnRename(campusId, targetNode.building_id, trimmed);
      }
      if (selectedMap) await touchCampusMap(selectedMap.id);
    },
    onSuccess: () => {
      setEditingNodeId(null);
      setEditingNodeName("");
      setMessage("Node name updated.");
      refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not rename node."),
  });
  const toggleNodeBuilding = useMutation({
    mutationFn: async ({ nodeId, isBuilding }: { nodeId: string; isBuilding: boolean }) => {
      if (!campus.data) throw new Error("Campus details are unavailable.");
      const targetNode = routeNodes.data?.find((item) => item.id === nodeId);
      if (!targetNode) throw new Error("Node not found.");
      await syncNodeBuildingStatus({
        campusId,
        institutionId: campus.data.institution_id,
        nodeId: targetNode.id,
        label: targetNode.label ?? "Campus Building",
        isBuilding,
        currentBuildingId: targetNode.building_id ?? null,
      });
      if (selectedMap) await touchCampusMap(selectedMap.id);
      return isBuilding;
    },
    onSuccess: (isBuilding) => {
      setMessage(
        isBuilding
          ? "Node declared as a building and synced with Buildings."
          : "Node marked as not a building and synced.",
      );
      refresh();
    },
    onError: (error) =>
      setMessage(error instanceof Error ? error.message : "Could not update building status."),
  });
  const renameMarker = useMutation({
    mutationFn: async ({ markerId, label }: { markerId: string; label: string }) => {
      const trimmed = label.trim();
      if (!trimmed) throw new Error("Node name cannot be empty.");
      const { error } = await requireSupabase().from("map_markers").update({
        label: trimmed,
      }).eq("id", markerId).eq("campus_id", campusId);
      if (error) throw error;
      if (selectedMap) await touchCampusMap(selectedMap.id);
    },
    onSuccess: () => {
      setMessage("Marker name updated.");
      refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not rename marker."),
  });
  const removeNode = useMutation({
    mutationFn: async (nodeId: string) => {
      const client = requireSupabase();
      const targetNode = routeNodes.data?.find((item) => item.id === nodeId);
      const { error: edgeFromError } = await client.from("route_edges").delete().eq("from_node_id", nodeId).eq("campus_id", campusId);
      if (edgeFromError) throw edgeFromError;
      const { error: edgeToError } = await client.from("route_edges").delete().eq("to_node_id", nodeId).eq("campus_id", campusId);
      if (edgeToError) throw edgeToError;
      const { error } = await client.from("route_nodes").delete().eq("id", nodeId).eq("campus_id", campusId);
      if (error) throw error;
      if (targetNode?.building_id) {
        await cleanupBuildingAfterNodeRemoval(campusId, targetNode.building_id);
      }
      if (selectedMap) await touchCampusMap(selectedMap.id);
    },
    onSuccess: () => {
      setMessage("Node deleted.");
      refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not delete node."),
  });
  const removeMarker = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from("map_markers").delete().eq("id", id);
      if (error) throw error;
      if (selectedMap) await touchCampusMap(selectedMap.id);
    },
    onSuccess: () => {
      setMessage("Marker deleted.");
      refresh();
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not delete marker."),
  });
  const clearAllNodes = useMutation({
    mutationFn: async () => {
      if (!selectedMap) return;
      const client = requireSupabase();
      const ids = (routeNodes.data ?? []).map((item) => item.id);
      if (ids.length > 0) {
        const { error: fromError } = await client.from("route_edges").delete().in("from_node_id", ids);
        if (fromError) throw fromError;
        const { error: toError } = await client.from("route_edges").delete().in("to_node_id", ids);
        if (toError) throw toError;
        const { error: delError } = await client.from("route_nodes").delete().eq("map_id", selectedMap.id);
        if (delError) throw delError;
        await touchCampusMap(selectedMap.id);
      }
    },
    onSuccess: () => {
      setMessage("All nodes deleted from this map.");
      refresh();
    },
    onError: (err) => setMessage(err instanceof Error ? err.message : "Could not clear nodes."),
  });

  const displayMarkers = mergeMapDisplayMarkers(markers.data ?? [], routeNodes.data ?? []);
  const latestMapUpdatedText = formatMapTimestamp(
    getLatestMapTimestamp(selectedMap, markers.data ?? [], routeNodes.data ?? []),
  );

  if (data.isLoading || campus.isLoading) return <LoadingState />;
  if (data.error || campus.error || routeNodes.error) return <ErrorState error={data.error ?? campus.error ?? routeNodes.error} />;
  return (
    <>
      <PageTitle
        title="Map management"
        description="Upload a campus map, then click on the map to add nodes or delete existing ones."
      />
      <div className="simple-map-stack">
        <Card className="form-stack">
          {message && (
            <p className={message.includes("failed") || message.includes("Could not") ? "alert alert-error" : "alert alert-success"} role="status">
              {message}
            </p>
          )}
          <div className="simple-map-upload-row">
            <FormField label="Map type">
              <select onChange={(event) => setMapType(event.target.value as "outdoor" | "floor")} value={mapType}>
                <option value="outdoor">Outdoor campus map</option>
                <option value="floor">Indoor floor map</option>
              </select>
            </FormField>
            {mapType === "floor" && (
              <FormField label="Floor">
                <select onChange={(event) => setFloorId(event.target.value)} value={floorId}>
                  <option value="">Choose a floor</option>
                  {data.data?.floors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}
                </select>
              </FormField>
            )}
            <FormField label="Upload map image (PNG, JPEG, WebP · max 10 MB)">
              <input
                accept="image/png,image/jpeg,image/webp"
                type="file"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) upload.mutate(file);
                  event.currentTarget.value = "";
                }}
              />
            </FormField>
          </div>
          {upload.isPending && <LoadingState label="Uploading map…" />}

          {data.data?.maps.length ? (
            <div className="simple-map-select-row">
              <FormField label="Active map">
                <select value={selectedMap?.id ?? ""} onChange={(event) => setSelectedMapId(event.target.value)}>
                  {data.data.maps.map((map) => (
                    <option key={map.id} value={map.id}>
                      {map.name} · {map.map_type === "floor" ? "Floor" : "Outdoor"} · {map.is_published ? "Published" : "Draft"}
                    </option>
                  ))}
                </select>
              </FormField>
              <div className="form-actions align-end">
                <StatusBadge>{selectedMap?.is_published ? "Published" : "Draft"}</StatusBadge>
                {latestMapUpdatedText && (
                  <span className="meta-chip">Updated {latestMapUpdatedText}</span>
                )}
                {selectedMap && !selectedMap.is_published && (
                  <Button disabled={!selectedMap.image_path || publish.isPending} onClick={() => publish.mutate()}>
                    Publish map
                  </Button>
                )}
                <Button
                  disabled={!selectedMap || deleteMap.isPending}
                  onClick={() => { setDeleteError(""); setDeleteConfirmOpen(true); }}
                  variant="danger"
                >
                  Delete map
                </Button>
              </div>
            </div>
          ) : (
            <EmptyState title="No campus map yet" description="Upload a map image above to start adding nodes." />
          )}
        </Card>

        {selectedMap && (
          <Card className="form-stack">
            <div className="simple-node-toolbar">
              <FormField label="Node name (optional)">
                <input
                  onChange={(event) => setRouteNodeLabel(event.target.value)}
                  placeholder="e.g. Main Gate, Library (auto-named if blank)"
                  value={routeNodeLabel}
                />
              </FormField>
            </div>
            <p className="muted simple-map-hint">
              Click anywhere on the map to add a node. Click an existing node to edit its name or delete it, or drag it to move.
            </p>
            {image.isLoading && <LoadingState label="Loading map preview…" />}
            {image.error && <ErrorState error={image.error} />}
            {image.data && markers.data && routeNodes.data && (
              <MapCanvas
                imageHeight={selectedMap?.image_height}
                imageUrl={image.data}
                imageWidth={selectedMap?.image_width}
                markers={displayMarkers}
                onMapClick={(point) => addNode.mutate(point)}
                onMarkerDelete={(id) => (id.startsWith("route:")
                  ? removeNode.mutate(id.slice(6))
                  : removeMarker.mutate(id))}
                onMarkerMove={(id, point) => (id.startsWith("route:")
                  ? moveNode.mutate({ nodeId: id.slice(6), point })
                  : moveMarker.mutate({ markerId: id, point }))}
                onMarkerRename={(id, label) => (id.startsWith("route:")
                  ? renameNode.mutate({ nodeId: id.slice(6), label })
                  : renameMarker.mutate({ markerId: id, label }))}
                onToggleBuilding={(id, isBuilding) => {
                  if (id.startsWith("route:")) {
                    toggleNodeBuilding.mutate({ nodeId: id.slice(6), isBuilding });
                  }
                }}
                tall
              />
            )}

            <div className="marker-list">
              <div className="section-heading compact">
                <h2>Nodes ({routeNodes.data?.length ?? 0})</h2>
                {(routeNodes.data?.length ?? 0) > 0 && (
                  <Button
                    disabled={clearAllNodes.isPending}
                    onClick={() => clearAllNodes.mutate()}
                    variant="secondary"
                  >
                    Delete all nodes
                  </Button>
                )}
              </div>
              {routeNodes.data?.map((node) => {
                const isBuilding = Boolean(node.building_id);
                return (
                <div className="list-row node-list-row" key={node.id}>
                  {editingNodeId === node.id ? (
                    <div className="node-edit-stack">
                      <form
                        className="simple-node-edit-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          renameNode.mutate({ nodeId: node.id, label: editingNodeName });
                        }}
                      >
                        <input
                          aria-label="Edit node name"
                          onChange={(event) => setEditingNodeName(event.target.value)}
                          required
                          value={editingNodeName}
                        />
                        <div className="simple-node-row-actions">
                          <Button disabled={renameNode.isPending} type="submit">
                            Save
                          </Button>
                          <Button
                            onClick={() => {
                              setEditingNodeId(null);
                              setEditingNodeName("");
                            }}
                            variant="secondary"
                          >
                            Cancel
                          </Button>
                          <Button
                            disabled={removeNode.isPending}
                            onClick={() => removeNode.mutate(node.id)}
                            variant="danger"
                          >
                            Delete
                          </Button>
                        </div>
                      </form>
                      <div className="node-building-declare-row" role="group" aria-label={`Building status for ${node.label ?? "Node"}`}>
                        <span className="muted">Declare as building:</span>
                        <Button
                          disabled={toggleNodeBuilding.isPending}
                          onClick={() => toggleNodeBuilding.mutate({ nodeId: node.id, isBuilding: true })}
                          variant={isBuilding ? "primary" : "secondary"}
                        >
                          Building
                        </Button>
                        <Button
                          disabled={toggleNodeBuilding.isPending}
                          onClick={() => toggleNodeBuilding.mutate({ nodeId: node.id, isBuilding: false })}
                          variant={!isBuilding ? "primary" : "secondary"}
                        >
                          Not a building
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="node-info-col">
                        <span>
                          <strong>{node.label ?? "Node"}</strong> · {Math.round(node.x * 100)}%, {Math.round(node.y * 100)}%
                          {" "}
                          <StatusBadge>{isBuilding ? "Building" : "Not a building"}</StatusBadge>
                        </span>
                        <div className="node-building-declare-row" role="group" aria-label={`Building status for ${node.label ?? "Node"}`}>
                          <Button
                            disabled={toggleNodeBuilding.isPending}
                            onClick={() => toggleNodeBuilding.mutate({ nodeId: node.id, isBuilding: !isBuilding })}
                            variant="secondary"
                          >
                            {isBuilding ? "Mark as not a building" : "Declare as building"}
                          </Button>
                        </div>
                      </div>
                      <div className="simple-node-row-actions">
                        <Button
                          onClick={() => {
                            setEditingNodeId(node.id);
                            setEditingNodeName(node.label ?? "Node");
                          }}
                          variant="secondary"
                        >
                          Edit
                        </Button>
                        <Button
                          disabled={removeNode.isPending}
                          onClick={() => removeNode.mutate(node.id)}
                          variant="danger"
                        >
                          Delete
                        </Button>
                      </div>
                    </>
                  )}
                </div>
                );
              })}
              {!routeNodes.data?.length && (
                <p className="muted">No nodes yet. Click anywhere on the map above to add a node.</p>
              )}
            </div>

            {(markers.data?.length ?? 0) > 0 && (
              <div className="marker-list">
                <h2>Other markers ({markers.data?.length})</h2>
                {markers.error && <ErrorState error={markers.error} />}
                {markers.data?.map((marker) => (
                  <div className="list-row" key={marker.id}>
                    <span>{marker.label} · {Math.round(marker.x * 100)}%, {Math.round(marker.y * 100)}%</span>
                    <Button disabled={removeMarker.isPending} onClick={() => removeMarker.mutate(marker.id)} variant="danger">
                      Delete
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
      {deleteConfirmOpen && selectedMap && (
        <ConfirmDialog
          busy={deleteMap.isPending}
          confirmLabel="Delete map"
          errorText={deleteError}
          message={`Delete "${selectedMap.name}" along with all saved nodes and uploaded map file?`}
          onCancel={() => { setDeleteConfirmOpen(false); setDeleteError(""); }}
          onConfirm={() => deleteMap.mutate()}
          title={`Delete ${selectedMap.name}?`}
        />
      )}
    </>
  );
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return createImageBitmap(file).then((bitmap) => {
    const result = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return result;
  });
}

export function QrManagementPage() {
  const websiteUrl = typeof window !== "undefined" ? `${window.location.origin}/` : "/";
  const qrContainerRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);

  function triggerDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function getThemedPosterSvgMarkup() {
    const svg = qrContainerRef.current?.querySelector("svg");
    if (!svg) return null;
    return buildWebsiteQrPosterSvg(svg);
  }

  function handleDownloadSvg() {
    const posterSvg = getThemedPosterSvgMarkup();
    if (!posterSvg) return;
    const blob = new Blob([posterSvg], { type: "image/svg+xml;charset=utf-8" });
    triggerDownload(blob, "reva-campus-facility-finder-qr-poster.svg");
  }

  async function handleDownloadPng() {
    const posterSvg = getThemedPosterSvgMarkup();
    if (!posterSvg) return;
    try {
      const pngBlob = await renderPosterSvgToPngBlob(posterSvg);
      triggerDownload(pngBlob, "reva-campus-facility-finder-qr-poster.png");
    } catch {
      handleDownloadSvg();
    }
  }

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(websiteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function handlePrintPoster() {
    window.print();
  }

  return (
    <>
      <div className="no-print">
        <PageTitle
          eyebrow="REVA UNIVERSITY"
          title="Website QR code"
          description="Share or print this QR poster so students, visitors, and staff can open Campus Facility Finder on their phone."
        />
      </div>
      <WebsiteQrPoster
        copied={copied}
        onCopyUrl={() => void handleCopyUrl()}
        onDownloadPng={() => void handleDownloadPng()}
        onDownloadSvg={handleDownloadSvg}
        onPrintPoster={handlePrintPoster}
        qrContainerRef={qrContainerRef}
        websiteUrl={websiteUrl}
      />
    </>
  );
}

export function ReportsPage() {
  const { campusId = "" } = useParams();
  const query = useQuery({
    queryKey: ["admin-reports", campusId],
    queryFn: async () => {
      const client = requireSupabase();
      const [{ data: facilities, error: facilitiesError }, { data: feedback, error: feedbackError }] = await Promise.all([
        client.from("facilities").select("category").eq("campus_id", campusId).limit(5000),
        client.from("feedback").select("status,created_at").eq("campus_id", campusId).limit(5000),
      ]);
      if (facilitiesError) throw facilitiesError;
      if (feedbackError) throw feedbackError;
      const categories = new Map<string, number>();
      for (const facility of facilities) categories.set(facility.category, (categories.get(facility.category) ?? 0) + 1);
      const feedbackByStatus = new Map<string, number>();
      for (const item of feedback) feedbackByStatus.set(item.status, (feedbackByStatus.get(item.status) ?? 0) + 1);
      return {
        categories: [...categories].map(([category, count]) => ({ category, count })),
        feedback: [...feedbackByStatus].map(([status, count]) => ({ status, count })),
      };
    },
  });
  return (
    <>
      <PageTitle title="Reports and analytics" description="Summary of facility categories and feedback status." />
      {query.isLoading && <LoadingState />}
      {query.error && <ErrorState error={query.error} />}
      {query.data && <div className="dashboard-columns">
        <Card><h2>Facilities by category</h2><div className="chart-frame"><ResponsiveContainer width="100%" height="100%"><BarChart data={query.data.categories}><CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" /><XAxis dataKey="category" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#E87922" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
        <Card><h2>Feedback status</h2><div className="chart-frame"><ResponsiveContainer width="100%" height="100%"><BarChart data={query.data.feedback}><CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" /><XAxis dataKey="status" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#242529" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      </div>}
      <p className="form-note">Reports use live records; the current chart query is limited to 5,000 records and is not a time-series analytics pipeline.</p>
    </>
  );
}

export function CampusSettingsPage() {
  const { campusId = "" } = useParams();
  const client = useQueryClient();
  const campus = useQuery({ queryKey: ["campus", campusId], queryFn: () => getCampus(campusId) });
  const [message, setMessage] = useState("");
  const save = useMutation({
    mutationFn: async (formData: FormData) => {
      const { error } = await requireSupabase().from("campuses").update({
        name: String(formData.get("name")).trim(),
        description: String(formData.get("description")).trim() || null,
        is_public: formData.get("is_public") === "on",
      }).eq("id", campusId);
      if (error) throw error;
    },
    onSuccess: () => { setMessage("Campus settings saved."); void client.invalidateQueries({ queryKey: ["campus", campusId] }); },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not save campus settings."),
  });
  if (campus.isLoading) return <LoadingState />;
  if (campus.error) return <ErrorState error={campus.error} />;
  if (!campus.data) return <EmptyState title="Campus not found" description="This campus is unavailable." />;
  return (
    <>
      <PageTitle title="Campus settings" description="Maintain the campus identity and public visibility." />
      <Card className="form-card">{message && <p className="alert alert-success" role="status">{message}</p>}
        <form className="form-stack" onSubmit={(event) => { event.preventDefault(); void save.mutateAsync(new FormData(event.currentTarget)); }}>
          <FormField label="Campus name"><input defaultValue={campus.data.name} name="name" required /></FormField>
          <FormField label="Description"><textarea defaultValue={campus.data.description ?? ""} name="description" rows={4} /></FormField>
          <label className="checkbox-field"><input defaultChecked={campus.data.is_public} name="is_public" type="checkbox" /> Publish this campus publicly</label>
          <Button disabled={save.isPending} type="submit">Save campus settings</Button>
        </form>
      </Card>
    </>
  );
}

export function AdminSettingsPage() {
  const { user } = useAuth();
  return (
    <>
      <PageTitle title="Administrator settings" description="Account and workspace preferences." />
      <Card><h2>Current administrator</h2><p>{user?.email}</p><p className="form-note">Role and campus membership are managed by institution administrators and cannot be changed here.</p></Card>
    </>
  );
}

export function QrLocationPage() {
  const { token = "" } = useParams();
  const query = useQuery({
    queryKey: ["qr-location", token],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from("qr_codes")
        .select("id,label,campus_id,building_id,room_id,facility_id,is_active")
        .eq("token", token)
        .eq("is_active", true)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const client = requireSupabase();
      if (data.building_id) {
        const { data: target, error: targetError } = await client.from("buildings").select("id,name,description").eq("id", data.building_id).maybeSingle();
        if (targetError) throw targetError;
        return target ? { qr: data, target: { name: target.name, description: target.description } } : null;
      }
      if (data.room_id) {
        const { data: target, error: targetError } = await client.from("rooms").select("id,name,code").eq("id", data.room_id).maybeSingle();
        if (targetError) throw targetError;
        return target ? { qr: data, target: { name: target.name, description: target.code } } : null;
      }
      if (data.facility_id) {
        const { data: target, error: targetError } = await client.from("facilities").select("id,name,description").eq("id", data.facility_id).maybeSingle();
        if (targetError) throw targetError;
        return target ? { qr: data, target: { name: target.name, description: target.description } } : null;
      }
      return null;
    },
    enabled: Boolean(token),
  });
  if (query.isLoading) return <LoadingState />;
  if (query.error) return <ErrorState error={query.error} />;
  if (!query.data) return <EmptyState title="QR location unavailable" description="This QR code is invalid, inactive, or points to a location that is not public." />;
  return <Card><p className="eyebrow">CAMPUS LOCATION</p><h1>{query.data.target.name}</h1><p>{query.data.target.description}</p><StatusBadge>{query.data.qr.label}</StatusBadge></Card>;
}
