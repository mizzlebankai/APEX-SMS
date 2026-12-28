# APEX LABS School Management System

Web-first school management system for Ghanaian KG, Primary and JHS schools.

## Prerequisites

- Node.js LTS
- npm
- A modern browser
- Supabase CLI
- Docker (optional; required only for the local Supabase stack and local database tests)

## Supabase setup

To connect to a hosted Supabase project and apply migrations without Docker:

```powershell
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push --remote
```

Copy `apps\api\.env.example` to `apps\api\.env` and `apps\web\.env.example` to `apps\web\.env.local`. Set each Supabase URL and public anon key from the hosted project's API settings. These public client keys are protected by the database policies; never put a service-role key in the web app or commit local environment files.

To run the local Supabase stack and school-isolation tests (requires Docker):

```powershell
npx supabase start
npx supabase db reset
npx supabase test db
```

## Install

From the repository root:

```powershell
npm install
```

## Run locally

Start the API in one terminal:

```powershell
npm run dev:api
```

Start the web app in another terminal:

```powershell
npm run dev:web
```

The web application is served by Vite. Requests to `/api` are proxied to the local Express API on port `3001`.

## Continuous integration

GitHub Actions runs the build, lint and API tests, then starts a disposable local Supabase stack on a hosted runner and runs the database/RLS tests. It requires Docker on the CI runner, but no Docker installation or Supabase project credentials on the developer machine. CI tests do not connect to the hosted APEX SMS project.

School provisioning is restricted to platform administrators. The initial platform administrator is provisioned through a trusted Supabase administrative process; do not grant this role from the web client.

## Validate

```powershell
npm run build
npm run lint
npm run test:api
```

## Workspace

- `apps/web` - React web application
- `apps/api` - Express API
- `supabase/migrations` - PostgreSQL schema and Row Level Security policies
- `supabase/tests` - database isolation tests
- `plan.md` - product implementation plan

## Configuration

The API listens on port `3001` by default. Set `PORT` to override it. The selected identity provider is Supabase Auth; the Express API verifies access tokens before returning authenticated-user data.
