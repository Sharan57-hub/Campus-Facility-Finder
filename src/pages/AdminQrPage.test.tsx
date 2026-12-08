import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QrManagementPage } from "@/pages/AdminPages";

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

describe("QrManagementPage", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the REVA phone-themed QR poster and action buttons", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <MemoryRouter>
        <QrManagementPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Website QR code" })).toBeInTheDocument();
    expect(screen.getByLabelText("Mobile phone preview of Campus Facility Finder")).toBeInTheDocument();
    expect(screen.getByText("Your Campus. Just a Scan Away!")).toBeInTheDocument();
    expect(screen.getByText("Scan Me")).toBeInTheDocument();
    expect(screen.getByTitle("REVA University Campus Facility Finder QR code")).toBeInTheDocument();
    expect(screen.getByText("Smart Campus.")).toBeInTheDocument();
    expect(screen.getByText("Better Experience.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy website link" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/`);
    expect(screen.getByRole("button", { name: "Copied link" })).toBeInTheDocument();
  });
});
