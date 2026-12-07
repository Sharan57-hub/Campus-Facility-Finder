# Deployment Checklist

No Supabase project has been provisioned and no application deployment has been performed.

## Before deploying

1. Choose and authorize the Supabase project and static host.
2. Review and apply migrations to a staging project first.
3. Test RLS and Storage policies with anonymous, student/faculty, campus-admin, institution-admin, and cross-tenant test accounts.
4. Configure Auth site URL, allowed redirect URLs for `/reset-password`, email delivery, and verification requirements.
5. Configure hosting secrets for `VITE_SUPABASE_URL` and the publishable/anon key. Do not configure a service-role key as a frontend variable.
6. Configure SPA history fallback to `index.html` for React Router routes.
7. Build with `npm ci && npm run typecheck && npm run lint && npm test -- --run && npm run build`.
8. Smoke-test public campus access, authentication, workspace authorization, map image signed URLs, uploads, QR destinations, and error states.
9. Define backups, monitoring, dependency update cadence, incident contacts, and rollback procedure.

## Release controls

- Deploy a reviewed build artifact only.
- Keep staging and production credentials separate.
- Do not expose private map object paths or user feedback in public logs.
- Use a migration backup/rollback plan; avoid destructive schema changes without a reviewed migration.
- Re-test tenant isolation after every RLS, schema, membership, or Storage policy change.
