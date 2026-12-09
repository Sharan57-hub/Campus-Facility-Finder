import { describe, expect, it } from "vitest";
import { resolveVisitorNeedTarget } from "./visitorNeeds";

const sampleData = {
  nodes: [
    { id: "n-gate", x: 0.2, y: 0.1, label: "Main Entrance", node_type: "entrance", building_id: null },
    { id: "n-adm", x: 0.4, y: 0.3, label: "Administrative & Food Court Block (ADM-BLK)", node_type: "entrance", building_id: "b-adm" },
    { id: "n-lib", x: 0.6, y: 0.5, label: "REVA Central Library (LIB-BLK)", node_type: "entrance", building_id: "b-lib" },
  ],
  buildings: [
    { id: "b-adm", name: "Administrative & Food Court Block", code: "ADM-BLK" },
    { id: "b-lib", name: "REVA Central Library", code: "LIB-BLK" },
  ],
  facilities: [
    { id: "f-food", name: "REVA Food Court & Cafe", category: "Dining", building_id: "b-adm" },
    { id: "f-park", name: "Main Gate Visitor & Student Parking", category: "Parking", building_id: null },
  ],
};

describe("resolveVisitorNeedTarget", () => {
  it("routes admissions, food, and washrooms to the right campus block", () => {
    expect(resolveVisitorNeedTarget("admissions", sampleData).nodeId).toBe("n-adm");
    expect(resolveVisitorNeedTarget("food", sampleData).nodeId).toBe("n-adm");
    expect(resolveVisitorNeedTarget("washrooms", sampleData).nodeId).toBe("n-adm");
    expect(resolveVisitorNeedTarget("library", sampleData).nodeId).toBe("n-lib");
    expect(resolveVisitorNeedTarget("parking", sampleData).nodeId).toBe("n-gate");
  });
});
