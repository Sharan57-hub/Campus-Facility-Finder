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
  analyzeMapImageData,
  loadPixelGridFromBlob,
  loadPixelGridFromUrl,
  type BuildingTarget,
  type ExistingMapMarker,
  type MapAnalysisResult,
} from "@/features/navigation/analyzeMap";
import { getCampus, getMapImageUrl, listMapMarkers } from "@/services/campus";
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
      const { data, error } = await client.from("floors").select("id,name,building_id").eq("campus_id", campusId).order("level");
      if (error) throw error;
      const buildingIds = [...new Set(data.map((item) => item.building_id))];
      const buildings = buildingIds.length
        ? await client.from("buildings").select("id,name").in("id", buildingIds)
        : { data: [], error: null };
      if (buildings.error) throw buildings.error;
      const names = new Map((buildings.data ?? []).map((item) => [item.id, item.name]));
      return data.map((item) => ({ id: item.id, name: item.name, detail: names.get(item.building_id) ?? "Building", buildingId: item.building_id, status: "Active" }));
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
              : resource === "floors"
                ? "Deleting this floor will also remove its rooms, facilities, and floor map markers."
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
  busy,
  errorText,
  onClose,
  onSave,
}: {
  resource: AdminResource;
  record: AdminRecord | null;
  campusId: string;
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
            <FormField label="Role"><select defaultValue={record?.role ?? "student"} name="role"><option value="student">Student</option><option value="faculty">Faculty</option><option value="campus_admin">Campus administrator</option></select></FormField>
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
            <FormField label="Description"><textarea defaultValue={record?.description ?? ""} name="description" rows={3} /></FormField>
          </>}
          <Button disabled={busy || Boolean(dataError)} type="submit">{busy ? "Saving…" : "Save"}</Button>
        </form>
      </section>
    </div>
  );
}

