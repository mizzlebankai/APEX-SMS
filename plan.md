# APEX LABS School Management System Implementation Plan

## 1. Objective

Build the APEX LABS School Management System (SMS) as a web-first, responsive, multi-school SaaS product for Ghanaian KG, Primary and JHS schools, with a shared application later packaged through Electron for desktop use.

The initial release must deliver reliable:

- School setup and role-based access
- Admissions and student records
- Staff, classes, subjects and teacher assignments
- Daily attendance
- Fee structures, invoices, payments and receipts
- Assessment, grading and report cards
- Timetables and communication
- Parent and learner portals
- Operational reports and audit trails

## 2. Source Documents

- [APEX LABS School Management System Project Plan](./APEX_LABS_School_Management_System_Project_Plan.pdf)
- [APEX LABS SMS UI Design Guide](./APEX_LABS_SMS_UI_Design_Guide.pdf)

## 3. Product Constraints and Target Decisions

### Confirmed

- Initial school model: Ghanaian KG, Primary and JHS
- Primary platform: responsive React web application
- Backend: Node.js with Express
- Database: Supabase/PostgreSQL with Row Level Security
- Authentication: Supabase Auth; Express verifies access tokens and RLS policies use the authenticated identity
- Pilot sections: KG, Primary and JHS
- Pilot class convention: KG 1-2, Primary 1-6 and JHS 1-3
- Pilot academic calendar: three terms; dates are pending
- Desktop: Electron package of the shared application after core workflows stabilize
- Initial release is not an offline-first product
- The product will support multiple schools with strong school-level isolation
- Ghana cedi (GHS) is the initial display currency
- Mobile Money, cash, bank transfer and cheque are initial payment methods

### Recommended Starting Defaults

These choices are implementation defaults and require stakeholder confirmation before visual build approval:

- Modern SaaS visual style
- Collapsible desktop sidebar and drawer navigation on narrow screens
- Light theme by default, with dark theme support
- Balanced dashboard density
- Inter or a system sans-serif font fallback
- Deep navy `#142F50`, primary blue `#2563A6`, teal `#14A38B`
- Bootstrap/CSS for the initial implementation

### Decisions Requiring Pilot Confirmation

- Academic year dates and term dates
- Initial grading and report-card format
- Exact admission, fee, assessment and reporting rules

## 4. Delivery Principles

1. Use explicit milestones and do not begin later modules until their prerequisites are stable.
2. Build reusable UI and data patterns before module-specific screen variants.
3. Implement permissions in both the interface and backend/database.
4. Keep financial and academic calculations deterministic and testable.
5. Prefer archive/restore workflows over permanent deletion.
6. Use migrations and seed data for every database change.
7. Add loading, empty, success, validation, permission-denied and network-failure states to every workflow.
8. Validate the workflow end-to-end rather than treating a screen or API endpoint as complete in isolation.

## 5. Architecture Plan

### Frontend

- React single-page application
- Bootstrap/CSS with project-specific design tokens
- Reusable role-aware application shell
- Shared form, table, badge, dialog, notification and feedback components
- React route/page modules aligned to business domains
- Responsive behavior for desktop, laptop, tablet and mobile
- Theme preference saved after authentication

### Backend

- Node.js and Express REST API
- Server-side validation and authorization
- Modular controllers/services for authentication, setup, people, academics, attendance, finance, results and reporting
- Controlled transactions for payments, reversals and multi-record operations
- Structured audit events for sensitive changes
- API documentation and error conventions

### Data

- PostgreSQL through Supabase
- Explicit `school_id` tenancy on school-owned records
- PostgreSQL RLS policies based on authenticated membership and role
- Separate privileged platform-administration access
- Indexed and paginated queries for large record sets
- Migration-based schema evolution

### Desktop

- Electron packaging is deferred until the web application and core workflows are accepted
- Electron should load the shared web application or shared build artifacts
- Desktop authentication and deployment must use the same online services
- Full offline data capture and synchronization require separate design and scope

