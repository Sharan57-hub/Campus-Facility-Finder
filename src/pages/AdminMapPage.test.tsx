import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MapManagementPage } from "@/pages/AdminPages";

const mockDeleteNodes = vi.fn().mockResolvedValue({ error: null });
const mockDeleteFromEdges = vi.fn().mockResolvedValue({ error: null });
const mockDeleteToEdges = vi.fn().mockResolvedValue({ error: null });
const mockInsertNode = vi.fn().mockResolvedValue({ error: null });
const mockUpdateNode = vi.fn().mockResolvedValue({ error: null });

vi.mock("@/services/campus", () => ({
  getCampus: vi.fn().mockResolvedValue({
    id: "campus-1",
    institution_id: "inst-1",
    name: "REVA University",
  }),
  getMapImageUrl: vi.fn().mockResolvedValue("https://example.com/map.png"),
  listMapMarkers: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/components/MapCanvas", () => ({
  MapCanvas: ({
    markers,
    onMapClick,
    onMarkerRename,
    onMarkerDelete,
  }: {
    markers: { id: string; label: string }[];
    onMapClick?: (point: { x: number; y: number }) => void;
    onMarkerRename?: (id: string, label: string) => void;
    onMarkerDelete?: (id: string) => void;
  }) => (
    <div>
      <button onClick={() => onMapClick?.({ x: 0.4, y: 0.6 })} type="button">
        Simulate map click
      </button>
      {markers.map((marker) => (
        <div key={marker.id}>
          <button onClick={() => onMarkerRename?.(marker.id, "North Gate")} type="button">
            Popup rename {marker.label}
          </button>
          <button onClick={() => onMarkerDelete?.(marker.id)} type="button">
            Popup delete {marker.label}
          </button>
        </div>
      ))}
    </div>
  ),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: null,
  requireSupabase: () => ({
    from: (table: string) => {
      if (table === "campus_maps") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [
                  {
                    id: "map-1",
                    campus_id: "campus-1",
                    institution_id: "inst-1",
                    floor_id: null,
                    name: "campus-plan.png",
                    map_type: "outdoor",
                    image_path: "inst-1/campus-1/campus-plan.png",
                    image_width: 1000,
                    image_height: 700,
                    is_public: true,
                    is_published: true,
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "floors") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
            }),
          }),
        };
      }
      if (table === "route_nodes") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [
                  {
                    id: "node-1",
                    map_id: "map-1",
                    campus_id: "campus-1",
                    label: "Main Gate",
                    node_type: "entrance",
                    x: 0.25,
                    y: 0.5,
                  },
                ],
                error: null,
              }),
            }),
          }),
          insert: mockInsertNode,
          update: (values: Record<string, unknown>) => ({
            eq: () => ({
              eq: () => mockUpdateNode(values),
            }),
          }),
          delete: () => ({
            eq: () => ({
              eq: mockDeleteNodes,
            }),
          }),
        };
      }
      if (table === "route_edges") {
        return {
          delete: () => ({
            eq: (col: string) => ({
              eq: col === "from_node_id" ? mockDeleteFromEdges : mockDeleteToEdges,
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  }),
}));

describe("MapManagementPage", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("lets admins add, rename, and delete nodes via map popup and node list", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/admin/campus-1/map"]}>
          <Routes>
            <Route element={<MapManagementPage />} path="/admin/:campusId/map" />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByText("Nodes (1)");
    expect(screen.getByText("Main Gate")).toBeInTheDocument();
    expect(screen.queryByLabelText("Node type")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Node name (optional)"), "Library");
    await user.click(screen.getByRole("button", { name: "Simulate map click" }));
    await waitFor(() => {
      expect(mockInsertNode).toHaveBeenCalledWith(
        expect.objectContaining({
          campus_id: "campus-1",
          map_id: "map-1",
          label: "Library",
          node_type: "entrance",
          x: 0.4,
          y: 0.6,
        }),
      );
    });

    await user.click(screen.getByRole("button", { name: "Popup rename Main Gate" }));
    await waitFor(() => {
      expect(mockUpdateNode).toHaveBeenCalledWith({ label: "North Gate" });
    });

    await user.click(screen.getByRole("button", { name: "Edit" }));
    const editInput = screen.getByLabelText("Edit node name");
    await user.clear(editInput);
    await user.type(editInput, "East Gate");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(mockUpdateNode).toHaveBeenCalledWith({ label: "East Gate" });
    });

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(mockDeleteNodes).toHaveBeenCalled();
    });
  });
});
