# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

M4 focuses on school administrators configuring a school and managing staff accounts and roles. The system is intended for Ghanaian KG, Primary, and JHS schools.

## Product Purpose

APEX LABS School Management System is a web-first system for managing school setup and operations for Ghanaian basic schools.

## Operating Context

The pilot school is Olistar Educational Complex; the user supplied `olistaredu.com` as its domain. Each school administrator configures three academic terms by entering each term's name, start date, and end date. Schools can edit their class levels and configure their own grading and reporting rules.

## Capabilities and Constraints

- The editable Ghana-standard starter class levels are KG1–KG2, Primary 1–6, and JHS 1–3.
- User management must support both existing Supabase accounts and email invitations.
- Supabase service-role credentials must remain server-side and must never be placed in the web app.
- The initial school administrator's email, school contact details, brand assets, academic dates, and grading bands are not yet specified; setup must collect or allow the school to configure them rather than inventing values.

## Brand Commitments

- Preserve the APEX LABS name and the existing workspace design system.
- Keep school setup and administration consistent with the existing responsive, keyboard-accessible web workspace.

## Evidence on Hand

- `README.md` identifies the product as a web-first system for Ghanaian KG, Primary, and JHS schools.
- The existing Supabase schema defines schools, memberships, system roles, permissions, platform administrators, audit logs, and an audited `create_school` function.
- The user confirmed the Olistar pilot, editable Ghana-standard class levels, three school-defined terms, configurable grading/reporting, and both existing-account and email-invitation workflows.

## Accessibility & Inclusion

Maintain keyboard operation, visible focus, reduced-motion support, responsive layouts, and WCAG AA text contrast as the UI grows.
