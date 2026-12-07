# Campus Facility Finder

A responsive React + TypeScript campus discovery application backed by Supabase. It includes public campus discovery, student/faculty workspaces, campus administration, map and route tooling, feedback, favourites, QR links, and basic reporting.

## Status

The application foundation and core screens are implemented. The Supabase project is not configured in this workspace; migrations, RLS, authenticated flows, storage uploads, and production deployment have not yet been verified. See the roadmap and testing strategy before treating the app as production-ready.

The 78-frame source audit remains in [`FIGMA_DESIGN_AUDIT.md`](./FIGMA_DESIGN_AUDIT.md) and has not been changed.

## Quick start

```sh
npm install
cp .env.example .env
# Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
npm run dev
```

Use only a Supabase publishable/anon key in the browser. Never expose a service-role key through a `VITE_*` variable. See [`docs/SETUP.md`](./docs/SETUP.md) for database setup and validation commands.

## Commands

```sh
npm run typecheck
npm run lint
npm test -- --run
npm run build
npm run preview
```

## Documentation

- [Project requirements](./docs/PROJECT_REQUIREMENTS.md)
- [System architecture](./docs/SYSTEM_ARCHITECTURE.md)
- [Database design and RLS](./docs/DATABASE_DESIGN.md)
- [Design system](./docs/DESIGN_SYSTEM.md)
- [Routing and Figma frame mapping](./docs/ROUTING_PLAN.md)
- [Development roadmap](./docs/DEVELOPMENT_ROADMAP.md)
- [Testing strategy](./docs/TESTING_STRATEGY.md)
- [Security notes](./docs/SECURITY.md)
- [Local setup](./docs/SETUP.md)
- [Deployment checklist](./docs/DEPLOYMENT.md)