## 6. Initial Data Model

Model and validate the following entity groups before migration implementation:

### Tenant and identity

- schools
- profiles
- school_members
- roles
- permissions
- user_role_assignments
- subscriptions

### Admissions and learners

- applicants
- students
- guardians
- student_guardians
- enrollments
- student_documents

### People

- staff
- staff_assignments

### Academic setup

- academic_years
- terms
- classes
- streams
- subjects
- class_subjects
- teacher_assignments

### Teaching and attendance

- attendance_sessions
- attendance_records
- assessments
- examinations
- marks
- grading_scales
- report_cards

### Finance

- fee_items
- fee_structures
- invoices
- invoice_items
- payments
- payment_allocations
- receipts
- adjustments

### Operations

- timetables
- announcements
- notifications
- audit_logs
- files

## 7. Role and Permission Plan

Implement and test these access profiles:

| Role | Initial access |
|---|---|
| APEX LABS super administrator | Onboard schools, oversee subscriptions and platform settings through separately controlled privileged access |
| School administrator/headteacher | School setup, admissions, students, staff, academics, reports and user access |
| Teacher | Assigned classes and subjects, attendance and permitted assessment marks |
| Bursar/accountant | Fee setup, invoices, payments, receipts and financial reports |
| Parent/guardian | Linked learner records, attendance, results, announcements and permitted balances |
| Learner/student | Permitted timetable, attendance, announcements and published results |

Permissions must be denied by default and enforced by server-side authorization and RLS, not by UI visibility alone.

## 8. Milestone Plan

### M1 - Requirements and workspace setup

Status: In progress; the local project and CI workflow have been pushed to the hosted GitHub repository. Grading/report format confirmation remains pending.

Completed: local npm workspace, React/Vite web app, Express API with a health endpoint, development proxy, root Git repository and setup instructions.

Confirmed pilot settings: KG, Primary and JHS; KG 1-2, Primary 1-6 and JHS 1-3; three terms, with term dates and grading/report format still to be confirmed.

Pending: verify CI and confirm the school's grading/report format.

Deliverables:

- Confirm pilot school scope and operating rules
- Confirm class naming, academic calendar and initial report format
- Create the GitHub repository
- Set up Node.js, React, Express, PostgreSQL/Supabase and test tooling
- Document environment setup and local secrets handling
- Create the application skeleton

Exit checks:

- Approved requirements and setup decisions
- Reproducible local project startup
- Source and environment setup instructions are documented

### M2 - Database and identity

Status: Complete. Hosted Supabase is linked, both identity migrations are applied, the first platform administrator is provisioned, and database/RLS and app checks pass in GitHub Actions. Password recovery and password change now work.

Validation completed:

- Supabase CLI authenticated and linked to the hosted `APEX SMS` project.
- `npx supabase db push --remote --yes` applied both `20261227000000_initial_identity.sql` and `20261228000000_audit_school_provisioning.sql`; `npx supabase migration list --remote` confirms both are present.
- Local API and web env files contain the hosted project URL and public anon key; secret API keys were not used.
- The confirmed Auth account `mizzlebankai@gmail.com` is present in `public.platform_admins`; assignment was verified with a read-only query.
- User confirmed Supabase sign-in succeeds and the workspace reports `API session verified`.
- School provisioning now writes an audit event; the hosted function definition and existing platform-admin assignment were verified with a read-only query.
- GitHub Actions run 6 passed app checks and all 16 pgTAP assertions using an isolated local Supabase stack on its hosted runner. Coverage includes cross-school isolation, default-deny teacher permissions, explicit custom-role grants, audit-log visibility, provisioning audit events and school creation authorization.
- The user received a password-reset email, but its link initially opened the workspace instead of the update-password form. The app now keeps the recovery screen visible for a recovery session; the fix passed CI.
- The user confirmed password recovery is working and can set a new password and sign in again.
- The API reached hosted Supabase Auth and correctly rejected an invalid bearer token with `401 INVALID_TOKEN`.
- `npm run build`, `npm run lint` and `npm run test:api` pass.

