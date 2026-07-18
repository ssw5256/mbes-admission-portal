# MBES Clerk → Admin Workflow

1. Clerk creates and edits the admission form.
2. Clerk verifies the document checklist on the same form. Each document has one status and one remark field.
3. Clerk clicks one **Save Document Verification** button for the complete checklist.
4. Verified documents show a green tick on the admission form and printout.
5. Clerk can print the form as **PROVISIONAL ADMISSION FORM — FINAL ADMIN APPROVAL PENDING**.
6. Admin opens the admission, reviews form details and the clerk verification checklist.
7. Admin can print, approve, or reject with a required remark.
8. Approval locks the form and stores the approved record in SQLite. Approved records are available for ID card generation.
9. Final print displays **ADMISSION CONFIRMED**.

Roles remain only `clerk` and `admin`. No verifier/second-admin role is used.
