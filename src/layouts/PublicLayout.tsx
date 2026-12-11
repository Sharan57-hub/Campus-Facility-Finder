import { Menu, X } from "lucide-react";
import { useState, type PropsWithChildren } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { CampusAiAssistant } from "@/components/CampusAiAssistant";
import { Button } from "@/components/ui";
import { useSelectedEntryRole } from "@/lib/roleSelection";
import routeIcon from "@/assets/figma/brand-route.svg";

const publicLinks = [
  { to: "/", label: "Home" },
  { to: "/map", label: "Explore Campus" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
];

export function PublicLayout({ children }: PropsWithChildren) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useSelectedEntryRole();
  const navigate = useNavigate();

  function handleChangeRole() {
    setMenuOpen(false);
    setSelectedRole(null);
    navigate("/");
  }

  return (
    <div className="public-layout">
      <header className="public-header">
        <Link aria-label="Campus Facility Finder home" className="brand" to="/">
          <span className="brand-mark">
            <img alt="" src={routeIcon} />
          </span>
          <span className="brand-copy">
            <strong>Campus Facility Finder</strong>
            <small>REVA UNIVERSITY</small>
          </span>
        </Link>
        <nav aria-label="Main navigation" className={menuOpen ? "public-nav open" : "public-nav"}>
          {publicLinks.map((link) => (
            <NavLink key={link.to} onClick={() => setMenuOpen(false)} to={link.to}>
              {link.label}
            </NavLink>
          ))}
          {selectedRole && (
            <button className="nav-role-button" onClick={handleChangeRole} type="button">
              Switch role
            </button>
          )}
          <Button className="mobile-login" to="/login/student" variant="secondary">
            Student Login
          </Button>
          <Button className="mobile-login" to="/login/admin">
            Admin Login
          </Button>
        </nav>
        <Button
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          className="mobile-menu-toggle"
          variant="secondary"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
          <span className="sr-only">Menu</span>
        </Button>
        <div className="header-actions">
          {selectedRole && (
            <Button className="desktop-role-switch" variant="secondary" onClick={handleChangeRole}>
              Switch role
            </Button>
          )}
          <Button className="desktop-login" to="/login/student" variant="secondary">
            Student Login
          </Button>
          <Button className="desktop-login" to="/login/admin">
            Admin Login
          </Button>
        </div>
      </header>
      <main>{children}</main>
      <CampusAiAssistant workspaceMode="visitor" />
      <footer className="public-footer">
        <div>
          <strong>Campus Facility Finder</strong>
          <span>Reva University · Campus navigation</span>
        </div>
        <nav aria-label="Footer navigation">
          <Link to="/map">Explore campus</Link>
          <Link to="/about">About</Link>
          <Link to="/contact">Contact</Link>
        </nav>
      </footer>
    </div>
  );
}
