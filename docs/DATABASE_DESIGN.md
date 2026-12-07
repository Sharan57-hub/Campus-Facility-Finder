# Database Design

## Tenant model

Every campus-owned record carries `institution_id` and `campus_id`. Composite foreign keys ensure that referenced buildings, floors, rooms, maps, markers, and graph nodes belong to the same tenant. The browser never supplies a service-role credential.

```text
institutions 1 ── * campuses 1 ── * buildings 1 ── * floors 1 ── * rooms
                              ├── * facilities
                              ├── * campus_maps ── * map_markers
                              │                    └── * route_nodes ── * route_edges
                              ├── * institution_members ── profiles/auth.users
                              ├── * favourites
                              ├── * feedback
                              ├── * announcements
                              └── * qr_codes
```

## Tables and purpose

| Table | Purpose and important relations |
|---|---|
| `institutions` | Tenant root, public/active flags, unique slug. |
| `campuses` | Institution-owned campus directory; public/active flags. |
| `profiles` | One-to-one with `auth.users`; display name and accessible-route preference. |
| `institution_members` | User role/status and optional campus scope. A null `campus_id` is an institution-wide campus-admin membership. |
| `buildings` | Campus-owned building identity and visibility. |
| `floors` | Building level/name; optional map reference. |
| `rooms` | Campus/building/floor-scoped room with code and visibility. |
| `facilities` | Campus service/location with optional building, floor, and room references, category, hours, availability, and visibility. |
| `campus_maps` | Outdoor map or one floor plan, image object path/dimensions, visibility, publication state. |
| `map_markers` | Normalized x/y point associated with exactly one building, floor, room, or facility. |
| `route_nodes` | Normalized map point and route-node type; optionally associated with building/floor/marker. |
| `route_edges` | Positive distance, directionality, accessibility, and connection type between campus route nodes. |
| `favourites` | User-owned reference to exactly one building, room, or facility in a campus. |
| `feedback` | Campus feedback with optional authenticated author and moderation status. |
| `announcements` | Campus notices with publication and expiry timestamps. |
| `qr_codes` | Unique token linked to exactly one building, room, or facility. |

## Integrity and indexes

- Tenant columns are required on campus-owned rows and are coupled by composite foreign keys.
- Buildings/floors/rooms/facilities and map/marker/route references use restrictive deletes where silent cascading could erase dependent campus data.
- Map markers, favourites, and QR codes enforce exactly one target reference with `num_nonnulls(...) = 1`.
- Coordinates are constrained to 0–1; route distance must be positive; map dimensions must be positive and paired.
- Membership uniqueness is scoped to institution-wide or campus-specific assignments.
- Indexes support campus/name, campus/role, map markers, route adjacency, feedback queues, and location search.

## Authorization boundaries

- `can_access_campus` permits active members or public access when both campus and institution are active/public.
- `can_manage_campus` permits active campus administrators for that campus or institution-wide administrators.
- `can_manage_institution` requires a campus-admin membership with `campus_id IS NULL`; a campus-scoped administrator cannot create other campuses or modify institution-wide records.
- Public location reads require the campus to be accessible and the record to be public. Unpublished maps/markers/route data are hidden from non-admins.
- Favourites are owner-only. Feedback is owner/admin readable, public inserts are limited to an accessible campus, and only campus admins can update status.
- Membership rows are self/admin readable; campus admins can view memberships for campuses they administer.
- `publish_campus_map` verifies campus-admin access and an image path, then publishes one map per campus/floor in a single transaction.

## Map storage

- Bucket: `campus-maps`, private, 10 MiB maximum, PNG/JPEG/WebP only.
- Object paths are `{institution_id}/{campus_id}/{randomized-filename}`.
- Storage policies validate campus access for reads and campus-admin access for writes/deletes.
- The app requests signed URLs for 15 minutes; the URL itself is not a public asset.

## Migrations and operational status

Migrations are in `supabase/migrations/` in order: core schema, access policies, storage policies. They have **not** been applied or validated against a live/local Supabase database in this workspace. Before deployment, run them against a disposable Supabase project, verify RLS as anonymous/member/admin users, and capture the generated database types from the applied schema.

## Deliberate omissions

- No platform-super-admin table/role is present.
- No event/search-history table exists; recent-viewed persistence and historical analytics are not implemented.
- No invitation/edge-function schema exists; do not put a Supabase service-role key in the client.
