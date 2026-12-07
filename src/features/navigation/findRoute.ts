export type GraphNode = {
  id: string;
  x: number;
  y: number;
  label: string | null;
  node_type: string;
};

export type GraphEdge = {
  from_node_id: string;
  to_node_id: string;
  distance_m: number;
  is_accessible: boolean;
  is_bidirectional: boolean;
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