Pilot and production verification:

- The hosted project is marked production; RLS fixtures ran on the disposable CI stack and should also be exercised against any later hosted schema changes.
- Password recovery, password change and re-sign-in are confirmed working.

Resume checklist:

1. M2 password recovery and sign-in verification is complete.
2. Proceed to M4 pilot setup and M5 as planned.

At last check, the Vite web app and API responded successfully at `http://localhost:5173` and `http://localhost:3001/api/health`.

Deliverables:

- Review and implement the tenant, membership, role and permission model
- Create database migrations and seed data
- Configure authentication and school membership
- Implement RLS policies and privileged platform access
- Establish audit logging conventions

Exit checks:

- Cross-school isolation tests pass
- Role permissions are tested
- Platform administration cannot bypass audit controls
- Authentication and account recovery workflows pass

### M3 - UI foundation

Status: Complete for the UI foundation. M2 password recovery verification is complete.

Completed: responsive workspace shell, navigation drawer, breadcrumbs, API status, sign-out action, persisted light/dark theme choice, honest empty/coming-soon states, and reusable Button, Field, SelectField, LoadingState, Feedback, Badge, Card, DataTable, Dialog, Tabs and FilterBar components. Shared controls are integrated into the auth and workspace screens; the access-check tab has a working status filter and clear action.

Validation: `npm run build`, `npm run lint` and `npm run test:api` pass. Browser checks at 320, 390, 760, 768, 1024 and 1440px found no horizontal overflow; the light and dark themes, access filter, keyboard tabs, and reduced-motion behavior work. Rendered text contrast sampling found no failures in either theme. The mobile drawer exposes modal semantics, traps focus, closes on Escape or its visible 44px close button, and restores focus to the menu trigger. Cross-school RLS is labeled as passed in CI, and password recovery is confirmed complete. Only Overview is currently available; all future school and operations destinations stay disabled by default until their role authorization and screens are implemented.

Deliverables:

- Apply the brand tokens and typography
- Build the application shell
- Build sidebar, mobile drawer, topbar and breadcrumbs
- Create common button, field, table, card, badge, dialog, tab, filter and feedback components
- Add loading, empty, validation, success and error states
- Implement responsive layouts and both themes

Exit checks:

- Foundation reviewed at desktop and mobile widths, with no overflow at tested viewport sizes
- Reusable component states are implemented
- Keyboard and contrast checks pass
- Navigation is deny-by-default; protected destinations remain disabled until role authorization is available

### M4 - School setup and users

Status: Complete. Hosted migration applied; end-to-end pilot verification remains a pre-production follow-up.

Completed:

- Added school profile, contact details and branding fields.
- Added academic years and three-position term configuration.
- Added editable Ghana-standard class levels and optional class streams.
- Added grading scheme and grading-band configuration.
- Added existing-account and email-invitation school member management.
- Added role assignment and active/suspended member controls.
- Applied migration `20261228010000_m4_school_setup.sql` to the hosted `APEX SMS` production project.

Deliverables:

- School profile and branding
- Academic years and terms
- Class levels and optional streams
- Grading configuration
- School-specific settings
- Staff and user account management
- Role assignment

Exit checks:

- A new school can complete initial setup
- Academic settings are used consistently by dependent modules
- Invalid or incomplete setup produces clear feedback

### M5 - Admissions and learners

Status: Complete for implementation and hosted migration. Admissions, learner profiles, guardian links, enrolment, restricted records, RLS and pgTAP coverage are implemented. The hosted migration is applied; end-to-end pilot verification remains a pre-production follow-up.

Completed:

