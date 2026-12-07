# Development Roadmap

Tasks are intentionally small and ordered by actual prerequisites. “Done” means implemented in this repository; it does not mean Supabase deployment or end-to-end verification is complete.

| ID | Module | Task / dependencies | Files affected | Acceptance criteria | Testing |
|---|---|---|---|---|---|
| CFF-01 | Foundation | Vite/React/TypeScript setup. No dependencies. **Done** | `package.json`, `vite.config.ts`, `src/main.tsx` | Dev/build/typecheck scripts work | Build and typecheck |
| CFF-02 | Design system | Translate verified landing styles/assets. Depends on CFF-01. **Partial** | `src/styles.css`, `src/assets/figma/`, public layout/pages | Local Inter and exact landing artwork render responsively; other paired screens still need visual comparison | Desktop/mobile browser review |
| CFF-03 | Auth | Session, sign-in/up/out, reset, profile bootstrap. Depends on CFF-01 and DB migrations. **Partial** | `src/auth/AuthProvider.tsx`, `src/pages/PublicPages.tsx`, migration 001 | Auth routes surface errors and restore sessions; profile exists after signup | Supabase Auth integration tests |
| CFF-04 | Membership onboarding | Securely invite/assign existing users. Depends on CFF-03 and an approved server-side invitation design. **Pending** | New Supabase Edge Function or trusted admin workflow, admin users page, docs | An authorized admin can invite by email without exposing service-role credentials; user receives correct tenant role | Cross-tenant/RLS tests |
| CFF-05 | Public discovery | Campus chooser, landing search/category handoff, visitor search/details. Depends on CFF-02 and CFF-03. **Partial** | `PublicPages.tsx`, `CampusPages.tsx`, `services/campus.ts`, `App.tsx` | Query/category survive campus selection; only public records show | Component tests and visitor E2E |
| CFF-06 | Student/faculty workspace | Dashboards, search, details, directions, favourites, feedback, profile. Depends on CFF-03/CFF-05. **Partial** | `App.tsx`, `CampusPages.tsx`, `WorkspaceLayout.tsx` | Role-specific routes remain in the workspace; faculty links do not fall into student/public routes | Authenticated E2E for each role |
| CFF-07 | Maps/navigation | Outdoor/floor map upload, publishing, markers, graph nodes/edges. Depends on CFF-01 and migrations. **Partial** | `AdminPages.tsx`, `MapCanvas.tsx`, `services/campus.ts`, migrations 001–003 | Map publish is atomic; image is private; editor can position markers/nodes and add accessible edges | Supabase storage/RLS tests; map-editor E2E |
| CFF-08 | Location CRUD | Buildings/floors/rooms/facilities with tenant integrity. Depends on schema and CFF-04. **Partial** | `AdminPages.tsx`, `database.ts`, migration 001 | Required parents are selected; CRUD is restricted to campus-admin membership | RLS and CRUD integration tests |
| CFF-09 | Feedback/QR/reporting | Review feedback, generate QR codes, summarize live counts. Depends on CFF-03/CFF-08. **Partial** | `AdminPages.tsx`, `CampusPages.tsx`, migration 001/002 | QR resolves only an active public target; feedback status is admin-only; report labels reflect bounded live data | RLS tests and UI tests |
| CFF-10 | Announcements | Admin create/edit/publish/expire notices. Depends on CFF-08. **Pending** | New admin page, `WorkspaceLayout.tsx`, `App.tsx`, announcement policies | Admin can schedule/publish/unpublish; public/member policies respect time bounds | RLS and date-boundary tests |
| CFF-11 | Security validation | Apply migrations and prove tenant isolation. Depends on CFF-04–CFF-10 and a disposable Supabase project. **Blocked by environment** | SQL migrations, Supabase test setup, security tests | Anonymous/member/campus-admin users cannot cross tenants or access unpublished records | Supabase integration suite |
| CFF-12 | Responsive and accessibility | Compare all 37 pairs and mobile-only menus to Figma. Depends on CFF-02–CFF-10. **Pending** | Page/layout CSS, tests | Keyboard, screen-reader states, focus, reduced motion, and 390 px layouts verified | Playwright visual/accessibility checks |
| CFF-13 | Production readiness | Configure authorized project and hosting. Depends on CFF-11/CFF-12. **Not started** | Hosting config, environment setup, operations docs | Migrations, redirects, SPA fallback, secrets, monitoring, and rollback verified | Staging smoke test |

## Current blockers

- Supabase credentials are not configured in this workspace.
- Migrations have not been applied or tested against PostgreSQL.
- User invitation/member provisioning needs a server-side design; never solve it by shipping a service-role key.
- No Platform Super Administrator flow is represented in the audited designs.
