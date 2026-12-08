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
    vi.restoreAllMocks();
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
    expect(screen.getByRole("button", { name: "Download QR (SVG)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download poster (PNG)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Print poster" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Copy website link" }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/`);
    expect(screen.getByRole("button", { name: "Copied link" })).toBeInTheDocument();
  });

  it("downloads the full REVA-themed poster SVG and triggers window.print", async () => {
    const user = userEvent.setup();
    let capturedBlob: Blob | null = null;
    const createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob;
      return "blob:qr-poster";
    });
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    render(
      <MemoryRouter>
        <QrManagementPage />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Download QR (SVG)" }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(capturedBlob).not.toBeNull();

    const svgText = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error ?? new Error("Failed to read SVG blob"));
      reader.readAsText(capturedBlob!);
    });
    expect(svgText).toContain('viewBox="0 0 1080 760"');
    expect(svgText).toContain("#F58220");
    expect(svgText).toContain("#0B2D52");
    expect(svgText).toContain("REVA");
    expect(svgText).toContain("Your Campus. Just a Scan Away!");
    expect(svgText).toContain("Scan Me");
    expect(svgText).toContain("Interactive Campus Map");
    expect(svgText).toContain("Smart Campus.");
    expect(svgText).toContain("Better Experience.");
    expect(svgText).toContain('shape-rendering="crispEdges"');

    await user.click(screen.getByRole("button", { name: "Print poster" }));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });
});
