import { describe, expect, it } from "vitest";
import { findShortestRoute, normalizedMapPoint } from "@/features/navigation/findRoute";

const nodes = [
  { id: "a", x: 0, y: 0, label: "Entrance", node_type: "entrance" },
  { id: "b", x: 0.5, y: 0.5, label: "Lift", node_type: "elevator" },
  { id: "c", x: 1, y: 1, label: "Room", node_type: "room" },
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
