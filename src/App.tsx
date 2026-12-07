import { Navigate, Route, Routes, useParams } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { Button, Card, EmptyState, LoadingState } from "@/components/ui";
import { WorkspaceLayout } from "@/layouts/WorkspaceLayout";
import { PublicLayout } from "@/layouts/PublicLayout";
import {
  AboutPage,
  CampusLandingRedirect,
  ContactPage,
  ForgotPasswordPage,
  HomePage,
  LoginPage,
  MapEntryPage,
  RegisterPage,
  ResetPasswordPage,
} from "@/pages/PublicPages";
import {
  AnnouncementsPage,
  BuildingDetailsPage,
  CampusDashboardPage,
  CampusMapPage,
  DirectionsPage,
  FacilitySearchPage,
  FeedbackPage,
  FavouritesPage,
  ProfilePage,
} from "@/pages/CampusPages";
import {
  AdminDashboardPage,
  AdminResourcePage,
  AdminSettingsPage,
  CampusSettingsPage,
  MapManagementPage,
  QrLocationPage,
  QrManagementPage,
  ReportsPage,
} from "@/pages/AdminPages";

type Role = "student" | "faculty" | "campus_admin";

function ProtectedWorkspace({
  role,
  children,
}: {
  role: Role | Role[];
  children: ReactNode;
}) {
  const { campusId = "" } = useParams();
  const { user, memberships, loading } = useAuth();
  if (loading) return <LoadingState label="Checking your campus access…" />;
  if (!user) return <Navigate replace to="/login" />;
  const allowedRoles = Array.isArray(role) ? role : [role];
  const membership = memberships.find(
    (item) =>
      allowedRoles.includes(item.role) &&
      (item.campus_id === null || item.campus_id === campusId),
  );
  if (!membership) {
    return (
      <PublicLayout>
        <section className="page-section">
          <EmptyState
            title="Campus access required"
            description="Your account does not have an active membership for this campus and role."
            action={<Button to="/">Return to campus finder</Button>}
          />
        </section>
      </PublicLayout>
    );
  }
  return <>{children}</>;
}

function Workspace({
  mode,
  role,
  children,
}: {
  mode: "student" | "faculty" | "admin";
  role: Role | Role[];
  children: ReactNode;
}) {
  return (
    <ProtectedWorkspace role={role}>
      <WorkspaceLayout mode={mode}>{children}</WorkspaceLayout>
    </ProtectedWorkspace>
  );
}

function AppEntry() {
  const { memberships, loading } = useAuth();
  if (loading) return <LoadingState label="Loading your campus access…" />;
  const membership = memberships.find((item) => item.status === "active");
  if (!membership) {
    return (
      <PublicLayout>
        <section className="page-section narrow-section">
          <Card>
            <h1>No campus membership</h1>
            <p className="muted">Ask a campus administrator to add your account to a campus.</p>
            <Button to="/">Explore public campuses</Button>
          </Card>
        </section>
      </PublicLayout>
    );
  }
  const path =
    membership.role === "campus_admin"
      ? `/admin/${membership.campus_id ?? ""}`
      : `/app/${membership.campus_id ?? ""}/${membership.role}`;
  if (membership.campus_id === null) {
    return (
      <PublicLayout>
        <section className="page-section">
          <EmptyState title="Choose a campus" description="Your institution membership spans campuses. Open a public campus or contact an administrator for a campus-specific assignment." action={<Button to="/map">Choose a campus</Button>} />
        </section>
      </PublicLayout>
    );
  }
  return <Navigate replace to={path} />;
}

