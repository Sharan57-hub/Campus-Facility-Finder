import type { MapMarkerView } from "@/components/MapCanvas";

export type MapTimestampSource = {
  updated_at?: string | null;
  created_at?: string | null;
};

export type MapNodeRecord = MapTimestampSource & {
  id: string;
  label: string | null;
  node_type: string;
  x: number;
  y: number;
  building_id?: string | null;
};

export type MapMarkerRecord = MapTimestampSource & {
  id: string;
  label: string;
  marker_type: string;
  x: number;
  y: number;
  building_id?: string | null;
};

export type UpdatedMapLocation = {
  id: string;
  targetId: string;
  label: string;
  x: number;
  y: number;
  updatedAt: string | null;
  buildingId: string | null;
  kind: "node" | "marker";
};

function getTimestampMs(item?: MapTimestampSource | null): number {
  const raw = item?.updated_at ?? item?.created_at;
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

export function mergeMapDisplayMarkers(
  markers: MapMarkerRecord[] = [],
  nodes: MapNodeRecord[] = [],
): MapMarkerView[] {
  return [
    ...markers.map((marker) => ({
      id: marker.id,
      x: marker.x,
      y: marker.y,
      label: marker.label,
      marker_type: marker.marker_type,
      building_id: marker.building_id ?? null,
      is_building: Boolean(marker.building_id),
    })),
    ...nodes.map((node) => ({
      id: `route:${node.id}`,
      x: node.x,
      y: node.y,
      label: node.label ?? "Node",
      marker_type: "route",
      building_id: node.building_id ?? null,
      is_building: Boolean(node.building_id),
    })),
  ];
}

export function getLatestMapTimestamp(
  map?: MapTimestampSource | null,
  markers: MapTimestampSource[] = [],
  nodes: MapTimestampSource[] = [],
): string | null {
  let latestMs = 0;
  let latestIso: string | null = null;
  for (const item of [map, ...markers, ...nodes]) {
    const ms = getTimestampMs(item);
    if (ms > latestMs) {
      latestMs = ms;
      latestIso = item?.updated_at ?? item?.created_at ?? null;
    }
  }
  return latestIso;
}

export function formatMapTimestamp(value?: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
}

export function buildUpdatedMapItems(
  markers: MapMarkerRecord[] = [],
  nodes: MapNodeRecord[] = [],
): UpdatedMapLocation[] {
  const combined: UpdatedMapLocation[] = [
    ...nodes.map((node) => ({
      id: `route:${node.id}`,
      targetId: node.id,
      label: node.label ?? "Node",
      x: node.x,
      y: node.y,
      updatedAt: node.updated_at ?? node.created_at ?? null,
      buildingId: node.building_id ?? null,
      kind: "node" as const,
    })),
    ...markers.map((marker) => ({
      id: marker.id,
      targetId: marker.building_id ?? marker.id,
      label: marker.label,
      x: marker.x,
      y: marker.y,
      updatedAt: marker.updated_at ?? marker.created_at ?? null,
      buildingId: marker.building_id ?? null,
      kind: "marker" as const,
    })),
  ];

  return combined.sort((a, b) => {
    const aMs = a.updatedAt ? Date.parse(a.updatedAt) : 0;
    const bMs = b.updatedAt ? Date.parse(b.updatedAt) : 0;
    return (Number.isFinite(bMs) ? bMs : 0) - (Number.isFinite(aMs) ? aMs : 0);
  });
}
