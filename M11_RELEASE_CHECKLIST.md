# M11 Pilot Release Checklist

## Database

- [x] Hosted migrations through M12 are applied and appear in remote migration history.
- [ ] `npx supabase db lint --linked` has no new M11 warning or error.
- [ ] M5-M11 pgTAP suites pass in local Supabase/CI or against an isolated test database.
- [ ] A backup restoration has been completed in an isolated project.

Current database verification: the linked APEX SMS production migration history matches all local migrations. Schema lint reports an error in `extensions.apply_pg_net_grants` and a warning in `public.post_fee_adjustment`. The latest observed GitHub Actions database run failed across identity/RLS, attendance, finance, communication and reports tests; local corrections are pending a CI rerun. Local database tests and restore have not been run in this environment because Docker is unavailable. Do not run fixture tests against production.

Pilot coordinator identified; role-specific test accounts, monitoring provider/owner, restore drill and school sign-off remain open.

## Application checks

- [x] `npm run build` succeeds.
- [x] `npm run test:api` passes (5 tests).
- [x] `npm run lint` exits successfully; 6 existing warnings remain in Reports, Attendance and PortalsCommunication.

## Workflows

- [ ] Student, attendance, fee, academic and audit reports load for an authorized school administrator.
- [ ] CSV export includes only the active report rows.
- [ ] Print view hides navigation and controls.
- [ ] Pagination stops at the final result page.
- [ ] Unassigned users cannot open reports or audit data.
- [ ] A user from one school cannot see report data from another school.

## Browser and operations

- [ ] Critical workflows pass at mobile and desktop widths.
- [ ] Browser error monitoring is configured or an operational alert owner is assigned.
- [ ] Supabase service health and API availability are monitored.
- [ ] Password recovery, sign-in and sign-out are rechecked.
- [ ] Pilot acceptance users are named and have school-specific test accounts.
- [ ] Pilot administrator, teacher, bursar, guardian and learner acceptance scenarios are signed off.
- [ ] Web and desktop are verified against the same production account and services.
- [ ] Support owner, escalation route and feedback review cadence are recorded.
