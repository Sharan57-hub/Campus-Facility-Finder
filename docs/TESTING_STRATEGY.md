# Testing Strategy

## Available checks

```sh
npm run typecheck
npm run lint
npm test -- --run
npm run build
```

`npm run test:e2e` is configured, but this repository does not yet include a complete Playwright end-to-end suite. The current unit suite covers shortest-path selection, accessibility filtering, invalid endpoints, and coordinate normalization.

## Test layers

### Unit

- `findShortestRoute`: shortest path, one-way edges, inaccessible-edge exclusion, invalid endpoints, no path, and degenerate start/destination.
- `normalizedMapPoint`: finite inputs and clamping to 0–1.
- Form schemas: valid values, boundaries, and invalid input.

### Component/integration

- Public campus chooser: loading, errors, empty state, query/category preservation.
- Search: text/category changes, pagination, empty state, visitor/public visibility.
- Admin forms: create/edit validation, success/error display, pending controls.
- Map editor: file size/type validation, upload cleanup, marker/node placement, movement, and route-edge creation.
- Auth: session restore, sign-in failure, missing membership, role/campus guard.

### Supabase integration and RLS

Use an isolated local/disposable Supabase project with two institutions and at least two campuses per institution. Exercise requests as:

1. Anonymous visitor.
2. Student/faculty member of campus A.
3. Campus-scoped administrator of campus A.
4. Institution-wide administrator with null `campus_id`.
5. User from institution B.

Verify that visitors see only public published records; users cannot read or mutate private records from an unassigned campus; campus admins cannot manage another campus or institution-level settings; institution-wide admins can administer their institution; memberships, favourites, feedback, QR rows, route graph, and storage objects obey owner/tenant policies.

### Browser/end-to-end

- Test desktop (1440 px) and mobile (390 px) navigation and no horizontal overflow.
- Complete login/reset, student search → directions → favourite, visitor search → QR target, and admin CRUD/map publish flows.
- Verify direct navigation to protected routes, unknown routes, and back/forward history.
- Add screenshot comparison only after data fixtures and stable fonts/assets are available.

## Current verification boundary

TypeScript, ESLint, unit tests, production build, and the landing page at desktop/mobile viewport sizes have been exercised locally. The landing browser check showed the explicit Supabase-not-configured state. No authenticated flow, SQL migration, RLS policy, storage upload, or production deployment has been verified.
