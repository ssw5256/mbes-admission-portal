# College of Engineering, Ambajogai — Admission Portal (Backend)

A self-contained system for digital admission forms with two roles:

- **Clerk** — fills in the admission form for a student, uploads their photo, submits it.
- **Admin** — reviews pending submissions, approves them (optionally assigning the
  Permanent Registration Number) or rejects them with a remark the clerk can see and fix.

All data is stored in a local SQLite database file (`data.sqlite`) — no separate database
server to install or manage. Approved forms can be printed / saved as PDF in the exact
layout of your paper form, logo included.

---

## 1. What you need on the server

- **Node.js 18 or newer** (Node 20 LTS recommended)
- A place to run a persistent Node process (a VPS, a cPanel host with "Node.js Selector",
  or a platform like Render/Railway — see Section 4)

You do **not** need MySQL/Postgres — SQLite is a single file, which is enough for your
scale (200–1000 applications per cycle).

---

## 2. First-time setup

```bash
# 1. Unzip this project on your server, then inside the folder:
npm install

# 2. Create your real environment file
cp .env.example .env
# Edit .env and set:
#   - SESSION_SECRET  (a long random string — see the comment in .env.example)
#   - ADMIN_DEFAULT_USERNAME / ADMIN_DEFAULT_PASSWORD  (your admin login)
#   - CLERK_DEFAULT_USERNAME / CLERK_DEFAULT_PASSWORD  (your clerk login)

# 3. Create the database and the two accounts above
npm run init-db

# 4. Start the app
npm start
```

The app will run at `http://localhost:3000` (or whatever `PORT` you set in `.env`).

Log in at `/login.html` with the admin or clerk credentials you set. **Change the
default passwords immediately after first login is available** — for now, this
version does not include a "change password" screen; ask me and I'll add one, or
change it directly by re-running `npm run init-db` with new values after deleting
the relevant row from the `users` table.

### Adding more clerks or admins later

Easiest way right now: open `data.sqlite` with a SQLite browser (e.g. "DB Browser for
SQLite", free) and insert a new row into the `users` table, or ask me to add a small
admin screen for user management — that's a natural next step.

---

## 3. How the workflow works

1. Clerk logs in → **Clerk Dashboard** → "New Admission Form" → fills details, uploads
   photo, clicks **Save**. Status becomes `PENDING`.
2. Admin logs in → **Admin Dashboard** → **Pending** tab → clicks a row to see full
   details → either:
   - **Approve** (can type in the Permanent Registration Number here), or
   - **Reject** with a required remark.
3. If rejected, the clerk sees the remark on that form and can edit + resubmit
   (status goes back to `PENDING`).
4. Once **Approved**, the form is locked (clerk can no longer edit it) and can be
   opened via **Preview / Print** to print or save as PDF in the original form layout.

---

## 4. Deploying so it's reachable on the internet

Since your main site is on WordPress, the cleanest and safest option is to run this
as a **separate application on a subdomain**, e.g. `admission.yourcollege.edu`, and
simply add a menu link / button on your WordPress site pointing to it. This avoids
touching your WordPress installation at all.

### Option A — You have a VPS / dedicated server (recommended if available)

1. Point a subdomain (e.g. `admission.yourcollege.edu`) at your server's IP (A record
   in your DNS).
2. Copy this project to the server, run the setup steps in Section 2.
3. Keep it running permanently with a process manager:
   ```bash
   npm install -g pm2
   pm2 start server.js --name admission-portal
   pm2 save
   pm2 startup   # follow the printed instructions so it restarts on reboot
   ```
4. Put Nginx in front of it as a reverse proxy (also gives you free HTTPS via Certbot):
   ```nginx
   server {
     listen 80;
     server_name admission.yourcollege.edu;

     location / {
       proxy_pass http://localhost:3000;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```
   Then: `sudo certbot --nginx -d admission.yourcollege.edu` for HTTPS.
