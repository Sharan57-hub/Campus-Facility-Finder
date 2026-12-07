# System Architecture

## Overview

Campus Facility Finder is a single-page React application backed by Supabase. The browser uses the Supabase publishable/anon key only; authenticated requests carry the user's session and are constrained by PostgreSQL RLS.

```text
Browser
  React + TypeScript + Vite
  React Router ─ role/campus route guards
  TanStack Query ─ remote data and cache invalidation
  Supabase JS ─ Auth, Postgres/PostgREST, Storage
  React Leaflet ─ normalized campus/floor image overlay
  findShortestRoute ─ client-side graph search
        │
        ├── Supabase Auth ─ email/password session
        ├── Postgres ─ tenant data, constraints, RLS
        └── Private Storage ─ map images and signed URLs
```

## Repository structure

```text
src/
  auth/                 Auth session and active memberships
  components/           Shared UI and Leaflet map canvas
  features/navigation/  Pure route-finding algorithm and tests
  layouts/              Public and role-based workspace shells
  lib/                  Environment, Supabase client, errors, query client
  pages/                Public, campus, visitor, and administrator screens
  services/             Typed Supabase queries and storage access
  types/                Database/API types
  assets/figma/         Local Figma SVGs used by the landing page
supabase/migrations/    PostgreSQL schema, RLS, and storage policies
docs/                   Requirements, architecture, design, testing, and ops
```

## Frontend responsibilities

- `App.tsx` declares public routes, workspace routes, and `ProtectedWorkspace` checks. These checks are a UX layer; RLS is the security boundary.
- `AuthProvider` restores the Supabase session, reads active institution memberships, and exposes sign-in, sign-up, sign-out, and password reset.
- TanStack Query owns server state and invalidation after mutations. Local component state owns transient filters, forms, and dialogs.
- `services/campus.ts` centralizes public campus, facility search, building, map, marker, and signed-image queries.
- `MapCanvas` displays an uploaded map image using Leaflet's simple CRS and normalized 0–1 coordinates.
- `findShortestRoute` performs shortest-path search over route nodes/edges; accessible-only routes exclude inaccessible edges.
- Shared UI primitives are in `components/ui.tsx`; the Figma-specific landing artwork is composed from checked-in SVG files rather than temporary Figma URLs.

## Backend responsibilities

- Supabase Auth owns credentials and sessions; application profile rows are created by a database trigger.
- Postgres owns institutions, campuses, memberships, locations, maps, graph data, favourites, feedback, announcements, and QR targets.
- RLS scopes reads/writes by public visibility, active membership, and campus-admin role.
- Composite foreign keys enforce that related records belong to the same campus and institution.
- Storage keeps campus maps private. The application creates short-lived signed URLs after database authorization.
- `publish_campus_map(target_map_id)` changes the published map atomically for one campus/floor.

## Error handling and validation

- Data-service functions throw Supabase errors; pages render loading, error, and empty states.
- Forms use React Hook Form and Zod where applicable. Database constraints and RLS remain mandatory.
- Mutation errors are surfaced to the user; no browser service-role key is used.
- Map uploads validate MIME type and size, inspect image dimensions before upload, and clean up an uploaded object if row creation fails.

## Known architectural boundaries

- There is no server-side API layer or Supabase Edge Function in this repository.
- Account creation does not automatically grant campus membership. An administrator must assign an existing Auth user; secure email invitations are a follow-up.
- Faculty routes reuse student discovery features but keep a faculty route namespace.
- Analytics currently aggregate bounded live facility/feedback data; this is not an event pipeline or historical analytics system.
- Multi-floor route graph edges can be represented in the database, but the current map view renders a route on one selected map. Cross-floor transition presentation needs a defined UX.
- No Platform Super Administrator role is implemented because the audit contains no such screen or requirement.
