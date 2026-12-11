import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/App";
import { AuthProvider } from "@/auth/AuthProvider";

vi.mock("@/lib/supabase", () => ({
  supabase: null,
  requireSupabase: () => {
    throw new Error("Supabase not configured in unit test.");
  },
}));

function renderApp(initialEntries = ["/"]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <App />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("Role selection gate and direct account creation", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows Student, Visitor, and Administrator options when opening the website", () => {
    renderApp(["/"]);
    expect(screen.getByRole("heading", { name: "Student" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Visitor" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Administrator" })).toBeInTheDocument();
  });

  it("asks for Sign in or Create account when Administrator is selected without email verification", async () => {
    const user = userEvent.setup();
    renderApp(["/"]);

    await user.click(screen.getByRole("button", { name: "Continue as Administrator" }));
    expect(screen.getByRole("heading", { name: "Administrator access" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByRole("heading", { name: "Create administrator account" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account" })).toBeInTheDocument();
    expect(screen.queryByText(/owner/i)).not.toBeInTheDocument();
  });

  it("navigates to student login and registration without email verification", async () => {
    const user = userEvent.setup();
    renderApp(["/"]);

    await user.click(screen.getByRole("button", { name: "Continue as Visitor" }));
    expect(screen.getByRole("heading", { name: /Find Anything/i })).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Switch role" })[0]);
    await user.click(screen.getByRole("button", { name: "Continue as Student" }));
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Create an account" }));
    expect(screen.getByRole("heading", { name: "Create student account" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account" })).toBeInTheDocument();
  });

  it("provides separate login interfaces for students and administrators", () => {
    renderApp(["/login"]);
    expect(screen.getByRole("heading", { name: "Choose your login portal" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Student Login" })).toHaveAttribute("href", "/login/student");
    expect(screen.getByRole("link", { name: "Open Administrator Login" })).toHaveAttribute("href", "/login/admin");

    cleanup();
    renderApp(["/login/admin"]);
    expect(screen.getByRole("heading", { name: "Administrator sign in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in as Administrator" })).toBeInTheDocument();

    cleanup();
    renderApp(["/login/student"]);
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in as Student" })).toBeInTheDocument();
  });
});
