import {
  analyzeMapImageData,
  findWalkableGridPath,
  loadPixelGridFromUrl,
  type ExistingMapMarker,
} from "@/features/navigation/analyzeMap";
import { findShortestRoute, type GraphNode } from "@/features/navigation/findRoute";
import type { RouteEdge } from "@/types/database";

export type BuildingSummary = { id: string; name: string; code: string | null };

export function buildLocationChoices(
  savedNodes: GraphNode[],
  buildings: BuildingSummary[],
  markers: ExistingMapMarker[],
): GraphNode[] {
  const buildingById = new Map(buildings.map((building) => [building.id, building]));
  const mappedBuildingIds = new Set(
    savedNodes.flatMap((node) => (node.building_id ? [node.building_id] : [])),
  );

  const virtualBuildingNodes: GraphNode[] = buildings
    .filter((building) => !mappedBuildingIds.has(building.id))
    .map((building, index, list) => {
      const marker = markers.find((item) => item.building_id === building.id);
      return {
        id: `building:${building.id}`,
        building_id: building.id,
        label: building.code ? `${building.name} (${building.code})` : building.name,
        node_type: "entrance",
        x: marker?.x ?? ((index + 0.5) / Math.max(1, list.length)) * 0.76 + 0.12,
        y: marker?.y ?? 0.35,
      };
    });

  const formattedSavedNodes = savedNodes.map((node) => {
    const building = node.building_id ? buildingById.get(node.building_id) : undefined;
    const label = building
      ? building.code
        ? `${building.name} (${building.code})`
        : building.name
      : (node.label ?? node.node_type);
    return { ...node, label };
  });

  return [...formattedSavedNodes, ...virtualBuildingNodes];
}

export function buildNetworkEdges(nodes: GraphNode[], edges: RouteEdge[]) {
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  return edges
    .map((edge) => {
      const from = nodesById.get(edge.from_node_id);
      const to = nodesById.get(edge.to_node_id);
      if (!from || !to) return null;
      return { id: edge.id, from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y } };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
}

export async function computeCampusRoute(params: {
  nodes: GraphNode[];
  edges: RouteEdge[];
  buildings: BuildingSummary[];
  markers: ExistingMapMarker[];
  locationChoices: GraphNode[];
  imageUrl?: string | null;
  startId: string;
  destinationId: string;
  accessibleOnly: boolean;
}): Promise<{ route: GraphNode[]; source: "graph" | "analysis" }> {
  const {
    nodes,
    edges,
    buildings,
    markers,
    locationChoices,
    imageUrl,
    startId,
    destinationId,
    accessibleOnly,
  } = params;

  const canUseSavedGraph =
    !startId.startsWith("building:") &&
    !destinationId.startsWith("building:") &&
    nodes.some((node) => node.id === startId) &&
    nodes.some((node) => node.id === destinationId);

  if (canUseSavedGraph) {
    try {
      const shortest = findShortestRoute(nodes, edges, startId, destinationId, accessibleOnly);
      const labeledRoute = shortest.map((node) => {
        const matched = locationChoices.find((choice) => choice.id === node.id);
        return matched ? { ...node, label: matched.label } : node;
      });
      return { route: labeledRoute, source: "graph" };
    } catch (graphError) {
      if (accessibleOnly || !imageUrl) {
        throw graphError instanceof Error ? graphError : new Error("Could not calculate a route.");
      }
    }
  }

  if (!imageUrl) {
    throw new Error("No route connects these locations yet. Ask an admin to analyze or publish the campus map.");
  }

  const startNode = locationChoices.find((item) => item.id === startId);
  const destNode = locationChoices.find((item) => item.id === destinationId);
  if (!startNode || !destNode) {
    throw new Error("Choose a valid starting point and destination block.");
  }

  const { grid } = await loadPixelGridFromUrl(imageUrl);
  const analysis = analyzeMapImageData(grid, {
    buildings,
    existingMarkers: markers,
  });

  const resolvedStart =
    startNode.building_id
      ? analysis.nodes.find((item) => item.buildingId === startNode.building_id) ?? startNode
      : startNode;
  const resolvedDest =
    destNode.building_id
      ? analysis.nodes.find((item) => item.buildingId === destNode.building_id) ?? destNode
      : destNode;

  const points = findWalkableGridPath(
    analysis.walkableMask,
    analysis.gridWidth,
    analysis.gridHeight,
    { x: resolvedStart.x, y: resolvedStart.y },
    { x: resolvedDest.x, y: resolvedDest.y },
  );

  const generatedRoute: GraphNode[] = points.map((point, index) => {
    if (index === 0) return { ...startNode, x: point.x, y: point.y };
    if (index === points.length - 1) return { ...destNode, x: point.x, y: point.y };
    return {
      id: `analyzed-waypoint-${index}`,
      x: point.x,
      y: point.y,
      label: `Walkway turn ${index}`,
      node_type: "junction",
    };
  });

  return { route: generatedRoute, source: "analysis" };
}