export function MapManagementPage() {
  const { campusId = "" } = useParams();
  const queryClient = useQueryClient();
  const [selectedMapId, setSelectedMapId] = useState("");
  const [buildingId, setBuildingId] = useState("");
  const [mapType, setMapType] = useState<"outdoor" | "floor">("outdoor");
  const [floorId, setFloorId] = useState("");
  const [placementMode, setPlacementMode] = useState<"building" | "route">("building");
  const [routeNodeType, setRouteNodeType] = useState<"entrance" | "junction" | "room" | "elevator" | "stairs" | "other">("entrance");
  const [routeNodeLabel, setRouteNodeLabel] = useState("");
  const [fromNodeId, setFromNodeId] = useState("");
  const [toNodeId, setToNodeId] = useState("");
  const [distance, setDistance] = useState("10");
  const [accessible, setAccessible] = useState(true);
  const [bidirectional, setBidirectional] = useState(true);
  const [connectionType, setConnectionType] = useState<"walkway" | "stairs" | "elevator" | "ramp" | "door" | "other">("walkway");
  const [message, setMessage] = useState("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [analysisSummary, setAnalysisSummary] = useState<{
    detectedBlocks: number;
    matchedBuildings: number;
    walkablePercent: number;
    nodeCount: number;
    edgeCount: number;
  } | null>(null);
  const campus = useQuery({ queryKey: ["campus", campusId], queryFn: () => getCampus(campusId) });
  const data = useQuery({
    queryKey: ["admin-maps", campusId],
    queryFn: async () => {
      const client = requireSupabase();
      const [
        { data: maps, error: mapError },
        { data: buildings, error: buildingError },
        { data: floors, error: floorError },
      ] = await Promise.all([
        client.from("campus_maps").select("*").eq("campus_id", campusId).order("created_at", { ascending: false }),
        client.from("buildings").select("id,name,code").eq("campus_id", campusId).order("name"),
        client.from("floors").select("id,name,level,building_id").eq("campus_id", campusId).order("level"),
      ]);
      if (mapError) throw mapError;
      if (buildingError) throw buildingError;
      if (floorError) throw floorError;
      return { maps, buildings, floors };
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
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-maps", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["map-markers", selectedMap?.id] });
    void queryClient.invalidateQueries({ queryKey: ["admin-route-nodes", selectedMap?.id] });
    void queryClient.invalidateQueries({ queryKey: ["admin-route-edges", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["route-graph", campusId] });
    void queryClient.invalidateQueries({ queryKey: ["route-map", campusId] });
  };
  async function persistAnalyzedGraph({
    mapId,
    targetFloorId,
    institutionId,
    analysis,
    existingMarkers,
    replaceExisting,
  }: {
    mapId: string;
    targetFloorId: string | null;
    institutionId: string;
    analysis: MapAnalysisResult;
    existingMarkers: ExistingMapMarker[];
    replaceExisting: boolean;
  }) {
    const client = requireSupabase();
    const markerIdByBuildingId = new Map<string, string>();
    const existingWithIds = existingMarkers as Array<ExistingMapMarker & { id?: string }>;
    for (const marker of existingWithIds) {
      if (marker.building_id && marker.id && !markerIdByBuildingId.has(marker.building_id)) {
        markerIdByBuildingId.set(marker.building_id, marker.id);
      }
    }

    const newMarkersPayload = analysis.nodes
      .filter((node) => node.buildingId && !markerIdByBuildingId.has(node.buildingId))
      .map((node) => ({
        institution_id: institutionId,
        campus_id: campusId,
        map_id: mapId,
        building_id: node.buildingId,
        floor_id: null,
        room_id: null,
        facility_id: null,
        label: node.label,
        x: node.x,
        y: node.y,
        marker_type: "building",
      }));

    if (newMarkersPayload.length > 0) {
      const { data: insertedMarkers, error: markerInsertError } = await client
        .from("map_markers")
        .insert(newMarkersPayload)
        .select("id,building_id");
      if (markerInsertError) throw markerInsertError;
      for (const item of insertedMarkers ?? []) {
        if (item.building_id) markerIdByBuildingId.set(item.building_id, item.id);
      }
    }

    if (replaceExisting) {
      const { data: existingNodes, error: existingNodesError } = await client
        .from("route_nodes")
        .select("id")
        .eq("map_id", mapId);
      if (existingNodesError) throw existingNodesError;
      const existingIds = (existingNodes ?? []).map((item) => item.id);
      if (existingIds.length > 0) {
        const { error: deleteFromEdgesError } = await client
          .from("route_edges")
          .delete()
          .in("from_node_id", existingIds);
        if (deleteFromEdgesError) throw deleteFromEdgesError;
        const { error: deleteToEdgesError } = await client
          .from("route_edges")
          .delete()
          .in("to_node_id", existingIds);
        if (deleteToEdgesError) throw deleteToEdgesError;
        const { error: deleteNodesError } = await client
          .from("route_nodes")
          .delete()
          .eq("map_id", mapId);
        if (deleteNodesError) throw deleteNodesError;
      }
    }

    const floorBuildingId = targetFloorId
      ? data.data?.floors.find((floor) => floor.id === targetFloorId)?.building_id ?? null
      : null;

    const nodesPayload = analysis.nodes.map((node) => ({
      institution_id: institutionId,
      campus_id: campusId,
      map_id: mapId,
      building_id: node.buildingId ?? floorBuildingId,
      floor_id: targetFloorId,
      marker_id: node.buildingId ? markerIdByBuildingId.get(node.buildingId) ?? null : null,
      label: node.label,
      node_type: node.nodeType,
      x: node.x,
      y: node.y,
    }));

    let insertedNodeCount = 0;
    let insertedEdgeCount = 0;

    if (nodesPayload.length > 0) {
      const { data: insertedNodes, error: nodeInsertError } = await client
        .from("route_nodes")
        .insert(nodesPayload)
        .select("id");
      if (nodeInsertError) throw nodeInsertError;

      const nodeIdByKey = new Map<string, string>();
      analysis.nodes.forEach((node, index) => {
        const created = insertedNodes?.[index];
        if (created?.id) nodeIdByKey.set(node.key, created.id);
      });
      insertedNodeCount = insertedNodes?.length ?? 0;

      const edgesPayload = analysis.edges
        .map((edge) => {
          const fromId = nodeIdByKey.get(edge.fromKey);
          const toId = nodeIdByKey.get(edge.toKey);
          if (!fromId || !toId || fromId === toId) return null;
          return {
            institution_id: institutionId,
            campus_id: campusId,
            from_node_id: fromId,
            to_node_id: toId,
            distance_m: edge.distanceM,
            is_accessible: true,
            connection_type: "walkway" as const,
            is_bidirectional: true,
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item));

      if (edgesPayload.length > 0) {
        const { error: edgeInsertError } = await client.from("route_edges").insert(edgesPayload);
        if (edgeInsertError) throw edgeInsertError;
        insertedEdgeCount = edgesPayload.length;
      }
    }

    return {
      detectedBlocks: analysis.detectedBlocks.length,
      matchedBuildings: analysis.matchedBuildingCount,
      walkablePercent: Math.round(analysis.walkableRatio * 100),
      nodeCount: insertedNodeCount,
      edgeCount: insertedEdgeCount,
    };
  }

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!campus.data) throw new Error("Campus details are unavailable.");
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Upload a PNG, JPEG, or WebP map image.");
      if (file.size > 10 * 1024 * 1024) throw new Error("Map images must be 10 MB or smaller.");
      if (mapType === "floor" && !floorId) throw new Error("Choose a floor before uploading an indoor map.");

      const analyzedGrid = await loadPixelGridFromBlob(file).catch(async () => {
        const dims = await readImageDimensions(file);
        return { grid: null, width: dims.width, height: dims.height };
      });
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
        image_width: analyzedGrid.width,
        image_height: analyzedGrid.height,
        is_public: false,
        is_published: false,
      }).select("id").single();
      if (error) {
        const { error: cleanupError } = await client.storage.from("campus-maps").remove([path]);
        if (cleanupError) throw new Error(`${error.message}; uploaded file cleanup failed: ${cleanupError.message}`);
        throw error;
      }

      let summary: {
        detectedBlocks: number;
        matchedBuildings: number;
        walkablePercent: number;
        nodeCount: number;
        edgeCount: number;
      } | null = null;

      if (analyzedGrid.grid) {
        const campusBuildings: BuildingTarget[] = (data.data?.buildings ?? []).filter(
          (building) =>
            !targetFloorId ||
            data.data?.floors.some((floor) => floor.id === targetFloorId && floor.building_id === building.id),
        );
        const analysis = analyzeMapImageData(analyzedGrid.grid, { buildings: campusBuildings });
        summary = await persistAnalyzedGraph({
          mapId: map.id,
          targetFloorId,
          institutionId: campus.data.institution_id,
          analysis,
          existingMarkers: [],
          replaceExisting: false,
        });
      }

      return { mapId: map.id, summary };
    },
    onSuccess: ({ mapId, summary }) => {
      setSelectedMapId(mapId);
      setAnalysisSummary(summary);
      setMessage(
        summary
          ? `Map uploaded and analyzed: detected ${summary.detectedBlocks} block regions, mapped ${summary.matchedBuildings} buildings, and generated ${summary.edgeCount} walking route connections.`
          : "Map uploaded as a draft.",
      );
      refresh();
    },
    onError: (error) => setMessage(`Could not upload map: ${error instanceof Error ? error.message : "unexpected upload error."}`),
  });
  const analyzeSelectedMap = useMutation({
    mutationFn: async () => {
      if (!selectedMap || !image.data || !campus.data) {
        throw new Error("Select an uploaded map with an available image first.");
      }
      const { grid } = await loadPixelGridFromUrl(image.data);
      const campusBuildings: BuildingTarget[] = (data.data?.buildings ?? []).filter(
        (building) =>
          !selectedMap.floor_id ||
          data.data?.floors.some((floor) => floor.id === selectedMap.floor_id && floor.building_id === building.id),
      );
      const analysis = analyzeMapImageData(grid, {
        buildings: campusBuildings,
        existingMarkers: markers.data ?? [],
      });
      return persistAnalyzedGraph({
        mapId: selectedMap.id,
        targetFloorId: selectedMap.floor_id,
        institutionId: campus.data.institution_id,
        analysis,
        existingMarkers: markers.data ?? [],
        replaceExisting: true,
      });
    },
    onSuccess: (summary) => {
      setAnalysisSummary(summary);
      setMessage(
        `Map analyzed: detected ${summary.detectedBlocks} block regions, mapped ${summary.matchedBuildings} buildings, and built ${summary.edgeCount} walking route connections.`,
      );
      refresh();
    },
    onError: (error) => setMessage(`Could not analyze map: ${error instanceof Error ? error.message : "unexpected analysis error."}`),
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
      setAnalysisSummary(null);
      setMessage("Map deleted.");
      void queryClient.invalidateQueries({ queryKey: ["campus-map", campusId] });
      refresh();
    },
    onError: (err) => setDeleteError(err instanceof Error ? err.message : "Could not delete map."),
  });
  const addMarker = useMutation({
    mutationFn: async (point: { x: number; y: number }) => {
      if (!selectedMap || !buildingId || !campus.data) throw new Error("Select a map and building before placing a marker.");
      const { error } = await requireSupabase().from("map_markers").insert({
        institution_id: campus.data.institution_id,
        campus_id: campusId,
        map_id: selectedMap.id,
        building_id: buildingId,
        floor_id: null,
        room_id: null,
        facility_id: null,
        label: data.data?.buildings.find((item) => item.id === buildingId)?.name ?? "Building",
        x: Math.max(0, Math.min(1, point.x)),
        y: Math.max(0, Math.min(1, point.y)),
        marker_type: "building",
      });
      if (error) throw error;
    },
    onSuccess: () => { setMessage("Marker saved."); refresh(); },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not save marker."),
  });
  const moveMarker = useMutation({
    mutationFn: async ({ markerId, point }: { markerId: string; point: { x: number; y: number } }) => {
      const { error } = await requireSupabase().from("map_markers").update({
        x: point.x,
        y: point.y,
      }).eq("id", markerId).eq("campus_id", campusId);
      if (error) throw error;
    },
    onSuccess: () => { setMessage("Marker position saved."); refresh(); },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not move marker."),
  });
  const removeMarker = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from("map_markers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not remove marker."),
  });
  const routeNodes = useQuery({
    queryKey: ["admin-route-nodes", selectedMap?.id],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from("route_nodes").select("*")
        .eq("map_id", selectedMap!.id).order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: Boolean(selectedMap?.id),
  });
  const routeEdges = useQuery({
    queryKey: ["admin-route-edges", campusId],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from("route_edges").select("*")
        .eq("campus_id", campusId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: Boolean(campusId),
  });
  const addRouteNode = useMutation({
    mutationFn: async (point: { x: number; y: number }) => {
      if (!selectedMap || !campus.data) throw new Error("Select a map before placing a route node.");
      const { error } = await requireSupabase().from("route_nodes").insert({
        institution_id: campus.data.institution_id,
        campus_id: campusId,
        map_id: selectedMap.id,
        building_id: selectedMap.floor_id
          ? data.data?.floors.find((floor) => floor.id === selectedMap.floor_id)?.building_id ?? null
          : null,
        floor_id: selectedMap.floor_id,
        marker_id: null,
        label: routeNodeLabel.trim() || routeNodeType,
        node_type: routeNodeType,
        x: Math.max(0, Math.min(1, point.x)),
        y: Math.max(0, Math.min(1, point.y)),
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setRouteNodeLabel("");
      setMessage("Navigation node saved.");
      void queryClient.invalidateQueries({ queryKey: ["admin-route-nodes", selectedMap?.id] });
    },
    onError: (error) => setMessage(`Could not save route node: ${error instanceof Error ? error.message : "unexpected error."}`),
  });
  const moveRouteNode = useMutation({
    mutationFn: async ({ nodeId, point }: { nodeId: string; point: { x: number; y: number } }) => {
      const { error } = await requireSupabase().from("route_nodes").update({
        x: point.x,
        y: point.y,
      }).eq("id", nodeId).eq("campus_id", campusId);
      if (error) throw error;
    },
    onSuccess: () => {
      setMessage("Navigation node position saved.");
      void queryClient.invalidateQueries({ queryKey: ["admin-route-nodes", selectedMap?.id] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not move route node."),
  });
  const addRouteEdge = useMutation({
    mutationFn: async () => {
      const fromNode = routeNodes.data?.find((node) => node.id === fromNodeId);
      const toNode = routeNodes.data?.find((node) => node.id === toNodeId);
      const distanceMeters = Number(distance);
      if (!fromNode || !toNode || !campus.data) throw new Error("Choose two navigation nodes.");
      if (fromNode.id === toNode.id) throw new Error("Choose different start and end nodes.");
      if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) throw new Error("Distance must be greater than zero.");
      const { error } = await requireSupabase().from("route_edges").insert({
        institution_id: campus.data.institution_id,
        campus_id: campusId,
        from_node_id: fromNode.id,
        to_node_id: toNode.id,
        distance_m: distanceMeters,
        is_accessible: accessible,
        connection_type: connectionType,
        is_bidirectional: bidirectional,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setMessage("Navigation connection saved.");
      void queryClient.invalidateQueries({ queryKey: ["admin-route-edges", campusId] });
    },
    onError: (error) => setMessage(`Could not save navigation connection: ${error instanceof Error ? error.message : "unexpected error."}`),
  });
  const removeRouteEdge = useMutation({
    mutationFn: async (edgeId: string) => {
      const { error } = await requireSupabase().from("route_edges").delete().eq("id", edgeId).eq("campus_id", campusId);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["admin-route-edges", campusId] }),
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not remove navigation connection."),
  });
  const removeRouteNode = useMutation({
    mutationFn: async (nodeId: string) => {
      const client = requireSupabase();
      const { error: edgeFromError } = await client.from("route_edges").delete().eq("from_node_id", nodeId).eq("campus_id", campusId);
      if (edgeFromError) throw edgeFromError;
      const { error: edgeToError } = await client.from("route_edges").delete().eq("to_node_id", nodeId).eq("campus_id", campusId);
      if (edgeToError) throw edgeToError;
      const { error } = await client.from("route_nodes").delete().eq("id", nodeId).eq("campus_id", campusId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-route-nodes", selectedMap?.id] });
      void queryClient.invalidateQueries({ queryKey: ["admin-route-edges", campusId] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not remove navigation node."),
  });
  const displayMarkers = [
    ...(markers.data ?? []),
    ...(routeNodes.data ?? []).map((node) => ({
      id: `route:${node.id}`,
      x: node.x,
      y: node.y,
      label: node.label ?? node.node_type,
      marker_type: "route",
    })),
  ];
  const currentNodeIds = new Set((routeNodes.data ?? []).map((node) => node.id));
  const currentEdges = routeEdges.data?.filter((edge) => currentNodeIds.has(edge.from_node_id) && currentNodeIds.has(edge.to_node_id)) ?? [];
  const nodePositionById = new Map((routeNodes.data ?? []).map((node) => [node.id, node]));
  const networkEdges = currentEdges
    .map((edge) => {
      const from = nodePositionById.get(edge.from_node_id);
      const to = nodePositionById.get(edge.to_node_id);
      if (!from || !to) return null;
      return { id: edge.id, from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y } };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  if (data.isLoading || campus.isLoading) return <LoadingState />;
  if (data.error || campus.error || routeNodes.error || routeEdges.error) return <ErrorState error={data.error ?? campus.error ?? routeNodes.error ?? routeEdges.error} />;
  return (
    <>
      <PageTitle title="Map management" description="Manage outdoor and floor maps, location markers, and walking routes." />
      <Card className="form-stack">
        {message && <p className={message.includes("failed") || message.includes("Could not") ? "alert alert-error" : "alert alert-success"} role="status">{message}</p>}
        <div className="route-form">
          <FormField label="Map type">
            <select onChange={(event) => setMapType(event.target.value as "outdoor" | "floor")} value={mapType}>
              <option value="outdoor">Outdoor campus map</option>
              <option value="floor">Indoor floor map</option>
            </select>
          </FormField>
          {mapType === "floor" && <FormField label="Floor">
            <select onChange={(event) => setFloorId(event.target.value)} value={floorId}>
              <option value="">Choose a floor</option>
              {data.data?.floors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}
            </select>
          </FormField>}
        </div>
        <FormField label="Upload map image (PNG, JPEG, WebP; up to 10 MB)">
          <input accept="image/png,image/jpeg,image/webp" type="file" onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) upload.mutate(file);
            event.currentTarget.value = "";
          }} />
        </FormField>
        {upload.isPending && <LoadingState label="Uploading and analyzing map…" />}
        {analyzeSelectedMap.isPending && <LoadingState label="Analyzing map blocks and building walking routes…" />}
        {analysisSummary && (
          <div className="review-details" role="status">
            <p><strong>Map analysis summary</strong></p>
            <p>
              Walkable pathways: {analysisSummary.walkablePercent}% · Detected block regions: {analysisSummary.detectedBlocks} · Mapped buildings: {analysisSummary.matchedBuildings} · Route nodes: {analysisSummary.nodeCount} · Walking connections: {analysisSummary.edgeCount}
            </p>
          </div>
        )}
        {data.data?.maps.length ? (
          <>
            <FormField label="Campus map">
              <select value={selectedMap?.id ?? ""} onChange={(event) => setSelectedMapId(event.target.value)}>
                {data.data.maps.map((map) => <option key={map.id} value={map.id}>{map.name} · {map.map_type === "floor" ? "Floor plan" : "Outdoor"} · {map.is_published ? "Published" : "Draft"}</option>)}
              </select>
            </FormField>
            <div className="form-actions">
              <StatusBadge>{selectedMap?.is_published ? "Published" : "Draft"}</StatusBadge>
              <Button disabled={!image.data || analyzeSelectedMap.isPending} variant="secondary" onClick={() => analyzeSelectedMap.mutate()}>
                Analyze map &amp; build routes
              </Button>
              <Button disabled={!selectedMap?.image_path || publish.isPending} onClick={() => publish.mutate()}>Publish map</Button>
              <Button
                disabled={!selectedMap || deleteMap.isPending}
                onClick={() => { setDeleteError(""); setDeleteConfirmOpen(true); }}
                variant="danger"
              >
                Delete map
              </Button>
            </div>
            {image.isLoading && <LoadingState label="Loading map preview…" />}
            {image.error && <ErrorState error={image.error} />}
            <div className="form-actions">
              <Button variant={placementMode === "building" ? "primary" : "secondary"} onClick={() => setPlacementMode("building")}>Place building marker</Button>
              <Button variant={placementMode === "route" ? "primary" : "secondary"} onClick={() => setPlacementMode("route")}>Place route node</Button>
            </div>
            {placementMode === "building" && !!data.data?.buildings.length && (
              <FormField label="Building to place">
                <select value={buildingId} onChange={(event) => setBuildingId(event.target.value)}>
                  <option value="">Choose a building</option>
                  {data.data.buildings.filter((building) => !selectedMap?.floor_id || data.data.floors.some((floor) => floor.id === selectedMap.floor_id && floor.building_id === building.id)).map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}
                </select>
              </FormField>
            )}
            {placementMode === "route" && (
              <div className="route-form">
                <FormField label="Node type">
                  <select onChange={(event) => setRouteNodeType(event.target.value as typeof routeNodeType)} value={routeNodeType}>
                    {["entrance", "junction", "room", "elevator", "stairs", "other"].map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </FormField>
                <FormField label="Node label"><input onChange={(event) => setRouteNodeLabel(event.target.value)} value={routeNodeLabel} /></FormField>
              </div>
            )}
            {image.data && markers.data && routeNodes.data && (
              <MapCanvas
                imageHeight={selectedMap?.image_height}
                imageUrl={image.data}
                imageWidth={selectedMap?.image_width}
                markers={displayMarkers}
                networkEdges={networkEdges}
                onMapClick={(point) => placementMode === "building" ? addMarker.mutate(point) : addRouteNode.mutate(point)}
                onMarkerMove={(id, point) => id.startsWith("route:")
                  ? moveRouteNode.mutate({ nodeId: id.slice(6), point })
                  : moveMarker.mutate({ markerId: id, point })}
                tall
              />
            )}
            {!data.data?.buildings.length && <p className="alert alert-error">Add a building before placing map markers.</p>}
            <div className="marker-list"><h2>Markers</h2>{markers.error && <ErrorState error={markers.error} />}{markers.data?.map((marker) => <div className="list-row" key={marker.id}><span>{marker.label} · {Math.round(marker.x * 100)}%, {Math.round(marker.y * 100)}%</span><Button variant="danger" onClick={() => removeMarker.mutate(marker.id)}>Remove</Button></div>)}</div>
            <div className="marker-list">
              <h2>Walking route nodes</h2>
              {routeNodes.data?.map((node) => <div className="list-row" key={node.id}><span>{node.label ?? node.node_type} · {node.node_type}</span><Button disabled={removeRouteNode.isPending} variant="danger" onClick={() => removeRouteNode.mutate(node.id)}>Remove</Button></div>)}
              {!routeNodes.data?.length && <p className="muted">No route nodes have been placed on this map yet.</p>}
            </div>
            <section className="marker-list">
              <h2>Connect route nodes</h2>
              <div className="route-form">
                <FormField label="From"><select onChange={(event) => setFromNodeId(event.target.value)} value={fromNodeId}><option value="">Choose node</option>{routeNodes.data?.map((node) => <option key={node.id} value={node.id}>{node.label ?? node.node_type}</option>)}</select></FormField>
                <FormField label="To"><select onChange={(event) => setToNodeId(event.target.value)} value={toNodeId}><option value="">Choose node</option>{routeNodes.data?.map((node) => <option key={node.id} value={node.id}>{node.label ?? node.node_type}</option>)}</select></FormField>
                <FormField label="Distance (metres)"><input min="0.1" onChange={(event) => setDistance(event.target.value)} step="0.1" type="number" value={distance} /></FormField>
                <FormField label="Connection type"><select onChange={(event) => setConnectionType(event.target.value as typeof connectionType)} value={connectionType}>{["walkway", "stairs", "elevator", "ramp", "door", "other"].map((item) => <option key={item} value={item}>{item}</option>)}</select></FormField>
              </div>
              <label className="checkbox-field"><input checked={accessible} onChange={(event) => setAccessible(event.target.checked)} type="checkbox" /> Accessible path</label>
              <label className="checkbox-field"><input checked={bidirectional} onChange={(event) => setBidirectional(event.target.checked)} type="checkbox" /> Bidirectional path</label>
              <Button disabled={!fromNodeId || !toNodeId || addRouteEdge.isPending} onClick={() => addRouteEdge.mutate()}>Add connection</Button>
              {currentEdges.map((edge) => {
                const from = routeNodes.data?.find((node) => node.id === edge.from_node_id);
                const to = routeNodes.data?.find((node) => node.id === edge.to_node_id);
                return <div className="list-row" key={edge.id}><span>{from?.label ?? from?.node_type} → {to?.label ?? to?.node_type} · {edge.distance_m} m {edge.is_accessible ? "· Accessible" : ""}</span><Button disabled={removeRouteEdge.isPending} variant="danger" onClick={() => removeRouteEdge.mutate(edge.id)}>Remove</Button></div>;
              })}
            </section>
          </>
        ) : <EmptyState title="No campus map yet" description="Upload a map image to create the first draft." />}
      </Card>
      {deleteConfirmOpen && selectedMap && (
        <ConfirmDialog
          busy={deleteMap.isPending}
          confirmLabel="Delete map"
          errorText={deleteError}
          message={`Delete "${selectedMap.name}" along with its saved map markers, walking route nodes, and uploaded map file?`}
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
