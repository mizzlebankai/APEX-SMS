# Pilot Onboarding

## 1. Create the school

A platform administrator creates the school from the School setup section. The enrollment form requires:

- School name
- Unique school slug
- Initial administrator email
- Whether to invite the email if no account exists

## 2. Give the school access

School users access the same web URL or install the shared desktop build. They sign in with their invited or existing email account.

The school membership and role determine access:

- `school_admin`: school setup, people and roles, operations and reports
- Teacher or staff roles: only assigned and permitted modules
- Parent or learner accounts: portal and linked-record views

Administrators add users in **School setup > People and roles**:

1. Enter the user's email.
2. Choose a role.
3. Choose "Add existing account" or "Invite by email if new".
4. Reactivate or suspend the user later from the member list.

Invitation links open the sign-in application and require the user to set a password.

## 3. Acceptance testing

Before pilot sign-off, test:

- School administrator sign-in and invitation acceptance
- Student and guardian enrollment
- One class attendance session
- One fee invoice and payment
- One assessment, review, publication and report card
- One announcement and notification
- Student, attendance, fee, academic and audit reports
- Print and CSV export
- Mobile and desktop layouts
- Web and desktop access to the same production account
- Cross-school isolation with a second test account

## 4. Support handoff

Record:

- Pilot school administrator
- Support owner
- Production web URL
- Production API URL
- Supabase project reference
- Hosting provider and account owner
- Backup schedule and restore test result