function NotFoundPage() {
  return (
    <PublicLayout>
      <section className="page-section">
        <EmptyState title="Page not found" description="This route is not part of the campus finder." action={<Button to="/">Go to home</Button>} />
      </section>
    </PublicLayout>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<HomePage />} path="/" />
      <Route element={<AboutPage />} path="/about" />
      <Route element={<ContactPage />} path="/contact" />
      <Route element={<MapEntryPage />} path="/map" />
      <Route element={<MapEntryPage />} path="/facilities" />
      <Route element={<LoginPage />} path="/login" />
      <Route element={<RegisterPage />} path="/register" />
      <Route element={<ForgotPasswordPage />} path="/forgot-password" />
      <Route element={<ResetPasswordPage />} path="/reset-password" />
      <Route element={<AppEntry />} path="/app" />
      <Route element={<CampusLandingRedirect />} path="/campus-entry" />

      <Route element={<PublicCampusPage page={<CampusMapPage />} />} path="/campus/:campusId/map" />
      <Route element={<PublicCampusPage page={<FacilitySearchPage visitor />} />} path="/campus/:campusId/facilities" />
      <Route element={<PublicCampusPage page={<BuildingDetailsPage visitor />} />} path="/campus/:campusId/buildings/:buildingId" />
      <Route element={<PublicCampusPage page={<DirectionsPage visitor />} />} path="/campus/:campusId/directions" />
      <Route element={<PublicCampusPage page={<AnnouncementsPage />} />} path="/campus/:campusId/announcements" />

      <Route element={<Workspace mode="student" role={["student", "faculty"]}><CampusDashboardPage /></Workspace>} path="/app/:campusId/student" />
      <Route element={<Workspace mode="faculty" role="faculty"><CampusDashboardPage mode="faculty" /></Workspace>} path="/app/:campusId/faculty" />
      <Route element={<Workspace mode="student" role={["student", "faculty"]}><CampusMapPage /></Workspace>} path="/app/:campusId/student/map" />
      <Route element={<Workspace mode="student" role={["student", "faculty"]}><FacilitySearchPage /></Workspace>} path="/app/:campusId/student/facilities" />
      <Route element={<Workspace mode="student" role={["student", "faculty"]}><FacilitySearchPage /></Workspace>} path="/app/:campusId/student/buildings" />
      <Route element={<Workspace mode="student" role={["student", "faculty"]}><BuildingDetailsPage /></Workspace>} path="/app/:campusId/student/buildings/:buildingId" />
      <Route element={<Workspace mode="student" role={["student", "faculty"]}><DirectionsPage /></Workspace>} path="/app/:campusId/student/directions" />
      <Route element={<Workspace mode="student" role={["student", "faculty"]}><FavouritesPage /></Workspace>} path="/app/:campusId/student/favourites" />
      <Route element={<Workspace mode="student" role={["student", "faculty"]}><FeedbackPage /></Workspace>} path="/app/:campusId/student/feedback" />
      <Route element={<Workspace mode="student" role={["student", "faculty"]}><ProfilePage /></Workspace>} path="/app/:campusId/student/profile" />
      <Route element={<Workspace mode="student" role={["student", "faculty"]}><AnnouncementsPage /></Workspace>} path="/app/:campusId/student/announcements" />
      <Route element={<Workspace mode="faculty" role="faculty"><CampusMapPage /></Workspace>} path="/app/:campusId/faculty/map" />
      <Route element={<Workspace mode="faculty" role="faculty"><FacilitySearchPage mode="faculty" /></Workspace>} path="/app/:campusId/faculty/facilities" />
      <Route element={<Workspace mode="faculty" role="faculty"><FacilitySearchPage mode="faculty" /></Workspace>} path="/app/:campusId/faculty/buildings" />
      <Route element={<Workspace mode="faculty" role="faculty"><BuildingDetailsPage mode="faculty" /></Workspace>} path="/app/:campusId/faculty/buildings/:buildingId" />
      <Route element={<Workspace mode="faculty" role="faculty"><DirectionsPage /></Workspace>} path="/app/:campusId/faculty/directions" />
      <Route element={<Workspace mode="faculty" role="faculty"><FavouritesPage mode="faculty" /></Workspace>} path="/app/:campusId/faculty/favourites" />
      <Route element={<Workspace mode="faculty" role="faculty"><FeedbackPage /></Workspace>} path="/app/:campusId/faculty/feedback" />
      <Route element={<Workspace mode="faculty" role="faculty"><ProfilePage /></Workspace>} path="/app/:campusId/faculty/profile" />
      <Route element={<Workspace mode="faculty" role="faculty"><AnnouncementsPage /></Workspace>} path="/app/:campusId/faculty/announcements" />

      <Route element={<Workspace mode="admin" role="campus_admin"><AdminDashboardPage /></Workspace>} path="/admin/:campusId" />
      <Route element={<Workspace mode="admin" role="campus_admin"><MapManagementPage /></Workspace>} path="/admin/:campusId/map" />
      <Route element={<Workspace mode="admin" role="campus_admin"><AdminResourcePage resource="buildings" /></Workspace>} path="/admin/:campusId/buildings" />
      <Route element={<Workspace mode="admin" role="campus_admin"><AdminResourcePage resource="floors" /></Workspace>} path="/admin/:campusId/floors" />
      <Route element={<Workspace mode="admin" role="campus_admin"><AdminResourcePage resource="facilities" /></Workspace>} path="/admin/:campusId/facilities" />
      <Route element={<Workspace mode="admin" role="campus_admin"><AdminResourcePage resource="rooms" /></Workspace>} path="/admin/:campusId/rooms" />
      <Route element={<Workspace mode="admin" role="campus_admin"><AdminResourcePage resource="users" /></Workspace>} path="/admin/:campusId/users" />
      <Route element={<Workspace mode="admin" role="campus_admin"><FeedbackPage admin /></Workspace>} path="/admin/:campusId/feedback" />
      <Route element={<Workspace mode="admin" role="campus_admin"><QrManagementPage /></Workspace>} path="/admin/:campusId/qr" />
      <Route element={<Workspace mode="admin" role="campus_admin"><ReportsPage /></Workspace>} path="/admin/:campusId/reports" />
      <Route element={<Workspace mode="admin" role="campus_admin"><CampusSettingsPage /></Workspace>} path="/admin/:campusId/campus-settings" />
      <Route element={<Workspace mode="admin" role="campus_admin"><AdminSettingsPage /></Workspace>} path="/admin/:campusId/settings" />
      <Route element={<PublicCampusPage page={<QrLocationPage />} />} path="/qr/:token" />

      <Route element={<NotFoundPage />} path="*" />
    </Routes>
  );
}

function PublicCampusPage({ page }: { page: ReactNode }) {
  return <PublicLayout><section className="page-section campus-page">{page}</section></PublicLayout>;
}
