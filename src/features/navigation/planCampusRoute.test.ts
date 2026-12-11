import { describe, expect, it } from "vitest";
import { computeCampusRoute } from "@/features/navigation/planCampusRoute";
import type { GraphNode } from "@/features/navigation/findRoute";

describe("computeCampusRoute with AI path analysis", () => {
  it("traces a walkable AI path around obstacles when no saved route edges exist", async () => {
    const width = 40;
    const height = 40;
    const walkableMask = new Uint8Array(width * height).fill(1);
    const clearance = new Float32Array(width * height).fill(1);

    // Building obstacle barrier across y=20 from x=0..30 (gap on the right x=31..39)
    for (let x = 0; x <= 30; x += 1) {
      const idx = 20 * width + x;
      walkableMask[idx] = 0;
      clearance[idx] = 18;
    }

    const nodes: GraphNode[] = [
      { id: "n-start", x: 0.25, y: 0.75, label: "Main Gate", node_type: "entrance", building_id: null },
      { id: "n-dest", x: 0.25, y: 0.25, label: "Central Library", node_type: "entrance", building_id: "b-1" },
    ];

    const result = await computeCampusRoute({
      nodes,
      edges: [],
      locationChoices: nodes,
      startId: "n-start",
      destinationId: "n-dest",
      accessibleOnly: false,
      walkableGrid: {
        width,
        height,
        walkableMask,
        clearance,
        walkableRatio: 0.9,
      },
    });

    expect(result.source).toBe("ai-path");
    expect(result.route.length).toBeGreaterThan(2);
    expect(result.route[0].id).toBe("n-start");
    expect(result.route[result.route.length - 1].id).toBe("n-dest");
    expect(result.route.some((pt) => pt.x > 0.7)).toBe(true);
  });
});
