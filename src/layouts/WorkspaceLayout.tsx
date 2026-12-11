import {
  BarChart3,
  Building,
  Compass,
  DoorOpen,
  Grid2X2,
  Heart,
  Layers,
  Map,
  Menu,
  MessageCircle,
  QrCode,
  Search,
  Settings,
  Users,
  X,
} from "lucide-react";
import { useState, type PropsWithChildren } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { CampusAiAssistant } from "@/components/CampusAiAssistant";
import { Button } from "@/components/ui";
import routeIcon from "@/assets/figma/brand-route.svg";

const studentItems = [
  { to: "", label: "Overview", icon: Grid2X2 },
  { to: "/map", label: "Explore Campus", icon: Map },
  { to: "/facilities", label: "Search Facilities", icon: Search },
  { to: "/buildings", label: "Buildings", icon: Building },
  { to: "/directions", label: "Directions", icon: Compass },
  { to: "/favourites", label: "Favourites", icon: Heart },
  { to: "/feedback", label: "Feedback", icon: MessageCircle },
  { to: "/profile", label: "Profile", icon: Users },
];

const adminItems = [
  { to: "", label: "Overview", icon: Grid2X2 },
  { to: "/campus-settings", label: "Campus Settings", icon: Settings },
  { to: "/map", label: "Map Management", icon: Map },
  { to: "/buildings", label: "Buildings", icon: Building },
  { to: "/floors", label: "Floors", icon: Layers },
  { to: "/facilities", label: "Facilities", icon: Compass },
  { to: "/rooms", label: "Rooms", icon: DoorOpen },
  { to: "/users", label: "User Management", icon: Users },
  { to: "/feedback", label: "Feedback Management", icon: MessageCircle },
  { to: "/qr", label: "QR Code Management", icon: QrCode },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function WorkspaceLayout({
  children,
  mode = "student",
}: PropsWithChildren<{ mode?: "student" | "faculty" | "admin" }>) {
  const { campusId = "" } = useParams();
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = mode === "admin";
  const base = isAdmin ? `/admin/${campusId}` : `/app/${campusId}/${mode}`;
  const navItems = isAdmin ? adminItems : studentItems;
  const workspaceName = isAdmin ? "Admin workspace" : "Campus workspace";
  const activeTitle = isAdmin ? "Administrator" : mode === "faculty" ? "Faculty" : "Student";

  return (
    <div className="workspace-layout">
      <aside className={menuOpen ? "sidebar open" : "sidebar"}>
        <Link className="brand workspace-brand" to="/">
          <span className="brand-mark">
            <img alt="" src={routeIcon} />
          </span>
          <span className="brand-copy">
            <strong>Campus Facility Finder</strong>
            <small>REVA UNIVERSITY</small>
          </span>
        </Link>
        <div className="sidebar-label">{workspaceName}</div>
        <nav aria-label="Workspace navigation">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              end={!to}
              key={label}
              to={`${base}${to}`}
              onClick={() => setMenuOpen(false)}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
          {mode === "faculty" && (
            <NavLink to={`/app/${campusId}/faculty`}>
              <Users size={16} aria-hidden="true" />
              <span>Faculty dashboard</span>
            </NavLink>
          )}
        </nav>
        <button
          className="sidebar-logout"
          onClick={() => void signOut().catch((error: unknown) => console.error("Sign out failed.", error))}
        >
          <DoorOpen size={16} />
          Log out
        </button>
      </aside>
      {menuOpen && (
        <button
          aria-label="Close navigation"
          className="sidebar-scrim"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <div className="workspace-main">
        <header className="workspace-topbar">
          <Button
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            className="workspace-menu-toggle"
            variant="secondary"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </Button>
          <div className="breadcrumbs">
            <Link to="/">Reva University</Link>
            <span aria-hidden="true">›</span>
            <span>{activeTitle}</span>
          </div>
          <div className="user-chip">
            <span className="user-avatar">{user?.email?.slice(0, 1).toUpperCase() ?? "U"}</span>
            <span>
              <strong>{user?.user_metadata.display_name ?? user?.email ?? "Campus user"}</strong>
              <small>{activeTitle}</small>
            </span>
          </div>
        </header>
        <main className="workspace-content">{children}</main>
      </div>
      <CampusAiAssistant workspaceMode={mode} />
    </div>
  );
}