- Added applicant capture, editing, status review, decline and approval workflows.
- Added applicant document checklists and restricted learner document handling.
- Added student-number generation and automatic student creation on applicant approval.
- Added student profiles, guardian linking, guardian unlinking and primary/authorized-pickup flags.
- Added academic-year enrolment history and class/stream placement.
- Added admissions permissions and school-admin permission provisioning.
- Applied migration `20261229000000_m5_admissions.sql` to the hosted `APEX SMS` production project.

Deliverables:

- Applicant capture and status workflow
- Document checklist
- Approval and decline decisions
- Student number generation
- Admission-to-enrolment conversion
- Student profiles, guardians and enrolment history
- Class placement

Exit checks:

- Admission-to-enrolment workflow passes end-to-end
- No duplicate or accidental student enrollment occurs
- Guardian and restricted medical/document access is tested

### M6 - Staff and academics

Status: Complete for implementation, automated tests, and hosted migration. End-to-end pilot verification remains a pre-production follow-up.

Completed:

- Added school staff profiles, optional school-account links, employee numbers, contact details, job titles, and employment status.
- Added school subjects and academic-year class-subject offerings using M4 class levels and optional streams.
- Added staff teaching assignments, timetable periods, and lesson scheduling with class, stream, room, and teacher conflict checks.
- Added staff, academics, and timetable permissions, school-administrator provisioning, row-level security, and assigned-teacher-only access to relevant classes and subjects.
- Added the permission-aware Staff and academics workspace UI.
- Applied migration `20261230000000_m6_staff_academics.sql` to the hosted `APEX SMS` production project.
- Confirmed the hosted migration history includes M6. All 19 M6 pgTAP checks, the web build and lint, and the existing API tests pass.

Deliverables:

- Staff profiles and employment status
- Staff account linking and job titles
- Existing M4 class levels and optional streams
- School subjects and academic-year class-subject offerings
- Teacher assignments
- Timetable periods and lesson entries

Exit checks:

- Academic structure and teaching assignments are valid
- Assigned teachers can access only relevant classes and subjects
- M6 row-level-security and timetable-conflict checks pass

### M7 - Attendance

Status: Complete for implementation and hosted migration. Attendance entry, correction, audit history, summaries, reports, RLS and stale-write protection are implemented. End-to-end pilot verification remains a pre-production follow-up.

Completed:

- Added assigned class and date selection for assigned teachers and permissioned staff.
- Added present, absent, late and excused statuses, draft save, finalization and review.
- Added authorized reopen and correction RPCs with per-correction audit history.
- Added duplicate-session protection, revision-based stale-write rejection and enrolled-student validation.
- Added attendance permissions and school-administrator/teacher role provisioning.
- Added daily summaries and an attendance report RPC.
- Added the permission-aware Attendance workspace UI routed from WorkspaceHome.
- Added migration `20261230010000_m7_attendance.sql` and M7 pgTAP coverage.
- Applied the migration to the hosted `APEX SMS` production project.
- Confirmed the hosted migration history includes M7.
- Confirmed `npm run build`, `npm run lint` and `npm run test:api` pass.

Pilot gap: final browser/pilot sign-off against live school data remains, including a real assigned-class register and authorized correction workflow.

Deliverables:

- Assigned class and date selection
- Present, absent, late and excused statuses
- Save and review workflow
- Authorized corrections with audit history
- Attendance summaries and reports

Exit checks:

- Attendance entry, correction and reporting pass permission tests
- Duplicate or stale session writes are prevented

### M8 - Fees and payments

Status: Complete for implementation and hosted migration. The web build, lint, API tests and 32 M8 SQL assertions pass. Migration `20261231000000_m8_finance.sql` is applied to the hosted `APEX SMS` project and appears in its remote migration history.

Completed:

