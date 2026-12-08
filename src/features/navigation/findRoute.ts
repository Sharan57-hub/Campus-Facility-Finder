export type GraphNode = {
  id: string;
  x: number;
  y: number;
  label: string | null;
  node_type: string;
  building_id?: string | null;
  marker_id?: string | null;
};

export type GraphEdge = {
  from_node_id: string;
  to_node_id: string;
  distance_m: number;
  is_accessible: boolean;
  is_bidirectional: boolean;
};

export type RouteStep = {
  nodeId: string;
  instruction: string;
  distanceM: number;
};

export function findShortestRoute(
  nodes: GraphNode[],
  edges: GraphEdge[],
  startId: string,
  destinationId: string,
  accessibleOnly = false,
): GraphNode[] {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  if (!nodeById.has(startId) || !nodeById.has(destinationId)) {
    throw new Error("Choose a valid starting point and destination.");
  }
  if (startId === destinationId) return [nodeById.get(startId)!];

  const adjacency = new Map<string, Array<{ id: string; distance: number }>>();
  for (const edge of edges) {
    if (!Number.isFinite(edge.distance_m) || edge.distance_m < 0) continue;
    if (accessibleOnly && !edge.is_accessible) continue;
    if (!nodeById.has(edge.from_node_id) || !nodeById.has(edge.to_node_id)) continue;
    const from = adjacency.get(edge.from_node_id) ?? [];
    from.push({ id: edge.to_node_id, distance: edge.distance_m });
    adjacency.set(edge.from_node_id, from);
    if (edge.is_bidirectional) {
      const to = adjacency.get(edge.to_node_id) ?? [];
      to.push({ id: edge.from_node_id, distance: edge.distance_m });
      adjacency.set(edge.to_node_id, to);
    }
  }

  const distances = new Map(nodes.map((node) => [node.id, Number.POSITIVE_INFINITY]));
  const previous = new Map<string, string>();
  const unvisited = new Set(nodes.map((node) => node.id));
  distances.set(startId, 0);

  while (unvisited.size > 0) {
    let current: string | undefined;
    let currentDistance = Number.POSITIVE_INFINITY;
    for (const id of unvisited) {
      const distance = distances.get(id) ?? Number.POSITIVE_INFINITY;
      if (distance < currentDistance) {
        current = id;
        currentDistance = distance;
      }
    }
    if (!current || !Number.isFinite(currentDistance)) break;
    if (current === destinationId) break;
    unvisited.delete(current);

    for (const neighbour of adjacency.get(current) ?? []) {
      if (!unvisited.has(neighbour.id)) continue;
      const nextDistance = currentDistance + neighbour.distance;
      if (nextDistance < (distances.get(neighbour.id) ?? Number.POSITIVE_INFINITY)) {
        distances.set(neighbour.id, nextDistance);
        previous.set(neighbour.id, current);
      }
    }
  }

  if (!Number.isFinite(distances.get(destinationId))) {
    throw new Error(
      accessibleOnly
        ? "No accessible route connects these locations."
        : "No route connects these locations.",
    );
  }

  const path: GraphNode[] = [];
  let cursor: string | undefined = destinationId;
  while (cursor) {
    const node = nodeById.get(cursor);
    if (!node) throw new Error("The route contains an unavailable map location.");
    path.unshift(node);
    if (cursor === startId) break;
    cursor = previous.get(cursor);
  }
  if (path[0]?.id !== startId) throw new Error("No route connects these locations.");
  return path;
}

export function normalizedMapPoint(point: { x: number; y: number }) {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    throw new Error("Map coordinates must be finite numbers.");
  }
  return {
    x: Math.min(1, Math.max(0, point.x)),
    y: Math.min(1, Math.max(0, point.y)),
  };
}

export function findDefaultStartNodeId(nodes: GraphNode[]): string {
  if (!nodes.length) return "";
  const mainEntrance = nodes.find(
    (node) =>
      node.node_type === "entrance" &&
      /(main|gate|entrance|plaza)/i.test(node.label ?? ""),
  );
  if (mainEntrance) return mainEntrance.id;
  const anyEntrance = nodes.find((node) => node.node_type === "entrance" && !node.building_id);
  if (anyEntrance) return anyEntrance.id;
  return nodes[0].id;
}

