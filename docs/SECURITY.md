# Security Notes

## Required controls

- Keep the Supabase service-role key exclusively in a trusted server/Edge Function environment. Never add it to `VITE_*`, frontend code, screenshots, docs, or source control.
- The anon/publishable key is intended for browser use, but it does not grant authorization; RLS must be enabled and tested on every exposed table.
- Route guards are a UX measure. Use database RLS and storage policies for all authorization decisions.
- Keep all campus-owned rows tenant-scoped and preserve the composite tenant foreign keys.
- Keep map images in the private `campus-maps` bucket and issue short-lived signed URLs after RLS-authorized lookup.
- Validate user input at both application and database layers; do not concatenate untrusted input into raw SQL.
- Keep feedback and favourites owner-scoped; avoid logging access tokens, signed URLs, or user message contents.

## Role boundaries

- Public/anonymous: published public campus data, active QR records for public targets, and limited public contact/feedback insertion.
- Student/faculty: own profile, own favourites, own feedback, and public campus content accessible to their membership.
- Campus administrator: CRUD within assigned campus; cannot create campuses or change institution-level data unless explicitly assigned an institution-wide membership.
- Institution-wide administrator: `campus_admin` membership with `campus_id IS NULL`.
- Platform Super Administrator: not implemented; no frame or role was present in the audit.

## Known gaps before production

- No invitation/Edge Function exists. The admin UI currently works with an existing user ID; do not add privileged Auth user creation in the browser.
- SQL migrations and RLS policies have not been applied to a database or tested with multiple tenants.
- Review rate limiting, CAPTCHA/abuse controls for public feedback, Auth email verification, password policy, and account recovery redirects in the chosen Supabase project.
- Verify row policies after any new table, RPC, storage object path, or admin action is added.
- The provided `.env.example` contains placeholders only. Store actual project values in a local ignored `.env` or approved deployment secret store.
