import { describe, expect, it } from "vitest";
import {
  analyzeMapImageData,
  findWalkableGridPath,
  type PixelGrid,
} from "@/features/navigation/analyzeMap";
import { describeRouteSteps, findShortestRoute, type GraphEdge, type GraphNode } from "@/features/navigation/findRoute";

function createSyntheticMapGrid(width: number, height: number): PixelGrid {
  const data = new Uint8ClampedArray(width * height * 4);
  // Fill with light walkable campus background (#F5F7FA)
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = 245;
    data[i * 4 + 1] = 247;
    data[i * 4 + 2] = 250;
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

function paintRect(
  grid: PixelGrid,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rgb: [number, number, number],
) {
  for (let y = Math.max(0, y0); y < Math.min(grid.height, y1); y += 1) {
    for (let x = Math.max(0, x0); x < Math.min(grid.width, x1); x += 1) {
      const idx = (y * grid.width + x) * 4;
      grid.data[idx] = rgb[0];
      grid.data[idx + 1] = rgb[1];
      grid.data[idx + 2] = rgb[2];
      grid.data[idx + 3] = 255;
    }
  }
}

describe("analyzeMapImageData", () => {
  it("detects campus blocks, maps buildings, and builds a routable walking graph", () => {
    const grid = createSyntheticMapGrid(80, 60);
    // Block A (top-left) and Block B (top-right), separated by open corridors
    paintRect(grid, 8, 8, 26, 22, [11, 45, 82]);
    paintRect(grid, 52, 10, 72, 24, [232, 121, 34]);

    const analysis = analyzeMapImageData(grid, {
      buildings: [
        { id: "b-sv", name: "Sir M. Visvesvaraya Block", code: "SV-BLK" },
        { id: "b-cv", name: "C. V. Raman Block", code: "CV-BLK" },
      ],
    });

    expect(analysis.detectedBlocks).toHaveLength(2);
    expect(analysis.matchedBuildingCount).toBe(2);
    expect(analysis.walkableRatio).toBeGreaterThan(0.7);

    const entrance = analysis.nodes.find((node) => node.key === "main-entrance");
    const svNode = analysis.nodes.find((node) => node.buildingId === "b-sv");
    const cvNode = analysis.nodes.find((node) => node.buildingId === "b-cv");
    expect(entrance).toBeDefined();
    expect(svNode).toBeDefined();
    expect(cvNode).toBeDefined();
    expect(svNode!.x).toBeLessThan(0.45);
    expect(cvNode!.x).toBeGreaterThan(0.55);

    const graphNodes: GraphNode[] = analysis.nodes.map((node) => ({
      id: node.key,
      x: node.x,
      y: node.y,
      label: node.label,
      node_type: node.nodeType,
      building_id: node.buildingId,
    }));
    const graphEdges: GraphEdge[] = analysis.edges.map((edge) => ({
      from_node_id: edge.fromKey,
      to_node_id: edge.toKey,
      distance_m: edge.distanceM,
      is_accessible: true,
      is_bidirectional: true,
    }));

    const route = findShortestRoute(graphNodes, graphEdges, entrance!.key, cvNode!.key, true);
    expect(route[0].id).toBe("main-entrance");
    expect(route[route.length - 1].id).toBe(cvNode!.key);

    const steps = describeRouteSteps(route, graphEdges);
    expect(steps[0].instruction).toContain("Start at Main Entrance");
    expect(steps[steps.length - 1].instruction).toContain("C. V. Raman Block");
  });

  it("routes around an obstacle barrier instead of cutting straight through it", () => {
    const width = 40;
    const height = 40;
    const mask = new Uint8Array(width * height).fill(1);
    // Horizontal barrier across y=20 from x=0..30 (leaving a gap at x=31..39)
    for (let x = 0; x <= 30; x += 1) {
      mask[20 * width + x] = 0;
    }

    const path = findWalkableGridPath(
      mask,
      width,
      height,
      { x: 0.25, y: 0.75 },
      { x: 0.25, y: 0.25 },
    );

    expect(path.length).toBeGreaterThan(2);
    // At least one waypoint must detour to the right of the barrier (x > 0.75)
    expect(path.some((point) => point.x > 0.72)).toBe(true);
  });

  it("does not route along outer boundary roads when an interior walkway exists", () => {
    const width = 60;
    const height = 60;
    const mask = new Uint8Array(width * height).fill(1);
    // Block the direct middle (y=24..36, x=15..45) except an interior corridor on the left (x=10..14)
    // while leaving the outer boundary completely open
    for (let y = 24; y <= 36; y += 1) {
      for (let x = 16; x <= 48; x += 1) {
        mask[y * width + x] = 0;
      }
    }

    const path = findWalkableGridPath(
      mask,
      width,
      height,
      { x: 0.7, y: 0.15 },
      { x: 0.7, y: 0.85 },
    );

    // Every intermediate waypoint must avoid the outer boundary edges (< 0.055 or > 0.945)
    const intermediate = path.slice(1, -1);
    expect(intermediate.length).toBeGreaterThan(0);
    expect(
      intermediate.every((pt) => pt.x > 0.055 && pt.x < 0.945 && pt.y > 0.055 && pt.y < 0.945),
    ).toBe(true);
  });
});
