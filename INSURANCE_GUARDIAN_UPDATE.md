# Insurance Guardian Update

Added July 2026.

- Admission Personal Information now collects Earning Parent / Guardian Name and Relationship with Student.
- Existing student/parent mobile and WhatsApp fields remain unchanged.
- Data is stored in admissions.insurance_guardian_name and admissions.insurance_guardian_relationship.
- Existing databases are auto-migrated on npm start.
- Admin review and admission print show the insurance guardian details.
- Insurance Proposal Form reads approved admissions by academic year.
- Insurance rows are editable in the browser before printing. Print-only edits do not modify the admission database.
- Age is calculated automatically from DOB.

Run:
1. cd /d D:\\admission-system
2. npm install
3. npm start

Do not run npm run init-db as a reset operation. The app auto-migrates the existing database on startup.