export function resolveDestinationNodeId(
  targetId: string,
  nodes: GraphNode[],
  options: {
    markers?: Array<{ id: string; building_id: string | null; facility_id: string | null; label: string; x: number; y: number }>;
    buildings?: Array<{ id: string; name: string; code?: string | null }>;
    facilities?: Array<{ id: string; building_id: string | null; name: string }>;
  } = {},
): string {
  const trimmed = targetId.trim();
  if (!trimmed || !nodes.length) return "";

  const directNode = nodes.find((node) => node.id === trimmed);
  if (directNode) return directNode.id;

  const buildingNode = nodes.find((node) => node.building_id === trimmed);
  if (buildingNode) return buildingNode.id;

  const facility = options.facilities?.find((item) => item.id === trimmed);
  if (facility?.building_id) {
    const facilityBuildingNode = nodes.find((node) => node.building_id === facility.building_id);
    if (facilityBuildingNode) return facilityBuildingNode.id;
  }

  const marker = options.markers?.find(
    (item) => item.building_id === trimmed || item.facility_id === trimmed || item.id === trimmed,
  );
  if (marker) {
    const markerNode = nodes.find((node) => node.marker_id === marker.id);
    if (markerNode) return markerNode.id;
    let nearest = nodes[0];
    let nearestDist = Number.POSITIVE_INFINITY;
    for (const node of nodes) {
      const dist = Math.hypot(node.x - marker.x, node.y - marker.y);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = node;
      }
    }
    if (nearest) return nearest.id;
  }

  const building = options.buildings?.find((item) => item.id === trimmed);
  if (building) {
    const needle = building.name.toLowerCase();
    const byName = nodes.find((node) => (node.label ?? "").toLowerCase() === needle);
    if (byName) return byName.id;
    const byPartial = nodes.find((node) => (node.label ?? "").toLowerCase().includes(needle));
    if (byPartial) return byPartial.id;
  }

  return "";
}

function edgeDistanceMeters(from: GraphNode, to: GraphNode, edges: GraphEdge[]): number {
  const match = edges.find(
    (edge) =>
      (edge.from_node_id === from.id && edge.to_node_id === to.id) ||
      (edge.is_bidirectional && edge.from_node_id === to.id && edge.to_node_id === from.id),
  );
  if (match && Number.isFinite(match.distance_m) && match.distance_m > 0) {
    return Math.round(match.distance_m);
  }
  return Math.max(3, Math.round(Math.hypot(to.x - from.x, to.y - from.y) * 260));
}

function compassDirection(dx: number, dy: number): string {
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle >= -22.5 && angle < 22.5) return "east";
  if (angle >= 22.5 && angle < 67.5) return "southeast";
  if (angle >= 67.5 && angle < 112.5) return "south";
  if (angle >= 112.5 && angle < 157.5) return "southwest";
  if (angle >= 157.5 || angle < -157.5) return "west";
  if (angle >= -157.5 && angle < -112.5) return "northwest";
  if (angle >= -112.5 && angle < -67.5) return "north";
  return "northeast";
}

function turnPhrase(prevDx: number, prevDy: number, nextDx: number, nextDy: number): string {
  const cross = prevDx * nextDy - prevDy * nextDx;
  const dot = prevDx * nextDx + prevDy * nextDy;
  const angle = Math.atan2(cross, dot) * (180 / Math.PI);
  if (Math.abs(angle) < 22) return "Continue straight";
  if (angle >= 22 && angle < 65) return "Bear right";
  if (angle >= 65) return "Turn right";
  if (angle <= -22 && angle > -65) return "Bear left";
  return "Turn left";
}

export function computeRouteMetrics(
  route: GraphNode[],
  edges: GraphEdge[],
): { totalMeters: number; estimatedMinutes: number } {
  let totalMeters = 0;
  for (let i = 0; i < route.length - 1; i += 1) {
    totalMeters += edgeDistanceMeters(route[i], route[i + 1], edges);
  }
  return {
    totalMeters,
    estimatedMinutes: totalMeters > 0 ? Math.max(1, Math.round(totalMeters / 75)) : 0,
  };
}

export function describeRouteSteps(route: GraphNode[], edges: GraphEdge[]): RouteStep[] {
  if (!route.length) return [];
  if (route.length === 1) {
    const label = route[0].label ?? route[0].node_type;
    return [{ nodeId: route[0].id, instruction: `You are already at ${label}.`, distanceM: 0 }];
  }

  const steps: RouteStep[] = [
    {
      nodeId: route[0].id,
      instruction: `Start at ${route[0].label ?? route[0].node_type}.`,
      distanceM: 0,
    },
  ];

  for (let i = 0; i < route.length - 1; i += 1) {
    const current = route[i];
    const next = route[i + 1];
    const dx = next.x - current.x;
    const dy = next.y - current.y;
    const distanceM = edgeDistanceMeters(current, next, edges);
    const nextLabel = next.label ?? next.node_type;
    const isFinal = i === route.length - 2;

    if (i === 0) {
      const heading = compassDirection(dx, dy);
      steps.push({
        nodeId: next.id,
        distanceM,
        instruction: isFinal
          ? `Head ${heading} for ${distanceM} m to arrive at ${nextLabel}.`
          : `Head ${heading} for ${distanceM} m toward ${nextLabel}.`,
      });
    } else {
      const prev = route[i - 1];
      const turn = turnPhrase(current.x - prev.x, current.y - prev.y, dx, dy);
      steps.push({
        nodeId: next.id,
        distanceM,
        instruction: isFinal
          ? `${turn} and walk ${distanceM} m to arrive at ${nextLabel}.`
          : `${turn} and walk ${distanceM} m toward ${nextLabel}.`,
      });
    }
  }

  return steps;
}
