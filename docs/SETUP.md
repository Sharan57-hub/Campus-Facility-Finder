# Local Setup

## Requirements

- Node.js 22.x (Vite 7 requires a current supported Node release).
- npm.
- A Supabase project for authenticated/data-backed flows.

## Install

```sh
npm install
cp .env.example .env
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` to the approved project's URL and publishable/anon key. Do not use a service-role key in this frontend environment.

To allow newly created Student and Administrator accounts to sign in and use the app immediately without email verification, disable **Confirm email** under **Authentication → Providers → Email** in your Supabase project dashboard.

## Database

Apply migrations in `supabase/migrations/` to a disposable development project before testing database-backed flows. The repository does not include credentials and migrations have not been applied from this workspace.

If using the Supabase CLI:

```sh
supabase login
supabase link --project-ref <approved-project-ref>
supabase db push
```

Review the migration plan and target project before `db push`; never link or apply to a production project without explicit authorization.

## Run and validate

```sh
npm run dev
npm run typecheck
npm run lint
npm test -- --run
npm run build
npm run preview
```

Without Supabase environment variables, public layout routes render but data-backed pages show a clear configuration error. Authenticated flows require a provisioned test user and active institution membership.
