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

Status: Hosted Supabase project is linked and the initial identity migration is applied. Local development configuration is set up and the first platform administrator is provisioned. M2 remains in progress pending CI execution, recovery-flow verification and database/RLS results.

Validation completed:

- Supabase CLI authenticated and linked to the hosted `APEX SMS` project.
- `npx supabase db push --remote --yes` applied `20261227000000_initial_identity.sql`; `npx supabase migration list --remote` confirms it is present.
- Local API and web env files contain the hosted project URL and public anon key; secret API keys were not used.
- The confirmed Auth account `mizzlebankai@gmail.com` is present in `public.platform_admins`; assignment was verified with a read-only query.
- User confirmed Supabase sign-in succeeds in the hosted web app; API health responds directly and through the Vite proxy.
- The workspace now forwards the active Supabase access token to `/api/me` and checks that the API returns the signed-in user ID.
- A follow-up migration adds an audit event to school provisioning; pending CI verification before applying to the hosted project.
- GitHub Actions workflow runs app checks and database/RLS tests against an isolated local Supabase stack. The first application job passed; database setup hit GitHub's release API rate limit while resolving the latest CLI, so the workflow now pins the tested CLI version.
- The API reached hosted Supabase Auth and correctly rejected an invalid bearer token with `401 INVALID_TOKEN`.
- `npm run build` and `npm run lint` pass.
- `npm run test:api` passes all three tests in the default test environment.

Remaining verification:

- The remote migration was applied successfully. The CLI labels the hosted project environment as `production`; avoid running test fixtures against it.
- Docker/Podman are unavailable on this machine, so the local Supabase stack and `supabase test db` RLS suite cannot currently run here.
- `npx supabase test db --remote` was attempted on the hosted project but stopped before executing tests because the CLI requires Docker for its pgTAP runner. A read-only post-check confirmed no test fixtures or pgTAP extension were left behind and the platform administrator remains assigned.
- Verify password recovery and reset-email delivery against the hosted project.
- Cross-school RLS isolation and school-provisioning behavior remain unverified against PostgreSQL.

Resume checklist:

1. Push the pinned-CLI workflow and verify GitHub Actions passes, including the RLS suite and new provisioning audit assertion.
2. Sign in and verify the workspace reports that API session verification succeeded; complete account recovery.
3. Only after CI passes, apply the additive provisioning-audit migration to the hosted project and complete M2 exit checks before pilot or production use.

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

Status: Paused at the user's request until M2 exit checks are complete.

Completed: responsive workspace shell, navigation drawer, breadcrumbs, API status, sign-out action, persisted light/dark theme choice, honest empty/coming-soon states, and reusable Button, Field, Feedback, Badge, Card, DataTable, Dialog, Tabs and FilterBar components. Shared controls are integrated into the auth and workspace screens; the access-check tab has a working status filter and clear action.

Validation: `npm run build`, `npm run lint` and `npm run test:api` pass. Tabs support arrow/Home/End keyboard navigation; the mobile drawer traps focus and closes/restores focus on Escape; primary-button contrast measures 6.15:1 normally and 13.53:1 on hover. Desktop/mobile visual approval and a broader contrast review remain pending.

Deliverables:

- Apply the brand tokens and typography
- Build the application shell
- Build sidebar, mobile drawer, topbar and breadcrumbs
- Create common button, field, table, card, badge, dialog, tab, filter and feedback components
- Add loading, empty, validation, success and error states
- Implement responsive layouts and both themes

Exit checks:

- Foundation approved at desktop and mobile widths
- Reusable component states are implemented
- Keyboard and contrast checks pass
- Navigation respects role permissions

### M4 - School setup and users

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

Deliverables:

- Staff profiles and employment status
- Staff assignments
- Classes and optional streams
- Subjects
- Class-subject and teacher assignments
- Timetable foundation

Exit checks:

- Academic structure and teaching assignments are valid
- Assigned teachers can access only relevant classes and subjects

### M7 - Attendance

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

Deliverables:

- Student, attendance, fee, academic and audit reports
- Print and export controls
- Backup and restore procedures
- Error monitoring
- Performance and pagination checks
- Security review
- Release checklist

Exit checks:

- Pilot acceptance workflow passes
- Cross-school security tests pass
- Backup restoration is demonstrated
- Critical workflows work at target mobile and desktop widths

### M12 - Desktop and launch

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
