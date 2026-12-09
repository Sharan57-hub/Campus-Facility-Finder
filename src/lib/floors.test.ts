import { describe, expect, it } from "vitest";
import { generateFloorSpecs } from "./floors";

describe("generateFloorSpecs", () => {
  it("generates Ground Floor + upper floors when starting from empty building", () => {
    expect(generateFloorSpecs({ count: 4, includeGroundFloor: true })).toEqual([
      { level: 0, name: "Ground Floor" },
      { level: 1, name: "First Floor" },
      { level: 2, name: "Second Floor" },
      { level: 3, name: "Third Floor" },
    ]);
  });

  it("starts at First Floor when Ground Floor is excluded", () => {
    expect(generateFloorSpecs({ count: 3, includeGroundFloor: false })).toEqual([
      { level: 1, name: "First Floor" },
      { level: 2, name: "Second Floor" },
      { level: 3, name: "Third Floor" },
    ]);
  });

  it("appends after existing floors without level or name collisions", () => {
    expect(
      generateFloorSpecs({
        count: 2,
        includeGroundFloor: true,
        existingLevels: [0, 1],
        existingNames: ["Ground Floor", "First Floor"],
      }),
    ).toEqual([
      { level: 2, name: "Second Floor" },
      { level: 3, name: "Third Floor" },
    ]);
  });
});
