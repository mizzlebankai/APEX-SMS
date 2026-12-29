# M11 Pilot Release Checklist

## Database

- [ ] Hosted migrations are applied and appear in remote migration history.
- [ ] `npx supabase db lint --linked` has no new M11 warning or error.
- [ ] M5-M11 pgTAP suites pass in local Supabase/CI or against an isolated test database.
- [ ] A backup restoration has been completed in an isolated project.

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
