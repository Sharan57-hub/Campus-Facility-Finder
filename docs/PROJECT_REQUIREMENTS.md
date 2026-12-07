# Project Requirements

## Scope and evidence

This document combines the Campus Facility Finder Figma audit with the implementation in this repository. The audit lists all 78 Figma frames and remains the source of truth for screen names and desktop/mobile pairs. A visible control does not prove that its prototype transition or backend behavior was specified; items marked **verify** require product or prototype confirmation.

## Functional requirements

### Public website

- Provide a responsive landing page with campus discovery, search entry, category shortcuts, wayfinding steps, and links to About, Contact, map, and login.
- Provide About and Contact pages. Contact messages are associated with a public campus and stored as private feedback.
- Allow visitors to choose a public campus and view only published public campus data.

### Authentication and account access

- Support email/password sign-in, registration, password-reset request, password update, and sign-out.
- Create a profile for a new Auth user.
- Load active institution memberships and guard student, faculty, and campus-administrator routes by role and campus.
- Do not allow client-side role state to replace database authorization.
- **Unresolved:** membership invitation, verification, role selection, and self-service enrollment flows are not specified by a Figma frame.

### Student and faculty

- Provide separate student and faculty dashboard entry points with shared campus discovery.
- Search public facilities by text and category, paginate results, and show empty/error states.
- View building summaries and floor directories.
- Plan shortest walking routes from manually selected nodes and optionally exclude inaccessible edges.
- View and remove saved places.
- Submit feedback, view personal feedback history, and update profile/accessibility preferences.
- Show published campus announcements.
- **Verify:** actual recent-history persistence is not designed or implemented; live location tracking is not enabled.

### Visitor

- Provide unauthenticated search, building details, and directions for public/published campus records.
- Keep visitor access read-only except for the public contact/feedback form.
- Do not expose private campus maps, unpublished locations, or private announcements.

### Campus administrator

- View campus-level counts and recent feedback.
- Create, edit, and remove building, floor, room, facility, and membership records.
- Upload outdoor or indoor map images, publish one active map per campus/floor, and position building markers.
- Create and move route nodes, connect nodes with distance/accessibility/direction attributes, and remove route edges.
- Review/update feedback, generate QR links for campus locations, view basic category/feedback charts, and edit campus settings.
- **Not yet complete:** admin announcement CRUD, member invitation by email, room/facility markers, route-node deletion, and richer analytics.

### Campus map and navigation

- Render published map images as interactive image overlays with normalized coordinates.
- Display location markers and calculated routes on the relevant map.
- Preserve map-to-campus and map-to-floor associations.
- Present loading, missing-map, empty-results, and route-failure states.
- **Verify:** cross-floor routing display and live prototype zoom/selection behavior.

## Non-functional requirements

- **Responsive:** support the audited 1440 px desktop and 390 px mobile layouts; avoid horizontal overflow and keep workspace navigation usable on mobile.
- **Accessible:** semantic headings/forms, explicit labels, keyboard focus visibility, error/status announcements, reduced-motion support, and accessible route filtering.
- **Security:** tenant-scoped relational constraints, PostgreSQL Row Level Security (RLS), least-privilege storage policies, no service-role key in the browser, and no trust in UI-only authorization.
- **Reliability:** expose backend failures, validate inputs both in the browser and database, and avoid success-shaped fallbacks.
- **Maintainability:** keep UI, data services, auth, navigation logic, and SQL migrations separated; use typed APIs and focused tests.
- **Privacy:** collect only account/profile, campus feedback, and saved places required by the product; do not track visitor location.
- **Deployability:** configuration through environment variables; production setup requires an authorized Supabase project and hosting configuration.

## Exclusions and assumptions

- The audited file contains no Platform Super Administrator screen or role. No platform-level super-admin behavior is inferred.
- Figma variable extraction did not provide a complete token library; observed visual values are documented as provisional.
- The Figma audit records screens and visible controls, not verified prototype interactions.
- No production Supabase project has been configured, no migrations have been applied, and no deployment has been performed.
