import { describe, expect, it } from "vitest";
import {
  computeRouteMetrics,
  describeRouteSteps,
  findDefaultStartNodeId,
  findShortestRoute,
  normalizedMapPoint,
  resolveDestinationNodeId,
} from "@/features/navigation/findRoute";

const nodes = [
  { id: "a", x: 0.5, y: 0.9, label: "Main Entrance", node_type: "entrance", building_id: null },
  { id: "b", x: 0.5, y: 0.5, label: "Central Junction", node_type: "junction", building_id: null },
  { id: "c", x: 0.8, y: 0.5, label: "C. V. Raman Block", node_type: "entrance", building_id: "blk-cv" },
];

describe("findShortestRoute", () => {
  it("finds the least-distance path", () => {
    const path = findShortestRoute(
      nodes,
      [
        { from_node_id: "a", to_node_id: "c", distance_m: 20, is_accessible: true, is_bidirectional: true },
        { from_node_id: "a", to_node_id: "b", distance_m: 5, is_accessible: true, is_bidirectional: true },
        { from_node_id: "b", to_node_id: "c", distance_m: 5, is_accessible: true, is_bidirectional: true },
      ],
      "a",
      "c",
    );
    expect(path.map((node) => node.id)).toEqual(["a", "b", "c"]);
  });

  it("excludes inaccessible edges when requested", () => {
    expect(() =>
      findShortestRoute(
        nodes,
        [{ from_node_id: "a", to_node_id: "c", distance_m: 2, is_accessible: false, is_bidirectional: true }],
        "a",
        "c",
        true,
      ),
    ).toThrow("No accessible route");
  });

  it("rejects unknown endpoints and returns a single-node route", () => {
    expect(() => findShortestRoute(nodes, [], "missing", "c")).toThrow("Choose a valid");
    expect(findShortestRoute(nodes, [], "a", "a")).toEqual([nodes[0]]);
  });
});

describe("normalizedMapPoint", () => {
  it("clamps persisted coordinates to the normalized map bounds", () => {
    expect(normalizedMapPoint({ x: -0.2, y: 1.4 })).toEqual({ x: 0, y: 1 });
    expect(() => normalizedMapPoint({ x: Number.NaN, y: 0 })).toThrow("finite numbers");
  });
});

describe("block resolution and step descriptions", () => {
  it("resolves building and facility destination IDs and finds the main entrance", () => {
    expect(findDefaultStartNodeId(nodes)).toBe("a");
    expect(resolveDestinationNodeId("blk-cv", nodes)).toBe("c");
    expect(
      resolveDestinationNodeId("fac-1", nodes, {
        facilities: [{ id: "fac-1", building_id: "blk-cv", name: "Physics Lab" }],
      }),
    ).toBe("c");
  });

  it("computes route distance, walk time, and turn-by-turn steps", () => {
    const edges = [
      { from_node_id: "a", to_node_id: "b", distance_m: 100, is_accessible: true, is_bidirectional: true },
      { from_node_id: "b", to_node_id: "c", distance_m: 80, is_accessible: true, is_bidirectional: true },
    ];
    const route = findShortestRoute(nodes, edges, "a", "c");
    expect(computeRouteMetrics(route, edges)).toEqual({ totalMeters: 180, estimatedMinutes: 2 });

    const steps = describeRouteSteps(route, edges);
    expect(steps.map((step) => step.instruction)).toEqual([
      "Start at Main Entrance.",
      "Head north for 100 m toward Central Junction.",
      "Turn right and walk 80 m to arrive at C. V. Raman Block.",
    ]);
  });
});
