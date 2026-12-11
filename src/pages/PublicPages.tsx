import { useEffect, useState } from "react";
import { Building2, Compass, GraduationCap, ShieldCheck, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { triggerCampusAiPrompt } from "@/features/ai/campusAi";
import { Button, Card, EmptyState, ErrorState, FormField, LoadingState, PageTitle } from "@/components/ui";
import { VISITOR_NEEDS } from "@/features/navigation/visitorNeeds";
import { useSelectedEntryRole } from "@/lib/roleSelection";
import { requireSupabase, supabase } from "@/lib/supabase";
import { listPublicCampuses, listPublishedCampusNodes } from "@/services/campus";
import { PublicLayout } from "@/layouts/PublicLayout";
import arrowIcon from "@/assets/figma/icon-arrow.svg";
import bookIcon from "@/assets/figma/icon-book.svg";
import buildingIcon from "@/assets/figma/icon-building-alt.svg";
import cupIcon from "@/assets/figma/icon-cup-alt.svg";
import mapIcon from "@/assets/figma/icon-map.svg";
import medicalIcon from "@/assets/figma/icon-medical.svg";
import parkingIcon from "@/assets/figma/icon-parking.svg";
import pinIcon from "@/assets/figma/icon-pin.svg";
import searchIcon from "@/assets/figma/icon-search.svg";
import sportsIcon from "@/assets/figma/icon-sports.svg";
import academicWing from "@/assets/figma/academic-wing.svg";
import campusBase from "@/assets/figma/campus-base.svg";
import campusFrame from "@/assets/figma/campus-frame.svg";
import campusFurniture from "@/assets/figma/campus-furniture.svg";
import campusGrid from "@/assets/figma/campus-grid.svg";
import campusPaths from "@/assets/figma/campus-paths.svg";
import library from "@/assets/figma/library.svg";
import libraryMapPin from "@/assets/figma/library-map-pin.svg";
import soccerField from "@/assets/figma/soccer-field.svg";
import treeEast from "@/assets/figma/tree-east.svg";
import treeFront from "@/assets/figma/tree-front.svg";
import treeNorth from "@/assets/figma/tree-north.svg";
import treeSouth from "@/assets/figma/tree-south.svg";
import treeWest from "@/assets/figma/tree-west.svg";
import wayfindingMarkers from "@/assets/figma/wayfinding-markers.svg";

const loginSchema = z.object({
  email: z.string().email("Enter a valid university email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

const signupSchema = z.object({
  name: z.string().min(2, "Enter your name."),
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters."),
  campusId: z.string().optional(),
});

export function HomePage() {
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useSelectedEntryRole();
  const [adminChoiceOpen, setAdminChoiceOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const { data: campuses, isLoading, error } = useQuery({
    queryKey: ["public-campuses"],
    queryFn: listPublicCampuses,
    enabled: selectedRole !== null && Boolean(supabase),
  });
  const primaryCampus = campuses?.[0];
  const syncedNodesQuery = useQuery({
    queryKey: ["home-map-nodes", primaryCampus?.id],
    queryFn: () => listPublishedCampusNodes(primaryCampus!.id),
    enabled: Boolean(selectedRole !== null && primaryCampus?.id && supabase),
  });
  const primaryMapPath = primaryCampus ? `/campus/${primaryCampus.id}/map` : "/map";
  const primaryPlacesPath = primaryCampus ? `/campus/${primaryCampus.id}/facilities` : "/facilities";
  const primaryBuildingsPath = primaryCampus ? `/campus/${primaryCampus.id}/buildings` : "/facilities";

  useEffect(() => {
    if (selectedRole !== "visitor" || !primaryCampus || !supabase) return;
    const visitKey = `cff.visitorLogged.${primaryCampus.id}`;
    try {
      if (window.sessionStorage.getItem(visitKey)) return;
      window.sessionStorage.setItem(visitKey, "1");
    } catch {
      return;
    }
    void requireSupabase()
      .from("campus_visitors")
      .insert({
        institution_id: primaryCampus.institution_id,
        campus_id: primaryCampus.id,
        visitor_name: "Campus Visitor",
        email: null,
        phone: null,
        purpose: "Self-service campus portal",
        status: "active",
        notes: "Logged via Visitor entry",
      })
      .then(() => undefined, () => undefined);
  }, [primaryCampus, selectedRole]);

  const syncedSuggestions = (syncedNodesQuery.data ?? [])
    .filter((node) => Boolean(node.label?.trim()))
    .slice()
    .sort((a, b) => Number(Boolean(b.building_id)) - Number(Boolean(a.building_id)))
    .slice(0, 6);

  if (selectedRole === null) {
    return (
      <PublicLayout>
        <section className="role-gate-section">
          <div className="role-gate-header">
            <span className="eyebrow hero-eyebrow"><img alt="" src={pinIcon} />REVA UNIVERSITY</span>
            <h1>Welcome to Campus Facility Finder</h1>
            <p className="muted">
              {adminChoiceOpen
                ? "Sign in with an existing administrator account, or create a new administrator account to get started immediately."
                : "Select your role to continue to the Reva University campus portal."}
            </p>
          </div>
          {!adminChoiceOpen ? (
            <div className="role-grid">
              <Card className="role-card">
                <span className="icon-tile"><GraduationCap size={20} /></span>
                <h2>Student</h2>
                <p>Sign in or create a student account to save favourite places and plan campus routes.</p>
                <Button
                  onClick={() => {
                    setSelectedRole("student");
                    navigate("/login/student");
                  }}
                >
                  Continue as Student
                </Button>
              </Card>
              <Card className="role-card">
                <span className="icon-tile"><Compass size={20} /></span>
                <h2>Visitor</h2>
                <p>Explore Reva University maps, buildings, facilities, and walking directions without signing in.</p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSelectedRole("visitor");
                  }}
                >
                  Continue as Visitor
                </Button>
              </Card>
              <Card className="role-card">
                <span className="icon-tile"><ShieldCheck size={20} /></span>
                <h2>Administrator</h2>
                <p>Manage campus buildings, maps, walking routes, QR codes, and facility records.</p>
                <Button
                  variant="secondary"
                  onClick={() => setAdminChoiceOpen(true)}
                >
                  Continue as Administrator
                </Button>
              </Card>
            </div>
          ) : (
            <Card className="admin-choice-card">
              <p className="eyebrow">REVA UNIVERSITY · ADMINISTRATOR</p>
              <h2>Administrator access</h2>
              <p className="muted">
                Sign in to an existing administrator account, or create a new administrator account and start managing campus buildings, maps, and facilities right away.
              </p>
              <div className="admin-choice-actions">
                <Button
                  onClick={() => {
                    setSelectedRole("admin");
                    navigate("/login/admin");
                  }}
                >
                  Sign in
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSelectedRole("admin");
                    navigate("/register/admin");
                  }}
                >
                  Create account
                </Button>
                <Button variant="ghost" onClick={() => setAdminChoiceOpen(false)}>
                  Back to role options
                </Button>
              </div>
            </Card>
          )}
        </section>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow hero-eyebrow"><img alt="" src={pinIcon} />REVA UNIVERSITY</span>
          <h1>Find Anything.<br />Anywhere on Campus.</h1>
          <h2>Find your destination. Explore your campus.</h2>
          <p>Find classrooms, facilities, services, and accessible routes across your campus.</p>
          <form
            className="hero-search"
            onSubmit={(event) => {
              event.preventDefault();
              const trimmed = searchText.trim();
              navigate(trimmed ? `${primaryPlacesPath}?q=${encodeURIComponent(trimmed)}` : primaryPlacesPath);
            }}
          >
            <img alt="" className="hero-search-icon" src={searchIcon} />
            <input
              aria-label="Search a building, admissions, food, or washrooms"
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Try “admissions”, “food”, “washrooms”, or “library”"
              value={searchText}
            />
            <Button type="submit">Search</Button>
          </form>
          <div className="hero-actions">
            <Button to={primaryMapPath} icon={<img alt="" className="button-icon" src={mapIcon} />}>Explore Campus</Button>
            <Button
              icon={<Sparkles size={16} aria-hidden="true" />}
              onClick={() => triggerCampusAiPrompt(searchText.trim() || undefined)}
              variant="secondary"
            >
              Ask Campus AI
            </Button>
            <span className="hero-access-note">No login needed</span>
          </div>
          <div className="hero-suggestions" aria-label={syncedSuggestions.length ? "Campus map suggestions" : "Popular visitor destinations"}>
            <span className="hero-suggestions-label">{syncedSuggestions.length ? "Map suggestions:" : "Quick needs:"}</span>
            {syncedSuggestions.length
              ? syncedSuggestions.map((node) => (
                  <Link
                    className="need-pill"
                    key={node.id}
                    to={`${primaryMapPath}?destination=${encodeURIComponent(node.id)}`}
                  >
                    {node.label}{node.building_id ? " · Building" : ""}
                  </Link>
                ))
              : VISITOR_NEEDS.slice(0, 6).map((need) => (
                  <Link className="need-pill" key={need.key} to={`${primaryPlacesPath}?need=${need.key}`}>
                    {need.shortLabel}
                  </Link>
                ))}
          </div>
        </div>
        <CampusArtwork />
      </section>
      <section className="section-wrap pale-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">VISITOR ESSENTIALS</p>
            <h2>What do you need right now?</h2>
          </div>
          <div className="admin-choice-actions">
            <Link className="text-link" to={primaryBuildingsPath}>Browse buildings</Link>
            <Link className="text-link" to={primaryPlacesPath}>Browse all places <img alt="" className="arrow-icon" src={arrowIcon} /></Link>
          </div>
        </div>
        <div className="need-grid">
          {VISITOR_NEEDS.map((need) => (
            <Link className="need-card" key={need.key} to={`${primaryPlacesPath}?need=${need.key}`}>
              <span className="icon-tile"><Building2 size={18} aria-hidden="true" /></span>
              <div>
                <strong>{need.label}</strong>
                <p>{need.description}</p>
              </div>
              <span className="need-card-cta">View place details →</span>
            </Link>
          ))}
        </div>
      </section>
      <section className="section-wrap">
        <div className="section-heading">
          <div><p className="eyebrow">START HERE</p><h2>Choose a campus</h2></div>
          <Link className="text-link" to={primaryMapPath}>Explore campus <img alt="" className="arrow-icon" src={arrowIcon} /></Link>
        </div>
        {isLoading ? <LoadingState label="Loading public campuses…" /> : null}
        {error ? <ErrorState error={error} /> : null}
        {!isLoading && !error && !campuses?.length ? (
          <EmptyState title="No public campuses yet" description="A campus administrator must publish a campus before it appears here." />
        ) : null}
        <div className="campus-grid">
          {campuses?.map((campus) => (
            <Card className="destination-card" key={campus.id}>
              <span className="icon-tile"><Building2 size={18} /></span>
              <h3>{campus.name}</h3>
              <p>{campus.description ?? "Explore campus buildings and facilities."}</p>
              <Button to={`/campus/${campus.id}/map`} variant="secondary">Explore this campus</Button>
            </Card>
          ))}
        </div>
      </section>
      <section className="section-wrap pale-section">
        <p className="eyebrow">CAMPUS DIRECTORY</p>
        <h2>Browse facilities by category</h2>
        <div className="category-grid">
          <CategoryItem icon={buildingIcon} label="Academics" to="/map?category=Academic" />
          <CategoryItem icon={bookIcon} label="Libraries" to="/map?category=Library" />
          <CategoryItem icon={cupIcon} label="Dining" to="/map?category=Dining" />
          <CategoryItem icon={sportsIcon} label="Recreation" to="/map?category=Sports" />
          <CategoryItem icon={medicalIcon} label="Health" to="/map?category=Health" />
          <CategoryItem icon={parkingIcon} label="Parking" to="/map?category=Parking" />
        </div>
      </section>
      <section className="section-wrap how-section">
        <p className="eyebrow">WAYFINDING IN THREE STEPS</p>
        <h2>How it works</h2>
        <div className="three-grid">
          <Card><span className="step-number">01</span><h3>Find a place</h3><p>Search by building, facility, or room number.</p></Card>
          <Card><span className="step-number">02</span><h3>See it on the map</h3><p>Check the building, floor, and location details.</p></Card>
          <Card><span className="step-number">03</span><h3>Get directions</h3><p>Follow a walking route or choose an accessible option.</p></Card>
        </div>
      </section>
      <section className="campus-feature">
        <div>
          <p className="eyebrow">MADE FOR CAMPUS LIFE</p>
          <h2>Know before you go.</h2>
          <p>Floor-by-floor room listings, opening hours at a glance, and step-free walking routes.</p>
        </div>
        <div className="campus-feature-actions">
          <Button to="/map" icon={<img alt="" className="button-icon" src={mapIcon} />}>Open the campus map</Button>
          <Button to="/about" variant="secondary">Learn about Reva University</Button>
        </div>
      </section>
    </PublicLayout>
  );
}

function CampusArtwork() {
  return (
    <div aria-label="Illustrated campus map with academic buildings and a location pin" className="campus-artwork" role="img">
      <div className="campus-illustration-stage">
        <img alt="" className="campus-art-layer campus-art-frame" src={campusFrame} />
        <img alt="" className="campus-art-layer campus-art-grid" src={campusGrid} />
        <img alt="" className="campus-art-layer campus-art-base" src={campusBase} />
        <img alt="" className="campus-art-layer campus-art-paths" src={campusPaths} />
        <img alt="" className="campus-art-layer campus-art-field" src={soccerField} />
        <img alt="" className="campus-art-layer campus-art-wing" src={academicWing} />
        <img alt="" className="campus-art-layer campus-art-library" src={library} />
        <img alt="" className="campus-art-layer campus-art-tree-west" src={treeWest} />
        <img alt="" className="campus-art-layer campus-art-tree-north" src={treeNorth} />
        <img alt="" className="campus-art-layer campus-art-tree-east" src={treeEast} />
        <img alt="" className="campus-art-layer campus-art-tree-south" src={treeSouth} />
        <img alt="" className="campus-art-layer campus-art-tree-front" src={treeFront} />
        <img alt="" className="campus-art-layer campus-art-furniture" src={campusFurniture} />
        <img alt="" className="campus-art-layer campus-art-wayfinding" src={wayfindingMarkers} />
        <img alt="" className="campus-art-layer campus-art-pin" src={libraryMapPin} />
      </div>
    </div>
  );
}

function CategoryItem({ icon, label, to }: { icon: string; label: string; to?: string }) {
  const content = <><span className="icon-tile"><img alt="" src={icon} /></span><strong>{label}</strong></>;
  return to ? <Link className="category-tile" to={to}>{content}</Link> : <div className="category-tile">{content}</div>;
}

export function AboutPage() {
  return (
    <PublicLayout>
      <section className="page-section">
        <PageTitle eyebrow="REVA UNIVERSITY" title="One campus. More ways to explore." description="Campus Facility Finder brings buildings, rooms, and walking routes together in one place." />
        <div className="three-grid feature-grid">
          <Card><h2>For visitors</h2><p>Find public destinations and essential campus services.</p></Card>
          <Card><h2>For students and faculty</h2><p>Search facilities, view details, and plan routes around campus.</p></Card>
          <Card><h2>For different mobility needs</h2><p>Surface accessibility details and accessible route options where campus data is available.</p></Card>
        </div>
        <Button to="/map">Explore campus map</Button>
      </section>
    </PublicLayout>
  );
}

const contactSchema = z.object({
  campusId: z.string().uuid("Choose a campus."),
  subject: z.string().min(3).max(120),
  message: z.string().min(10).max(4000),
});

type ContactValues = z.infer<typeof contactSchema>;

export function ContactPage() {
  const campuses = useQuery({ queryKey: ["public-campuses"], queryFn: listPublicCampuses });
  const [submitted, setSubmitted] = useState(false);
  const form = useForm<ContactValues>({ resolver: zodResolver(contactSchema) });
  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitted(false);
    const campus = campuses.data?.find((item) => item.id === values.campusId);
    if (!campus) {
      form.setError("campusId", { message: "Selected campus is unavailable." });
      return;
    }
    const { error } = await requireSupabase().from("feedback").insert({
      institution_id: campus.institution_id,
      campus_id: campus.id,
      user_id: null,
      category: "general",
      subject: values.subject,
      message: values.message,
      status: "pending",
      is_public: false,
    });
    if (error) {
      form.setError("root", { message: error.message });
      return;
    }
    form.reset();
    setSubmitted(true);
  });
  return (
    <PublicLayout>
      <section className="page-section contact-section">
        <PageTitle eyebrow="CAMPUS SUPPORT" title="How can we help?" description="Contact the visitor desk or send a question about the campus directory." />
        <div className="contact-grid">
          <Card><h2>Visitor desk</h2><p>Choose the campus your question is about and the relevant campus team will receive your message.</p></Card>
          <Card>
            <h2>Contact the campus team</h2>
            {campuses.error && <ErrorState error={campuses.error} />}
            {submitted && <p className="alert alert-success" role="status">Your message was sent.</p>}
            <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
              <FormField error={form.formState.errors.campusId?.message} label="Campus">
                <select {...form.register("campusId")} defaultValue="">
                  <option disabled value="">Select a public campus</option>
                  {campuses.data?.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
                </select>
              </FormField>
              <FormField error={form.formState.errors.subject?.message} label="Subject">
                <input {...form.register("subject")} />
              </FormField>
              <FormField error={form.formState.errors.message?.message} label="Message">
                <textarea rows={5} {...form.register("message")} />
              </FormField>
              {form.formState.errors.root && <p className="field-error" role="alert">{form.formState.errors.root.message}</p>}
              <Button disabled={form.formState.isSubmitting || campuses.isLoading} type="submit">
                {form.formState.isSubmitting ? "Sending…" : "Send message"}
              </Button>
            </form>
          </Card>
        </div>
      </section>
    </PublicLayout>
  );
}

export function StudentLoginPage() {
  const { signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState("");
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setFormError("");
    try {
      const memberships = await signIn(email, password);
      const studentOrFaculty = memberships.find(
        (m) => m.status === "active" && (m.role === "student" || m.role === "faculty"),
      );
      if (memberships.length > 0 && !studentOrFaculty) {
        await signOut();
        setFormError(
          "This account is registered as an Administrator. Please sign in via the Administrator Login portal.",
        );
        return;
      }
      if (studentOrFaculty?.campus_id) {
        navigate(`/app/${studentOrFaculty.campus_id}/${studentOrFaculty.role}`, { replace: true });
      } else {
        navigate("/app", { replace: true });
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Sign-in failed.");
    }
  });
  return (
    <PublicLayout>
      <section className="auth-page">
        <div className="auth-intro">
          <p className="eyebrow">REVA UNIVERSITY · STUDENT PORTAL</p>
          <h1>Your campus, one step closer.</h1>
          <p>
            Sign in with your student account to save favourite places, revisit walking routes, and get campus updates.
          </p>
          <div className="admin-choice-actions">
            <Button to="/map" variant="secondary">Explore campus</Button>
            <Button to="/login/admin" variant="ghost">Switch to Admin Login</Button>
          </div>
        </div>
        <Card className="auth-card">
          <p className="eyebrow">REVA UNIVERSITY · STUDENT</p>
          <h2>Welcome back</h2>
          <p className="muted">Sign in with your student university email.</p>
          {formError && <p className="alert alert-error" role="alert">{formError}</p>}
          <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
            <FormField error={form.formState.errors.email?.message} label="Student university email">
              <input autoComplete="email" type="email" {...form.register("email")} />
            </FormField>
            <FormField error={form.formState.errors.password?.message} label="Password">
              <input autoComplete="current-password" type="password" {...form.register("password")} />
            </FormField>
            <Link className="text-link align-end" to="/forgot-password">Forgot password?</Link>
            <Button disabled={form.formState.isSubmitting} type="submit">
              {form.formState.isSubmitting ? "Signing in…" : "Sign in as Student"}
            </Button>
          </form>
          <p className="auth-bottom">
            New student? <Link to="/register/student">Create an account</Link> ·{" "}
            <Link to="/login/admin">Administrator login</Link>
          </p>
        </Card>
      </section>
    </PublicLayout>
  );
}

export function AdminLoginPage() {
  const { signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const [formError, setFormError] = useState("");
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setFormError("");
    try {
      const memberships = await signIn(email, password);
      const adminMembership = memberships.find(
        (m) => m.status === "active" && m.role === "campus_admin",
      );
      if (memberships.length > 0 && !adminMembership) {
        await signOut();
        setFormError(
          "This account does not have Administrator privileges. Please sign in via the Student Login portal.",
        );
        return;
      }
      if (adminMembership?.campus_id) {
        navigate(`/admin/${adminMembership.campus_id}`, { replace: true });
      } else {
        navigate("/app", { replace: true });
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Sign-in failed.");
    }
  });
  return (
    <PublicLayout>
      <section className="auth-page">
        <div className="auth-intro auth-intro-admin">
          <p className="eyebrow">REVA UNIVERSITY · ADMINISTRATOR PORTAL</p>
          <h1>Campus operations &amp; map control.</h1>
          <p>
            Sign in with your administrator credentials to manage buildings, map nodes, facilities, students, visitors, and campus settings.
          </p>
          <div className="admin-choice-actions">
            <Button to="/login/student" variant="secondary">Switch to Student Login</Button>
          </div>
        </div>
        <Card className="auth-card auth-card-admin">
          <p className="eyebrow">REVA UNIVERSITY · ADMINISTRATOR</p>
          <h2>Administrator sign in</h2>
          <p className="muted">Sign in with your university administrator email.</p>
          {formError && <p className="alert alert-error" role="alert">{formError}</p>}
          <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
            <FormField error={form.formState.errors.email?.message} label="Administrator email">
              <input autoComplete="email" type="email" {...form.register("email")} />
            </FormField>
            <FormField error={form.formState.errors.password?.message} label="Password">
              <input autoComplete="current-password" type="password" {...form.register("password")} />
            </FormField>
            <Link className="text-link align-end" to="/forgot-password">Forgot password?</Link>
            <Button disabled={form.formState.isSubmitting} type="submit">
              {form.formState.isSubmitting ? "Signing in…" : "Sign in as Administrator"}
            </Button>
          </form>
          <p className="auth-bottom">
            Need an administrator account? <Link to="/register/admin">Create account</Link> ·{" "}
            <Link to="/login/student">Student login</Link>
          </p>
        </Card>
      </section>
    </PublicLayout>
  );
}

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const role = searchParams.get("role");
  if (role === "admin") return <AdminLoginPage />;
  if (role === "student") return <StudentLoginPage />;
  return (
    <PublicLayout>
      <section className="role-gate-section">
        <div className="role-gate-header">
          <span className="eyebrow hero-eyebrow">REVA UNIVERSITY · SIGN IN</span>
          <h1>Choose your login portal</h1>
          <p className="muted">Select the dedicated Student or Administrator sign-in interface.</p>
        </div>
        <div className="portal-login-grid">
          <Card className="role-card">
            <span className="icon-tile"><GraduationCap size={20} /></span>
            <h2>Student Login</h2>
            <p>Access your student workspace, saved favourites, campus map, and walking directions.</p>
            <Button to="/login/student">Open Student Login</Button>
          </Card>
          <Card className="role-card">
            <span className="icon-tile"><ShieldCheck size={20} /></span>
            <h2>Administrator Login</h2>
            <p>Access campus administration for map nodes, buildings, facilities, and user management.</p>
            <Button to="/login/admin" variant="secondary">Open Administrator Login</Button>
          </Card>
        </div>
      </section>
    </PublicLayout>
  );
}

