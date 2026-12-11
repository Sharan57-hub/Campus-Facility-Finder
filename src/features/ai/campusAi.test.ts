import { describe, expect, it } from "vitest";
import { askCampusAi, buildAiPromptSuggestions, type AiContextData } from "@/features/ai/campusAi";

const sampleContext: AiContextData = {
  campusId: "campus-1",
  campusName: "REVA University",
  buildings: [
    {
      id: "bld-lib",
      name: "Central Library",
      code: "LIB-BLK",
      description: "Reading halls and digital journals",
      address: "Central Plaza",
    },
    {
      id: "bld-adm",
      name: "Admin Block",
      code: "ADM-BLK",
      description: "Admissions office and canteen",
      address: "Main Entrance",
    },
  ],
  facilities: [
    {
      id: "fac-food",
      name: "Campus Food Court",
      category: "Dining",
      description: "Coffee, snacks, and meals",
      availability: "open",
      building_id: "bld-adm",
      floor_id: "fl-1",
    },
  ],
  rooms: [
    {
      id: "rm-101",
      name: "Seminar Hall",
      code: "E-204",
      department: "CSE",
      building_id: "bld-lib",
      floor_id: "fl-2",
    },
  ],
  nodes: [
    {
      id: "node-gate",
      map_id: "map-1",
      x: 0.1,
      y: 0.2,
      label: "Main Gate",
      node_type: "entrance",
      building_id: null,
      marker_id: null,
    },
    {
      id: "node-lib",
      map_id: "map-1",
      x: 0.5,
      y: 0.6,
      label: "Central Library",
      node_type: "entrance",
      building_id: "bld-lib",
      marker_id: null,
    },
  ],
  edges: [
    {
      id: "edge-1",
      institution_id: "inst-1",
      campus_id: "campus-1",
      from_node_id: "node-gate",
      to_node_id: "node-lib",
      distance_m: 120,
      is_accessible: true,
      connection_type: "walkway",
      is_bidirectional: true,
      created_at: "2026-12-09T00:00:00Z",
      updated_at: "2026-12-09T00:00:00Z",
    },
  ],
  markers: [],
  announcements: [
    {
      id: "ann-1",
      title: "Library Extended Hours",
      body: "Open until 10 PM during exams.",
      published_at: "2026-12-09T06:00:00Z",
    },
  ],
};

describe("Campus AI assistant", () => {
  it("generates prompt suggestions synced with campus map nodes", () => {
    const prompts = buildAiPromptSuggestions(sampleContext);
    expect(prompts).toContain("Directions to Main Gate");
    expect(prompts).toContain("Directions to Central Library");
  });

  it("computes walking routes across synced map nodes", async () => {
    const reply = await askCampusAi("How do I walk from Main Gate to Central Library?", sampleContext, "student");
    expect(reply.text).toContain("120 m");
    expect(reply.highlights.length).toBeGreaterThan(0);
    expect(reply.actions.some((a) => a.to.includes("/app/campus-1/student/directions"))).toBe(true);
  });

  it("finds rooms, facilities, and map nodes for natural language queries", async () => {
    const roomReply = await askCampusAi("Where is room E-204?", sampleContext, "visitor");
    expect(roomReply.highlights.some((h) => h.includes("E-204"))).toBe(true);

    const foodReply = await askCampusAi("Where can I get food?", sampleContext, "visitor");
    expect(foodReply.highlights.some((h) => h.includes("Campus Food Court"))).toBe(true);
  });
});