5. In `.env`, uncomment `secure: true` for the session cookie in `server.js` once HTTPS
   is active, for better security.

### Option B — Shared hosting with cPanel "Node.js Selector"

Many Indian hosting providers (Hostinger, GoDaddy, BigRock business plans, etc.) offer
this. In cPanel: create a subdomain, then under "Setup Node.js App" point it at this
folder, set the startup file to `server.js`, and set the same environment variables
from `.env` in the panel's environment variable section. cPanel handles keeping it
running for you.

### Option C — No server management at all (easiest to start)

Use a platform like **Render.com** (has a free/low-cost tier) or **Railway.app**:
push this project to a GitHub repository, connect it, set the environment variables
from `.env.example` in their dashboard, and it deploys and stays running automatically
with HTTPS included. You'd then point a subdomain's CNAME at the URL they give you.

I'm happy to walk through whichever option you pick in more detail once you've
chosen your hosting.

### Linking from your WordPress site

No plugin needed — just add a menu item or a button:
```html
<a href="https://admission.yourcollege.edu" target="_blank">Admission Portal (Staff Login)</a>
```
placed wherever makes sense (staff-only page, footer, admin area link, etc.).

---

## 5. Security notes (please read before going live)

- **Change the default passwords** immediately, and use strong ones.
- **Set a real `SESSION_SECRET`** in `.env` — never leave the default.
- **Serve over HTTPS** — Options A and C above give you this. Don't run this on plain
  HTTP on the open internet, since login passwords would be sent unencrypted otherwise.
- Uploaded photo files are stored in `/uploads` with randomized filenames and served
  without a login check, so they aren't listed anywhere publicly but are technically
  guessable if someone had the exact URL. For stronger protection, I can switch this
  to serve photos only to logged-in users — let me know if you want that.
- Back up `data.sqlite` regularly (it's a single file — copying it is a full backup).
- This starter uses in-memory sessions, which is fine for one server process. If you
  ever run multiple server instances behind a load balancer, sessions will need a
  shared store (e.g. `connect-sqlite3`) — ask me if you get to that point.

---

## 6. Project structure

```
admission-system/
├── server.js              # Express app entry point
├── db/
│   ├── init.js             # creates tables + default admin/clerk accounts
│   └── connection.js        # shared SQLite connection
├── middleware/auth.js       # login/role checks
├── routes/
│   ├── auth.js              # login/logout/me
│   └── forms.js             # create/list/view/edit/approve/reject + photo upload
├── public/
│   ├── login.html
│   ├── clerk.html            # clerk dashboard
│   ├── admin.html            # admin dashboard (approve/reject)
│   ├── form.html              # the admission form itself (create/edit)
│   ├── print.html             # clean print/PDF view of a record
│   ├── css/shared.css
│   ├── js/api.js
│   └── images/logo.png
├── uploads/                  # uploaded student photos (created automatically)
├── .env.example
└── package.json
```

---

## 7. Natural next steps (tell me if you want any of these)

- A "change password" screen for admin/clerk
- Admin screen to add/remove clerk accounts without touching the database directly
- Export approved records to Excel/CSV for your records
- Email/SMS notification to the clerk when a form is approved or rejected
- Search/filter by name, course, or date range on the dashboards
- Restricting photo access to logged-in users only

---

## 8. Updating an existing installation (July 2026 revision)

This version adds:

- Redesigned header — office-use box now sits under the photo/signature column on the right
- Wider photo box, shorter signature box
- Address section split into two compact columns
- A document checklist for admission (auto-adjusts per portal)
- A second printed page containing the candidate/parent undertaking
- **Three separate admission portals**, chosen when a clerk starts a new form:
  - BE / B.Tech — First Year (through HSC)
  - BE / B.Tech — Direct Second Year (through Diploma)
  - ME / M.Tech (through Degree) — includes 3 extra required documents

**If you already have this app running with real data**, just replace the project
files with this new version and restart — you do **not** need to delete
`data.sqlite` or re-run `npm run init-db`. The app automatically adds the new
`admission_category` column to your existing database the next time it starts,
and any admissions already in the system will default to the "BE/B.Tech — HSC
Entry" portal (you can tell from the "Portal" column in the dashboards; edit
the database directly with DB Browser for SQLite if any need reassigning).