export function StudentRegisterPage() {
  return <RoleRegisterForm role="student" />;
}

export function AdminRegisterPage() {
  return <RoleRegisterForm role="admin" />;
}

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const isAdminAccount = searchParams.get("role") === "admin";
  return <RoleRegisterForm role={isAdminAccount ? "admin" : "student"} />;
}

function RoleRegisterForm({ role }: { role: "student" | "admin" }) {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const isAdminAccount = role === "admin";
  const campuses = useQuery({
    queryKey: ["public-campuses"],
    queryFn: listPublicCampuses,
    enabled: Boolean(supabase),
  });
  const form = useForm<z.infer<typeof signupSchema>>({ resolver: zodResolver(signupSchema) });
  const [message, setMessage] = useState("");
  const [errorText, setErrorText] = useState("");
  const onSubmit = form.handleSubmit(async ({ name, email, password, campusId }) => {
    setMessage("");
    setErrorText("");
    try {
      const { hasSession } = await signUp(
        email,
        password,
        name,
        isAdminAccount ? "campus_admin" : "student",
        campusId || null,
      );
      if (hasSession) {
        navigate("/app", { replace: true });
        return;
      }
      setMessage("Account created. Sign in with your email and password to open your workspace.");
      form.reset();
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Registration failed.");
    }
  });
  return (
    <PublicLayout>
      <section className="page-section narrow-section">
        <Card className="auth-card">
          <p className="eyebrow">
            {isAdminAccount ? "REVA UNIVERSITY · ADMINISTRATOR" : "REVA UNIVERSITY · STUDENT"}
          </p>
          <h1>{isAdminAccount ? "Create administrator account" : "Create student account"}</h1>
          <p className="muted">
            {isAdminAccount
              ? "Create your Reva University administrator account and start managing campus facilities right away."
              : "Create your Reva University student account and start exploring campus immediately."}
          </p>
          {message && <p className="alert alert-success" role="status">{message}</p>}
          {errorText && <p className="alert alert-error" role="alert">{errorText}</p>}
          <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
            <FormField label="Full name" error={form.formState.errors.name?.message}><input autoComplete="name" {...form.register("name")} /></FormField>
            <FormField label={isAdminAccount ? "University email" : "Email"} error={form.formState.errors.email?.message}><input autoComplete="email" type="email" {...form.register("email")} /></FormField>
            <FormField label="Password" error={form.formState.errors.password?.message}><input autoComplete="new-password" type="password" {...form.register("password")} /></FormField>
            {!!campuses.data?.length && (
              <FormField label="Campus (optional)">
                <select defaultValue="" {...form.register("campusId")}>
                  <option value="">Default campus</option>
                  {campuses.data.map((campus) => (
                    <option key={campus.id} value={campus.id}>{campus.name}</option>
                  ))}
                </select>
              </FormField>
            )}
            <Button disabled={form.formState.isSubmitting} type="submit">
              {form.formState.isSubmitting ? "Creating account…" : "Create account"}
            </Button>
          </form>
          <p className="auth-bottom">
            Already have an account?{" "}
            <Link to={isAdminAccount ? "/login/admin" : "/login/student"}>Sign in</Link>
          </p>
        </Card>
      </section>
    </PublicLayout>
  );
}

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [message, setMessage] = useState("");
  const [errorText, setErrorText] = useState("");
  const form = useForm<{ email: string }>({ resolver: zodResolver(z.object({ email: z.string().email() })) });
  const onSubmit = form.handleSubmit(async ({ email }) => {
    setMessage("");
    setErrorText("");
    try {
      await requestPasswordReset(email);
      setMessage("If the account exists, a password reset email has been sent.");
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : "Could not request a reset.");
    }
  });
  return (
    <PublicLayout>
      <section className="page-section narrow-section">
        <Card className="auth-card">
          <h1>Reset your password</h1>
          <p className="muted">Enter the email address associated with your account.</p>
          {message && <p className="alert alert-success" role="status">{message}</p>}
          {errorText && <p className="alert alert-error" role="alert">{errorText}</p>}
          <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
            <FormField label="Email" error={form.formState.errors.email?.message}><input autoComplete="email" type="email" {...form.register("email")} /></FormField>
            <Button disabled={form.formState.isSubmitting} type="submit">Send reset link</Button>
          </form>
        </Card>
      </section>
    </PublicLayout>
  );
}

