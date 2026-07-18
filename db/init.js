// Run with: npm run init-db
// Creates the SQLite database, tables, and default admin/clerk accounts.
// Safe to re-run: it will not duplicate users or drop existing data.

require('dotenv').config();
const path = require('path');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');

const dbPath = path.join(__dirname, '..', 'data.sqlite');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','clerk')),
  full_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  admission_category TEXT NOT NULL DEFAULT 'be_btech_hsc',

  reg_no TEXT,
  course TEXT,
  admission_type TEXT,
  receipt_no TEXT,

  surname TEXT,
  first_name TEXT,
  father_name TEXT,
  mother_name TEXT,
  gender TEXT,
  dob TEXT,
  category TEXT,
  blood_group TEXT,
  insurance_guardian_name TEXT,
  insurance_guardian_relationship TEXT,
  emergency_contact_name TEXT,
  emergency_contact_number TEXT,
  id_verification_token TEXT,

  place TEXT,
  taluka TEXT,
  district TEXT,
  state TEXT,
  pincode TEXT,
  aadhar TEXT,
  email TEXT,
  abc_id TEXT,
  student_mobile TEXT,
  whatsapp TEXT,
  parents_mobile TEXT,
  parents_whatsapp TEXT,

  photo_path TEXT,
  remark TEXT,

  created_by INTEGER NOT NULL REFERENCES users(id),
  approved_by INTEGER REFERENCES users(id),
  approved_at TEXT,

  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

function ensureUser(username, password, role, fullName) {
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    console.log(`User "${username}" already exists, skipping.`);
    return;
  }
  const hash = bcrypt.hashSync(password, 10);
  db.prepare(
    'INSERT INTO users (username, password_hash, role, full_name) VALUES (?, ?, ?, ?)'
  ).run(username, hash, role, fullName);
  console.log(`Created ${role} account: ${username}`);
}

ensureUser(
  process.env.ADMIN_DEFAULT_USERNAME || 'admin',
  process.env.ADMIN_DEFAULT_PASSWORD || 'ChangeMe123!',
  'admin',
  process.env.ADMIN_DEFAULT_NAME || 'Administrator'
);

ensureUser(
  process.env.CLERK_DEFAULT_USERNAME || 'clerk1',
  process.env.CLERK_DEFAULT_PASSWORD || 'ChangeMe123!',
  'clerk',
  process.env.CLERK_DEFAULT_NAME || 'Clerk'
);

console.log('Database ready at', dbPath);
db.close();