- Added tenant-scoped fee items and class/stream fee structures with currency, due dates, activation controls and catalog audit history.
- Added immutable, sequenced invoices and line-item snapshots, with atomic learner/group issuance and current-stream preservation.
- Added reasoned discounts, credits and debits; transactional payment recording, allocation and controlled reversal; generated receipts; balance views; and immutable audit/reversal history.
- Added finance read, manage, adjust and reverse permissions, school-administrator provisioning, RLS and server-side authorization.
- Added a permission-aware Fees and Payments workspace for fee setup, learner/group invoices, adjustments, cash/bank/cheque/Mobile Money, allocations, balances, receipts and reversal.
- Added pgTAP coverage for group issuance, snapshots, discounts, partial allocations, receipts, authorization, reversals and audit history.
- Confirmed the hosted migration history includes M8 and verified its tables and balance view on the hosted database.
- Confirmed `npm run build`, `npm run lint` and `npm run test:api` pass; all 32 M8 SQL assertions also pass in an isolated PostgreSQL test harness.

Pilot gap: Supabase's pgTAP runner was not executed against a Supabase local stack (local Postgres/Docker is unavailable); its hosted runner requires explicit production-test consent. Run the standard Supabase pgTAP suite in CI or a local stack before pilot sign-off. Browser verification with live school finance users and reconciliation against real payment-provider activity also remains.

Deliverables:

- Fee items and structures
- Learner/group invoices
- Discounts and adjustments
- Cash, bank, cheque and Mobile Money recording
- Payment allocation
- Balances and receipts
- Controlled reversal

Exit checks:

- Financial calculations use transactional operations
- Partial payment balances, receipts and reversals are verified
- Reversal permissions and audit trails pass

### M9 - Assessments and results

Status: Implemented and applied; final M9 verification is pending. The web build, lint, API tests, hosted schema check and remote migration-history check pass. The pgTAP SQL suite has been added but has not been executed: local PostgreSQL/Docker is unavailable, and hosted production tests were not run.

Completed:

- Added configurable per-term and class-subject assessment components with weights, continuous-assessment/examination records, validated score entry, revision protection and audit history.
- Added database-enforced assigned-teacher scope, assessment permissions and RLS, reviewer approval, separate publication permission, and report-card calculations against the M4 grading scheme/bands.
- Added the permission-aware Assessments and results workspace for component setup, weighted score entry, grade/total preview, review/approval/publication and printable published report cards.
- Added `supabase/tests/m9_assessments_results.test.sql` for grading, score validation, assignment scope, approval gates, publication and audit-history scenarios.
- Applied `20261231010000_m9_assessments_results.sql` and the scoped report-card correction `20261231020000_m9_report_card_scope.sql` to the hosted `APEX SMS` project; confirmed both in remote migration history and verified the principal tables, RPCs and assigned-report scope on the hosted schema.
- Confirmed `npm run build`, `npm run lint` and `npm run test:api` pass. Hosted `supabase db lint` reported no M9 issue; it emitted one existing M8 warning for `post_fee_adjustment`.

Pilot gaps: execute the 34-assertion pgTAP suite in local Supabase/CI before marking M9 complete. Browser verification against live school accounts and a real class/term grading scenario also remains.

Deliverables:

- Assessment component setup
- Configurable weights
- Score-entry grid with validation
- Grade and total calculations
- Review and approval
- Publication controls
- Printable report cards

Exit checks:

- Configured grading scenarios pass
- Only assigned teachers can enter permitted marks
- Marks cannot be published without required approval

### M10 - Portals and communication

Status: Implemented and applied; final browser/live-account verification is pending. The web build and API tests pass, lint passes with existing repository warnings, and migration `20261231030000_m10_portals_communication.sql` is confirmed in hosted migration history.

Completed:

- Added guardian and learner user-link tables with cross-school constraints, direct audience/notification RLS, school-scoped audit history and portal permissions.
- Added announcements with school, class-level, class-stream, learner and guardian audience controls, publish/scheduling fields, expiry, and publish/notification RPCs.
- Added in-app notification records, read-state RPC, provider queue hooks and provider-message metadata without storing provider secrets.
- Added a permission-aware Portals and communication workspace covering linked learner/guardian views, announcements, notification inboxes and authenticated-user linking controls.
- Added `supabase/tests/m10_portals_communication.test.sql` for M10 privileges, portal context, link privacy, audience publication and cross-user notification isolation.
- Applied `20261231030000_m10_portals_communication.sql` to the hosted `APEX SMS` project and confirmed the migration in remote migration history.
- Confirmed `npm run build`, `npm run lint` and `npm run test:api` pass. Hosted `supabase db lint` reports no M10 issue; it reports the existing M8 `post_fee_adjustment` warning and an existing extensions/pg_net grant error.

Pilot gaps:

- Execute the 22-assertion M10 pgTAP suite in local Supabase/CI or against an isolated hosted test database before production sign-off.
- Browser-test parent and learner accounts with real authentication IDs and linked guardians/students.
- Add a live scheduler/worker for future `scheduled` announcements and configure real email/SMS/push/webhook delivery providers; the provider RPC is deliberately credential-free.

Deliverables:

- Parent/guardian linked learner views
- Learner views
- Announcements and notification records
- Publish date and audience controls
- Later email/SMS/provider integration hooks

Exit checks:

- Linked-user access and cross-school privacy pass
- Publishing and audience controls pass

### M11 - Reports and hardening

Status: Implemented in code; hosted migration history is synchronized. Database pgTAP execution, backup restoration and live pilot sign-off remain.

Completed:

- Added report permissions and school-administrator provisioning for reports and audit access.
- Added database-enforced student, fee, academic-summary and unified audit report RPCs with pagination and cross-school checks.
- Added a permission-aware Reports workspace with student, attendance, fee, academic and audit views.
- Added CSV export and print controls, filter controls and page-based result navigation.
- Added `supabase/tests/m11_reports_hardening.test.sql`.
- Added backup/restore and release-checklist documentation.

Deliverables:

- Student, attendance, fee, academic and audit reports
- Print and export controls
- Backup and restore procedures
- Performance and pagination checks
- Security review
- Release checklist

Exit checks:

- Pilot acceptance workflow passes
- Cross-school security tests pass
- Backup restoration is demonstrated
- Critical workflows work at target mobile and desktop widths

### M12 - Desktop and launch

Status: Implemented; production hosting, pilot acceptance and live desktop/browser handoff remain.

Completed:

- Added Electron desktop packaging with an NSIS Windows installer.
- Added web/desktop shared build configuration and a configurable production API base URL.
- Added Dockerfiles and Docker Compose for web/API production deployment.
- Added production deployment and pilot-onboarding documentation.
- Added account, invitation, role and support handoff procedures.
- Verified web build, lint, API tests and Windows installer generation.
- Added platform-super-admin school suspension, reactivation and permanent-purge controls.
- Permanent purge requires school termination, a typed school-name confirmation and reason, and preserves a lifecycle audit record.

Deliverables:

- Electron packaging
- Production deployment
- Pilot onboarding
- Operator, administrator and support documentation
- Production access and support process

Exit checks:

- Pilot school completes acceptance testing
- Desktop and web connect to the same production services
- Documentation and support handoff are complete

### M13 - Pilot launch and learning loop

Status: In progress. The hosted migration history matches the local migrations and API tests pass. The latest observed GitHub Actions database job failed in identity/RLS, attendance, finance, communication and reports tests; corrections are in the local working tree and need a CI rerun. Production schema lint reports an error in `extensions.apply_pg_net_grants` and a warning in `public.post_fee_adjustment`. Docker is unavailable locally, so database/RLS and restore verification depend on GitHub Actions or an isolated test environment. A pilot coordinator is identified; role-specific account access, monitoring ownership and school sign-off remain outstanding.

Deliverables:

- Resolve or explicitly disposition the production schema lint error and warning.
- Run the database/RLS suites in local Supabase or CI and retain the results.
- Restore a current backup into an isolated project and complete the documented smoke checks.
- Walk through the pilot acceptance scenarios with school-specific administrator, teacher, bursar, guardian and learner accounts.
- Confirm production web/desktop access, cross-school isolation, responsive behavior and critical workflows.
- Assign an operational owner for uptime/API alerts and support escalation.
- Capture pilot feedback and review prioritized fixes on a regular cadence.

