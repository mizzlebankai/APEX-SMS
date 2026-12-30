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

School member lookup and email invitations require `SUPABASE_SERVICE_ROLE_KEY` in `apps\api\.env` only. Set `SUPABASE_SITE_URL` to the web app origin and allow that URL in Supabase Auth redirect settings. The API uses the service-role key only for server-side account lookup/invitation; membership and role changes remain authorized by the caller's user token and database permissions. Never place this key in `apps\web\.env.local`, logs, or source control.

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

## Android APK

The React/Vite app is packaged for Android with Capacitor. Install Android Studio with the Android SDK and a supported JDK before building the APK. Capacitor bundles `apps/web/dist`; it does not load the app from a remote development server.

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `apps/web/.env.local`. Also set `VITE_API_URL` to the HTTPS origin that serves this app's `/api` routes (the deployed Vercel web origin when using the hosted API); the Android WebView cannot use the web-only relative `/api` fallback. The Supabase anon key is public; never include the service-role key in the app.

Build and open the native project:

```powershell
npm run android:sync
npm run android:open
```

Android Studio can build a debug APK, or use `npm run android:apk` on Windows. The APK is written to `android\app\build\outputs\apk\debug\app-debug.apk`. Password-reset and invitation links still use the web redirect flow; configure and verify Supabase redirects/deep links before relying on those flows in a mobile pilot.

The web application also includes an installable PWA manifest and service worker. Android users can install it from a compatible browser when HTTPS is used, while the Capacitor project remains available for native APK builds.

## Continuous integration

GitHub Actions runs the build, lint and API tests, then starts a disposable local Supabase stack on a hosted runner and runs the database/RLS tests. It requires Docker on the CI runner, but no Docker installation or Supabase project credentials on the developer machine. CI tests do not connect to the hosted APEX SMS project.

School provisioning is restricted to platform administrators. The initial platform administrator is provisioned through a trusted Supabase administrative process; do not grant this role from the web client.

## Pilot access

Schools use the same deployed web URL or the shared Electron desktop installer. Access is determined by the user's email account, active `school_members` record, and assigned role.

A platform administrator creates the school and chooses the initial school administrator. Existing accounts are added directly after email confirmation; new accounts receive an invitation and set a password through the application. Administrators can invite or suspend school users in **School setup > People and roles**.

See `PRODUCTION_DEPLOYMENT.md` and `PILOT_ONBOARDING.md` for launch procedures.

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
