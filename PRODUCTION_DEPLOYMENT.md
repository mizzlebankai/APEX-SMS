# Production Deployment

## Shared web and desktop services

Deploy one web application and one API against the same hosted Supabase project.

Set `apps/web/.env.local` before building:

```text
VITE_SUPABASE_URL=<hosted Supabase URL>
VITE_SUPABASE_ANON_KEY=<public anon key>
VITE_API_URL=
```

Leave `VITE_API_URL` empty when the web host proxies `/api` to the API. Set it to the public API origin only for a separately hosted API.

Set `apps/api/.env`:

```text
PORT=3001
SUPABASE_URL=<hosted Supabase URL>
SUPABASE_ANON_KEY=<public anon key>
SUPABASE_SERVICE_ROLE_KEY=<service-role key>
SUPABASE_SITE_URL=<public web origin>
CORS_ALLOWED_ORIGINS=<public web origin>
```

The service-role key belongs only on the API server. Never place it in Vite environment variables or Electron source.

Add the public web origin to Supabase Auth redirect URLs. When a school administrator sends an invitation, the redirect must return to `SUPABASE_SITE_URL/?auth=invite`.

## Docker deployment

Create `apps/api/.env` and export the public web build values, then run:

```powershell
$env:VITE_SUPABASE_URL="<hosted Supabase URL>"
$env:VITE_SUPABASE_ANON_KEY="<public anon key>"
$env:VITE_API_URL=""
docker compose -f docker-compose.production.yml up -d --build
```

The web container serves port 80 and proxies `/api` to the API container.

## Electron

Development:

```powershell
npm run dev:web
npm run dev:api
npm run dev --workspace @apex-labs/sms-desktop
```

Production build:

```powershell
npm run build:desktop
```

The packaged app defaults to `https://apex-sms-ten.vercel.app`. To target a
different host, update `DEFAULT_PACKAGED_WEB_URL` in
`apps/desktop/src/main.js` and rebuild. `APEX_SMS_WEB_URL` can override the URL
at runtime; setting it only while building does not embed it in the installer.
The installer requires an internet connection to reach the hosted application.
Packaged desktop apps check the deployed page's JavaScript and stylesheet bundle
every minute. When a changed bundle is published, the app offers to reload
without interrupting unsaved work; choosing “Later” keeps the current session
open. Reloading fetches the latest page without using the local cache.
The NSIS installer registers an entry in Windows Installed Apps and adds an
Uninstall APEX LABS SMS shortcut to the Start Menu.

## Vercel

Import the repository root as a Vercel project. `vercel.json` defines two
services: Express from `apps/api` and Vite from `apps/web`. It routes `/api/*`
to the API and all other paths to the web app on the same deployment URL.

Set these environment variables in the Vercel project before deploying:

| Variable | Scope | Value |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Production, Preview, Development | Hosted Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Production, Preview, Development | Hosted Supabase anon key |
| `SUPABASE_URL` | Production, Preview, Development | Hosted Supabase project URL |
| `SUPABASE_ANON_KEY` | Production, Preview, Development | Hosted Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Production, Preview, Development | Hosted Supabase service-role key |
| `SUPABASE_SITE_URL` | Production | Vercel production URL |
| `CORS_ALLOWED_ORIGINS` | Production | Vercel production URL |

Keep the service-role key server-side; never configure it as a `VITE_` variable.
Leave `VITE_API_URL` unset so the web app calls the same-origin `/api` function.
After the first deployment assigns a production URL, set that URL in
`SUPABASE_SITE_URL`, add it to Supabase Auth redirect URLs, then redeploy.
