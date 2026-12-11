import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CampusMapPage, DirectionsPage } from "@/pages/CampusPages";

vi.mock("@/features/navigation/analyzeMap", async () => {
  const actual = await vi.importActual<typeof import("@/features/navigation/analyzeMap")>(
    "@/features/navigation/analyzeMap",
  );
  return {
    ...actual,
    computeAiWalkablePathFromUrl: vi.fn().mockResolvedValue({
      points: [
        { x: 0.15, y: 0.25 },
        { x: 0.31, y: 0.44 },
        { x: 0.42, y: 0.65 },
      ],
      walkableRatio: 0.85,
    }),
  };
});

vi.mock("@/auth/AuthProvider", () => ({
  useAuth: () => ({
    session: null,
    user: null,
    memberships: [],
    loading: false,
    refreshMemberships: vi.fn(),
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    requestPasswordReset: vi.fn(),
  }),
}));

vi.mock("@/services/campus", () => ({
  getBuildingDetails: vi.fn(),
  getCampus: vi.fn(),
  getCampusMap: vi.fn().mockResolvedValue({
    id: "map-1",
    campus_id: "campus-1",
    institution_id: "inst-1",
    floor_id: null,
    name: "REVA-Campus-Map.png",
    map_type: "outdoor",
    image_path: "inst-1/campus-1/map.png",
    image_width: 1200,
    image_height: 800,
    is_public: true,
    is_published: true,
    created_at: "2026-12-09T06:00:00.000Z",
    updated_at: "2026-12-09T08:00:00.000Z",
  }),
  getMapImageUrl: vi.fn().mockResolvedValue("https://example.com/map.png"),
  listCampusBuildings: vi.fn().mockResolvedValue([]),
  listMapMarkers: vi.fn().mockResolvedValue([]),
  listMapNodes: vi.fn().mockResolvedValue([
    {
      id: "node-1",
      map_id: "map-1",
      label: "Central Library",
      node_type: "entrance",
      x: 0.42,
      y: 0.65,
      building_id: null,
      created_at: "2026-12-09T07:55:00.000Z",
      updated_at: "2026-12-09T08:05:00.000Z",
    },
    {
      id: "node-2",
      map_id: "map-1",
      label: "Main Gate",
      node_type: "entrance",
      x: 0.15,
      y: 0.25,
      building_id: null,
      created_at: "2026-12-09T07:50:00.000Z",
      updated_at: "2026-12-09T08:01:00.000Z",
    },
  ]),
  searchFacilities: vi.fn(),
  searchRooms: vi.fn(),
}));

vi.mock("@/components/MapCanvas", () => ({
  MapCanvas: ({
    markers,
    highlightedNodeId,
    route = [],
  }: {
    markers: { id: string; label: string }[];
    highlightedNodeId?: string;
    route?: Array<{ id: string; label: string | null }>;
  }) => (
    <div
      data-highlighted={highlightedNodeId ?? ""}
      data-route-count={route.length}
      data-testid="map-canvas"
    >
      {markers.map((marker) => (
        <span key={marker.id}>Map pin: {marker.label}</span>
      ))}
    </div>
  ),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: null,
  requireSupabase: () => ({
    from: () => ({
      select: () => {
        const result = {
          eq: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
            }),
            then: (resolve: (val: { data: unknown[]; error: null }) => unknown) =>
              Promise.resolve(resolve({ data: [], error: null })),
          }),
          then: (resolve: (val: { data: unknown[]; error: null }) => unknown) =>
            Promise.resolve(resolve({ data: [], error: null })),
        };
        return result;
      },
    }),
  }),
}));

describe("CampusMapPage latest map details for students and visitors", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("syncs quickbar chips and dropdown with admin-added map nodes", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/campus/campus-1/map"]}>
          <Routes>
            <Route element={<CampusMapPage />} path="/campus/:campusId/map" />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByText("Latest map updates");
    expect(screen.getByText(/REVA-Campus-Map\.png/)).toBeInTheDocument();
    expect(screen.getByText("2 nodes")).toBeInTheDocument();
    expect(screen.getByText("Map pin: Central Library")).toBeInTheDocument();
    expect(screen.getByText("Map pin: Main Gate")).toBeInTheDocument();

    // Quickbar chips and dropdown reflect actual nodes instead of static defaults
    const chipsContainer = screen.getByLabelText("Campus map nodes");
    expect(chipsContainer).toHaveTextContent("Central Library");
    expect(chipsContainer).toHaveTextContent("Main Gate");
    expect(screen.queryByRole("button", { name: "Admissions" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Central Library" }));
    expect(screen.getByTestId("map-canvas")).toHaveAttribute("data-highlighted", "route:node-1");
    expect(screen.getByText(/Central Library · Updated/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Jump to map node"), "node-2");
    expect(screen.getByTestId("map-canvas")).toHaveAttribute("data-highlighted", "route:node-2");
    expect(screen.getByText(/Main Gate · Updated/)).toBeInTheDocument();

    // Test in-map AI Path Analysis directions from Main Gate to Central Library
    await user.selectOptions(screen.getByLabelText("Starting place"), "node-2");
    await user.selectOptions(screen.getByLabelText("Destination place"), "node-1");
    await user.click(screen.getByRole("button", { name: "Show AI directions" }));
    await screen.findByText(/Start at Main Gate\./i);
    expect(screen.getAllByText("AI Path Analysis").length).toBeGreaterThanOrEqual(2);
    expect(Number(screen.getByTestId("map-canvas").getAttribute("data-route-count"))).toBe(3);
  });

  it("shows Show directions without Accessible route only on DirectionsPage and computes AI path", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/campus/campus-1/directions"]}>
          <Routes>
            <Route element={<DirectionsPage visitor />} path="/campus/:campusId/directions" />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByLabelText("Starting location");
    expect(screen.queryByText(/Accessible route only/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plan route" })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Starting location"), "node-2");
    await user.selectOptions(screen.getByLabelText("Destination block / location"), "node-1");
    await user.click(screen.getByRole("button", { name: "Show directions" }));

    await screen.findByText(/Start at Main Gate\./i);
    expect(screen.getByText("AI Path Analysis")).toBeInTheDocument();
    expect(Number(screen.getByTestId("map-canvas").getAttribute("data-route-count"))).toBe(3);
  });
});
