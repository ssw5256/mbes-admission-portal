# Admin Final Authority Update

Workflow: Clerk -> Admin only.

- Clerk fills and edits the admission form.
- Clerk verifies documents on the same workflow and saves document verification with one final save action.
- Clerk can print the provisional admission form.
- Admin reviews the form and clerk document verification.
- Admin may approve an admission in any circumstance, including Pending, Missing or Invalid document statuses.
- Rejection requires a remark.
- Approval is recorded in the audit log. If document verification issues exist, the action is recorded as ADMIN_OVERRIDE_APPROVAL.
- Approved admissions remain eligible for Identity Card generation.
