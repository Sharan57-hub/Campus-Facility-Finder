import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminResourcePage } from "@/pages/AdminPages";

vi.mock("@/auth/AuthProvider", () => ({
  useAuth: () => ({
    session: null,
    user: { id: "admin-user-1", email: "admin@reva.edu.in" },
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
  cleanupBuildingAfterNodeRemoval: vi.fn(),
  getCampus: vi.fn().mockResolvedValue({
    id: "campus-1",
    institution_id: "inst-1",
    name: "REVA University",
    slug: "reva-main",
    description: null,
    is_public: true,
    is_active: true,
  }),
  getMapImageUrl: vi.fn(),
  listMapMarkers: vi.fn(),
  syncBuildingLabelOnRename: vi.fn(),
  syncNodeBuildingStatus: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: null,
  requireSupabase: () => ({
    rpc: vi.fn().mockResolvedValue({
      data: [
        {
          id: "mem-student-1",
          user_id: "stu-1",
          role: "student",
          status: "active",
          display_name: "Asha Student",
          email: "asha@student.reva.edu",
        },
        {
          id: "mem-admin-1",
          user_id: "admin-user-1",
          role: "campus_admin",
          status: "active",
          display_name: "Rajesh Admin",
          email: "admin@reva.edu.in",
        },
      ],
      error: null,
    }),
    from: (table: string) => {
      if (table === "campus_visitors") {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: async () => ({
                  data: [
                    {
                      id: "vis-1",
                      visitor_name: "Parent Visitor",
                      email: "parent@example.com",
                      phone: "9999999999",
                      purpose: "Admissions enquiry",
                      status: "active",
                      notes: null,
                      visited_at: "2026-12-11T04:00:00.000Z",
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      if (table === "feedback") {
        return {
          select: () => ({
            eq: () => ({
              is: () => ({
                order: () => ({
                  limit: async () => ({
                    data: [
                      {
                        id: "inq-1",
                        subject: "Visitor parking gate",
                        message: "Where do guests park?",
                        status: "pending",
                        created_at: "2026-12-11T04:00:00.000Z",
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table ${table}`);
    },
  }),
}));

describe("Separate user management for Students, Visitors, and Administrators", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows separate tabs and records for Students, Visitors, and Administrators", async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/admin/campus-1/users"]}>
          <Routes>
            <Route element={<AdminResourcePage resource="users" />} path="/admin/:campusId/users" />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByText("Asha Student");
    expect(screen.queryByText("Rajesh Admin")).not.toBeInTheDocument();
    expect(screen.queryByText("Parent Visitor")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Visitors/i }));
    await screen.findByText("Parent Visitor");
    expect(screen.getByText("Admissions enquiry")).toBeInTheDocument();
    expect(screen.getByText("Visitor parking gate")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add visitor" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Administrators/i }));
    await screen.findByText("Rajesh Admin");
    expect(screen.getByRole("button", { name: "Add administrator" })).toBeInTheDocument();
  });
});