Exit checks:

- Required database/RLS tests pass and the schema lint findings have an approved disposition.
- A backup restore and post-restore smoke test are demonstrated in an isolated project.
- The pilot school signs off on its agreed workflows; no unresolved critical access or financial-integrity defects remain.
- Production monitoring and support owners are named, and pilot feedback is being tracked.

## 9. UI Build Sequence

1. Brand tokens, typography, spacing, buttons, fields and statuses
2. Desktop application shell and responsive navigation
3. Administrator dashboard
4. Student list, student profile and admissions
5. Staff, classes, subjects and timetable
6. Attendance and fees
7. Examinations, results and report cards
8. Communication, reports and settings
9. Teacher, parent and learner role views
10. Tablet/mobile refinement and dark theme

## 10. Core Screen Acceptance

Every key screen must include:

- Clear page title and permitted primary action
- Loading and empty states
- Inline and summarized validation feedback
- Success and recoverable network-failure feedback
- Confirmation for destructive or financially/academically sensitive actions
- Search, filtering and pagination where applicable
- Responsive behavior
- Role-aware navigation and actions
- Keyboard support and programmatic field labels

## 11. Testing Strategy

### Automated Testing

- Unit tests for permissions, calculations and validation rules
- API integration tests for workflows and authorization
- Database/RLS tests for school isolation
- React component tests for reusable components and states
- End-to-end tests for critical workflows

### Required Workflow Tests

- Applicant approval and enrolment
- Student class placement and guardian linking
- Teacher attendance entry and authorized correction
- Invoice generation and partial payment
- Payment reversal and audit history
- Assessment scoring and configurable grading
- Result approval and publication
- Report-card preview and print/export
- Parent and learner linked-record access

### Acceptance Testing

- Pilot school user acceptance testing
- Responsive testing at desktop, laptop, tablet and mobile widths
- Browser and Electron smoke tests where applicable
- Backup restoration testing
- Performance testing with realistic school record volumes

## 12. Definition of Done

A feature is complete when:

- Interface behavior and all states are implemented
- Backend validation and business rules are implemented
- Database migrations and constraints are implemented
- Role permissions and RLS isolation are implemented
- Unit, integration and relevant end-to-end tests pass
- Error, audit and recovery behavior are implemented
- Documentation is updated
- The workflow is demonstrated successfully

## 13. Immediate Action 005

Before implementing the first feature:

1. Confirm whether the pilot is a single KG/Primary/JHS school or uses only selected sections.
2. Confirm KG 1-2, Basic 1-9 or other class naming conventions.
3. Confirm the academic year and term structure.
4. Confirm the initial grading/report-card format.
5. Initialize the GitHub repository and development environment.
6. Create the application skeleton.
7. Document setup commands, environment variables and service configuration.

## 14. Key Risks and Controls

| Risk | Control |
|---|---|
| School-specific operating differences | Configuration for academic structure, grading, fees and reports |
| Unauthorized learner data access | Least privilege, RLS, server authorization, audit logs and isolation tests |
| Incorrect financial records | Transactional operations, immutable references, allocations and controlled reversals |
| Internet outages | Resilient web workflows; separately scope offline capture/sync |
| Scope growth | Milestone boundaries and explicit module prioritization |
| Hosting/support costs | Usage metrics, limits, monitoring and subscription controls |

## 15. Proposed Repository Layout

```text
sms/
  apps/
    web/
    api/
    desktop/
  packages/
    shared/
    ui/
  supabase/
    migrations/
    seed/
    tests/
  docs/
  test/
  plan.md
```

The exact workspace setup should be finalized during M1, but module boundaries should remain clear enough to support later extraction or independent deployment.