Steps:
```bash
# stop the running app first (Ctrl+C, or pm2 stop admission-portal)
# replace all project files with the new version, keeping your existing:
#   - .env
#   - data.sqlite
#   - uploads/ folder
npm install     # in case any dependency changed
npm start        # or: pm2 restart admission-portal
```

**Note on the diploma-entry document list:** right now the "Direct Second Year
(Diploma)" portal shows the same 15-document list as the HSC-entry portal,
since a differing list wasn't specified. If diploma entrants need a different
set (e.g. Diploma Marksheet instead of SSC/HSC Marksheet), let me know the
exact list and I'll adjust it.

---

## 9. Second update — course dropdowns, gender/DOB/category, layout refinements

This revision adds:

- Header redesign: "For Office Use" box on the left (larger), photo + a taller
  signature box on the right, bigger logo and college name, portal name
  shortened to just "B.Tech" or "M.Tech" on the printed form
- Document checklist title changed to "List of Documents Submitted for Admission"
- **Three separate, fully distinct document checklists** (not a shared base list anymore):
  - BE/B.Tech — HSC entry: 15 documents (includes CET/JEE Score Card)
  - BE/B.Tech — Diploma direct 2nd year: 13 documents (includes Diploma Marksheet, no entrance score card)
  - ME/M.Tech: 16 documents (includes GATE Score Card and Proforma P & Q)
- Footer signature label changed from "O.S." to "Staff I/C"
- **Course is now a dropdown** in the office-use section, with different options per portal:
  - BE/B.Tech (both HSC and diploma entry): Computer Science / Artificial Intelligence / Data Science / Civil / Mechanical / Electronics & Telecommunication / Electrical Engineering
  - ME/M.Tech: Control System / Manufacturing Process / Computer Science & Information Technology / Computer Aided Structural / Digital Communication Engineering
- **New personal-info fields**, added after the name row: Gender (Male/Female/Others),
  Date of Birth (calendar picker or typed), Category (OPEN/OBC/SC/ST/VJNT-A/NT-B/NT-C/NT-D/SEBC/SBC)
- All text fields now save as CAPITAL LETTERS automatically as the clerk types
  (not just displayed that way) — except Email, which stays as typed
- Logo enlarged

**Upgrading an existing install:** same as before — replace the project files,
keep your `.env`, `data.sqlite`, and `uploads/` folder, then:
```bash
npm install
npm start
```
The app automatically adds the three new database columns (`gender`, `dob`,
`category`) to your existing database on startup — no data is lost, and
existing admissions will simply show these fields as blank until edited.

**Please double-check this document-list mapping is correct:**
- CET/JEE Score Card → BE/B.Tech HSC entry
- Diploma Marksheet (no entrance score card) → BE/B.Tech Diploma direct 2nd year
- GATE Score Card + Proforma P & Q → ME/M.Tech

Your original message had two lists both labeled "Mtech" — I assigned the one
with Diploma Marksheet to the diploma-entry portal based on its content,
since that's what a diploma-entry student would submit. Let me know if that's
wrong and I'll swap it.

## Identity Card Module
- Blood Group and Emergency Contact are collected in the admission form.
- Admin Dashboard -> Identity Card Management opens `/id-card.html`.
- Only approved admissions are eligible.
- QR codes contain a secure verification URL/token, not Aadhaar or private student data.
- Valid From is July of the admission year; Valid Until is June of admission start year + 4.
- College emergency number is editable by Admin in Identity Card Management.
- Single and department-wise bulk PDFs are supported.

After upgrading an existing project, run `npm install` and then `npm start`. Database columns/tables are added automatically; do not delete `data.sqlite`.
