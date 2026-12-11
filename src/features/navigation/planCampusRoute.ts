import {
  computeAiWalkablePathFromUrl,
  findWalkableGridPath,
  type CachedWalkableGrid,
} from "@/features/navigation/analyzeMap";
import { findShortestRoute, type GraphNode } from "@/features/navigation/findRoute";
import type { RouteEdge } from "@/types/database";

export type BuildingSummary = { id: string; name: string; code: string | null };
export type MarkerLocation = { x: number; y: number; building_id?: string | null };
export type RouteSource = "graph" | "ai-path" | "direct";

export function buildLocationChoices(
  savedNodes: GraphNode[],
  buildings: BuildingSummary[],
  markers: MarkerLocation[],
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

export async function computeCampusRoute(params: {
  nodes: GraphNode[];
  edges: RouteEdge[];
  locationChoices: GraphNode[];
  startId: string;
  destinationId: string;
  accessibleOnly: boolean;
  imageUrl?: string | null;
  walkableGrid?: CachedWalkableGrid | null;
}): Promise<{ route: GraphNode[]; source: RouteSource }> {
  const {
    nodes,
    edges,
    locationChoices,
    startId,
    destinationId,
    accessibleOnly,
    imageUrl,
    walkableGrid,
  } = params;

  const startNode = locationChoices.find((item) => item.id === startId);
  const destNode = locationChoices.find((item) => item.id === destinationId);
  if (!startNode || !destNode) {
    throw new Error("Choose a valid starting point and destination block.");
  }
  if (startId === destinationId) {
    return { route: [startNode], source: "graph" };
  }

  const canUseSavedGraph =
    edges.length > 0 &&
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
      if (accessibleOnly) {
        throw graphError instanceof Error ? graphError : new Error("Could not calculate a route.");
      }
    }
  }

  if (walkableGrid || imageUrl) {
    try {
      const points = walkableGrid
        ? findWalkableGridPath(
            walkableGrid.walkableMask,
            walkableGrid.width,
            walkableGrid.height,
            { x: startNode.x, y: startNode.y },
            { x: destNode.x, y: destNode.y },
            walkableGrid.clearance,
          )
        : (
            await computeAiWalkablePathFromUrl({
              imageUrl: imageUrl!,
              from: { x: startNode.x, y: startNode.y },
              to: { x: destNode.x, y: destNode.y },
            })
          ).points;

      if (points.length >= 2) {
        const intermediate: GraphNode[] = points.slice(1, -1).map((pt, index) => ({
          id: `ai-path-step-${index + 1}`,
          x: pt.x,
          y: pt.y,
          label: `Walkway waypoint ${index + 1}`,
          node_type: "junction",
          building_id: null,
        }));
        return {
          route: [startNode, ...intermediate, destNode],
          source: "ai-path",
        };
      }
    } catch {
      // Fall back cleanly to direct path when image pixels cannot be sampled
    }
  }

  return { route: [startNode, destNode], source: "direct" };
}