export function ResetPasswordPage() {
  const [message, setMessage] = useState("");
  const [errorText, setErrorText] = useState("");
  const form = useForm<{ password: string }>({
    resolver: zodResolver(z.object({ password: z.string().min(8) })),
  });
  const onSubmit = form.handleSubmit(async ({ password }) => {
    setErrorText("");
    const { error } = await requireSupabase().auth.updateUser({ password });
    if (error) setErrorText(error.message);
    else setMessage("Password updated. You can now sign in.");
  });
  return (
    <PublicLayout>
      <section className="page-section narrow-section">
        <Card className="auth-card">
          <h1>Choose a new password</h1>
          {message && <p className="alert alert-success" role="status">{message}</p>}
          {errorText && <p className="alert alert-error" role="alert">{errorText}</p>}
          <form className="form-stack" onSubmit={(event) => void onSubmit(event)}>
            <FormField label="New password" error={form.formState.errors.password?.message}><input autoComplete="new-password" type="password" {...form.register("password")} /></FormField>
            <Button type="submit">Update password</Button>
          </form>
        </Card>
      </section>
    </PublicLayout>
  );
}

export function MapEntryPage() {
  const { data: campuses, isLoading, error } = useQuery({ queryKey: ["public-campuses"], queryFn: listPublicCampuses });
  const searchParams = new URLSearchParams(window.location.search);
  const need = searchParams.get("need")?.trim() ?? "";
  const search = searchParams.get("q")?.trim() ?? "";
  const category = searchParams.get("category")?.trim() ?? "";
  const placeParams = new URLSearchParams();
  if (need) placeParams.set("need", need);
  if (search) placeParams.set("q", search);
  if (category) placeParams.set("category", category);

  if (campuses?.length === 1) {
    const campus = campuses[0];
    const target = placeParams.size
      ? `/campus/${campus.id}/facilities?${placeParams.toString()}`
      : `/campus/${campus.id}/map`;
    return <Navigate replace to={target} />;
  }
  return (
    <PublicLayout>
      <section className="page-section">
        <PageTitle eyebrow="REVA UNIVERSITY" title="Explore campus" description={search ? `Choose a campus to search for “${search}”.` : category ? `Choose a campus to browse ${category.toLowerCase()} facilities.` : "Choose a campus to open its published map and location directory."} />
        {isLoading && <LoadingState label="Loading campuses…" />}
        {error && <ErrorState error={error} />}
        {!isLoading && !error && !campuses?.length && <EmptyState title="No public campuses yet" description="Ask a campus administrator to publish campus information." />}
        <div className="campus-grid">
          {campuses?.map((campus) => (
            <Card key={campus.id}>
              <h2>{campus.name}</h2>
              <p>{campus.description}</p>
              <Button
                to={
                  placeParams.size
                    ? `/campus/${campus.id}/facilities?${placeParams.toString()}`
                    : `/campus/${campus.id}/map`
                }
              >
                {placeParams.size ? "View place details" : "Open campus map"}
              </Button>
            </Card>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}

export function CampusLandingRedirect() {
  const { memberships, loading } = useAuth();
  if (loading) return <LoadingState label="Loading your campus access…" />;
  const membership = memberships.find((item) => item.status === "active");
  if (membership?.campus_id) return <Link to={`/app/${membership.campus_id}/student`}>Open your campus workspace</Link>;
  return <p className="form-note">No campus is assigned to this account yet. Contact your campus administrator for access.</p>;
}
