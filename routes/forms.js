const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('../db/connection');
const { requireLogin, requireRole } = require('../middleware/auth');
const { queueAdmissionEmail } = require('../services/notifications');

const router = express.Router();

// ---------- Photo upload setup ----------
const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `photo_${Date.now()}_${Math.round(Math.random() * 1e6)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB
  fileFilter: (req, file, cb) => {
    const ok = ['.jpg', '.jpeg', '.png'].includes(path.extname(file.originalname).toLowerCase());
    cb(ok ? null : new Error('Only JPG/PNG photos are allowed'), ok);
  }
});

// Fields a clerk is allowed to submit
const EDITABLE_FIELDS = [
  'course', 'admission_type', 'receipt_no', 'academic_year',
  'surname', 'first_name', 'father_name', 'mother_name',
  'gender', 'dob', 'category', 'blood_group', 'insurance_guardian_name', 'insurance_guardian_relationship', 'emergency_contact_name', 'emergency_contact_number',
  'place', 'taluka', 'district', 'state', 'pincode', 'aadhar',
  'email', 'abc_id', 'student_mobile', 'whatsapp',
  'parents_mobile', 'parents_whatsapp'
];

const VALID_CATEGORIES = ['be_btech_hsc', 'be_btech_diploma_2nd_year', 'me_mtech'];

function pickFields(body) {
  const data = {};

  for (const f of EDITABLE_FIELDS) {
    const value = body[f];

    if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
    ) {
        data[f] = null;
    } else {
        data[f] = String(value).trim();
    }
}

  // Default academic year for old forms / existing portal pages
  if (!data.academic_year) {
    data.academic_year = '2026-27';
  }

  return data;
}

function validateAdmission(data) {
  const errors = [];
  const mobileFields = [
    ['Student Mobile No.', data.student_mobile],
    ['WhatsApp No.', data.whatsapp],
    ["Parent's Mobile No.", data.parents_mobile],
    ["Parent's WhatsApp No.", data.parents_whatsapp]
  ];
  for (const [label, value] of mobileFields) {
    if (value && !/^\d{10}$/.test(value)) errors.push(`${label} must contain exactly 10 digits`);
  }
  if (data.blood_group && !['A+','A-','B+','B-','AB+','AB-','O+','O-'].includes(data.blood_group)) errors.push('Select a valid blood group');
  if (data.emergency_contact_number && !/^\d{10}$/.test(data.emergency_contact_number)) errors.push('Emergency Contact Number must contain exactly 10 digits');
  if (data.pincode && !/^\d{6}$/.test(data.pincode)) errors.push('PIN Code must contain exactly 6 digits');
  if (data.aadhar && !/^\d{12}$/.test(data.aadhar)) errors.push('Aadhaar number must contain exactly 12 digits');
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.push('Enter a valid email address');
  if (data.dob) {
    const d = new Date(`${data.dob}T00:00:00`);
    const today = new Date();
    if (Number.isNaN(d.getTime()) || d > today || d.getFullYear() < 1900) errors.push('Enter a valid date of birth');
  }
  // ABC ID / APAAR ID is stored as a 12-digit identifier in this portal.
  if (data.abc_id && !/^\d{12}$/.test(data.abc_id)) errors.push('ABC ID / APAAR ID must contain exactly 12 digits');
  return errors;
}

async function logAction(req, action, admissionId = null, details = null) {
  try {
    await db.query(`INSERT INTO audit_logs (user_id, username, action, admission_id, details)
                VALUES ($1, $2, $3, $4, $5)`,
      [req.session.user.id, req.session.user.username, action, admissionId, details]);
  } catch (_) {}
}

async function findDuplicate(data, excludeId = null) {
  const conditions = [];
  const params = [];
  let paramCount = 1;
  
  if (data.aadhar) { conditions.push(`aadhar = $${paramCount}`); params.push(data.aadhar); paramCount++; }
  if (data.student_mobile) { conditions.push(`student_mobile = $${paramCount}`); params.push(data.student_mobile); paramCount++; }
  if (!conditions.length) return null;

  let sql = `SELECT id, surname, first_name, student_mobile, aadhar, status
             FROM admissions WHERE (${conditions.join(' OR ')})`;
  if (excludeId) { sql += ` AND id != $${paramCount}`; params.push(excludeId); }
  sql += ' ORDER BY created_at DESC LIMIT 1';
  const result = await db.query(sql, params);
  return result.rows[0] || null;
}

// ---------- Create new admission form (clerk) ----------
router.post('/', requireLogin, requireRole('clerk'), upload.single('photo'), async (req, res) => {
  const category = req.body.admission_category;
  if (!VALID_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'A valid admission portal/category is required' });
  }

  const data = pickFields(req.body);
  const errors = validateAdmission(data);
  if (errors.length) return res.status(400).json({ error: errors[0], validation_errors: errors });

  const duplicate = await findDuplicate(data);
  if (duplicate) {
    return res.status(409).json({
      error: 'POSSIBLE DUPLICATE ADMISSION',
      duplicate: {
        id: duplicate.id,
        student: [duplicate.surname, duplicate.first_name].filter(Boolean).join(' '),
        mobile: duplicate.student_mobile,
        status: duplicate.status
      }
    });
  }

  const photoPath = req.file ? `/uploads/${req.file.filename}` : null;

  const params = [
    'pending', category, data.course, data.admission_type, data.receipt_no, data.academic_year,
    data.surname, data.first_name, data.father_name, data.mother_name, data.gender, data.dob, data.category, data.blood_group, data.insurance_guardian_name, data.insurance_guardian_relationship, data.emergency_contact_name, data.emergency_contact_number,
    data.place, data.taluka, data.district, data.state, data.pincode, data.aadhar,
    data.email, data.abc_id, data.student_mobile, data.whatsapp,
    data.parents_mobile, data.parents_whatsapp, photoPath,
    req.session.user.id
  ];

  const result = await db.query(`
    INSERT INTO admissions (
      status, admission_category, course, admission_type, receipt_no, academic_year,
      surname, first_name, father_name, mother_name, gender, dob, category, blood_group, insurance_guardian_name, insurance_guardian_relationship, emergency_contact_name, emergency_contact_number,
      place, taluka, district, state, pincode, aadhar,
      email, abc_id, student_mobile, whatsapp,
      parents_mobile, parents_whatsapp, photo_path,
      created_by, created_at, updated_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18,
      $19, $20, $21, $22, $23, $24,
      $25, $26, $27, $28,
      $29, $30, $31,
      $32, NOW(), NOW()
    )
    RETURNING id
  `, params);

  const admissionId = result.rows[0].id;
  await logAction(req, 'ADMISSION_CREATED', admissionId, `Portal: ${category}`);
  queueAdmissionEmail('FORM_SUBMITTED', admissionId);
  res.status(201).json({ id: admissionId });
});

// ---------- List forms ----------
// Clerk: sees only their own submissions
// Admin: sees all, optionally filtered by ?status=pending|approved|rejected
// ---------- List forms ----------
// Clerk: sees only their own submissions
// Admin: sees all, optionally filtered by ?status=pending|approved|rejected
router.get('/', requireLogin, async (req, res) => {
  const { status } = req.query;
  let result;

  if (req.session.user.role === 'admin') {

    if (status) {

      result = await db.query(`
        SELECT
          a.*,
          TO_CHAR(a.dob, 'YYYY-MM-DD') AS dob,
          TO_CHAR(a.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at,
          TO_CHAR(a.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS updated_at,
          TO_CHAR(a.approved_at, 'YYYY-MM-DD HH24:MI:SS') AS approved_at,
          u.full_name AS clerk_name
        FROM admissions a
        JOIN users u ON u.id = a.created_by
        WHERE a.status = $1
        ORDER BY a.created_at DESC
      `, [status]);

    } else {

      result = await db.query(`
        SELECT
          a.*,
          TO_CHAR(a.dob, 'YYYY-MM-DD') AS dob,
          TO_CHAR(a.created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at,
          TO_CHAR(a.updated_at, 'YYYY-MM-DD HH24:MI:SS') AS updated_at,
          TO_CHAR(a.approved_at, 'YYYY-MM-DD HH24:MI:SS') AS approved_at,
          u.full_name AS clerk_name
        FROM admissions a
        JOIN users u ON u.id = a.created_by
        ORDER BY a.created_at DESC
      `);

    }

  } else {

    result = await db.query(`
      SELECT
        *,
        TO_CHAR(dob, 'YYYY-MM-DD') AS dob,
        TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI:SS') AS created_at,
        TO_CHAR(updated_at, 'YYYY-MM-DD HH24:MI:SS') AS updated_at,
        TO_CHAR(approved_at, 'YYYY-MM-DD HH24:MI:SS') AS approved_at
      FROM admissions
      WHERE created_by = $1
      ORDER BY created_at DESC
    `, [req.session.user.id]);

  }

  res.json({ forms: result.rows });
});

// ---------- Get single form ----------
// ---------- Get single form ----------
router.get('/:id', requireLogin, async (req, res) => {

    const result = await db.query(`
        SELECT *,
               TO_CHAR(dob, 'YYYY-MM-DD') AS dob
        FROM admissions
        WHERE id = $1
    `, [req.params.id]);

    const row = result.rows[0];

    if (!row)
        return res.status(404).json({ error: 'Not found' });

    if (
        req.session.user.role !== 'admin' &&
        row.created_by !== req.session.user.id
    ) {
        return res.status(403).json({ error: 'Not authorized' });
    }

    res.json({ form: row });
});
// ---------- Edit form (clerk, only while pending or rejected) ----------
router.put('/:id', requireLogin, requireRole('clerk'), upload.single('photo'), async (req, res) => {
  const result = await db.query('SELECT * FROM admissions WHERE id = $1', [req.params.id]);
  const row = result.rows[0];
  if (!row) return res.status(404).json({ error: 'Not found' });
  if (row.created_by !== req.session.user.id) {
    return res.status(403).json({ error: 'Not authorized' });
  }
  if (row.status === 'approved') {
    return res.status(400).json({ error: 'Approved forms cannot be edited' });
  }

  const data = pickFields(req.body);
  const errors = validateAdmission(data);
  if (errors.length) return res.status(400).json({ error: errors[0], validation_errors: errors });

  const duplicate = await findDuplicate(data, row.id);
  if (duplicate) {
    return res.status(409).json({
      error: 'POSSIBLE DUPLICATE ADMISSION',
      duplicate: {
        id: duplicate.id,
        student: [duplicate.surname, duplicate.first_name].filter(Boolean).join(' '),
        mobile: duplicate.student_mobile,
        status: duplicate.status
      }
    });
  }

  const photoPath = req.file ? `/uploads/${req.file.filename}` : row.photo_path;

  const params = [
    data.course, data.admission_type, data.receipt_no, data.academic_year,
    data.surname, data.first_name, data.father_name, data.mother_name,
    data.gender, data.dob, data.category, data.blood_group, data.insurance_guardian_name, data.insurance_guardian_relationship, data.emergency_contact_name, data.emergency_contact_number,
    data.place, data.taluka, data.district, data.state, data.pincode, data.aadhar,
    data.email, data.abc_id, data.student_mobile, data.whatsapp,
    data.parents_mobile, data.parents_whatsapp, photoPath,
    req.params.id
  ];

  await db.query(`
    UPDATE admissions SET
      course=$1, admission_type=$2, receipt_no=$3, academic_year=$4,
      surname=$5, first_name=$6, father_name=$7, mother_name=$8,
      gender=$9, dob=$10, category=$11, blood_group=$12, insurance_guardian_name=$13, insurance_guardian_relationship=$14, emergency_contact_name=$15, emergency_contact_number=$16,
      place=$17, taluka=$18, district=$19, state=$20, pincode=$21, aadhar=$22,
      email=$23, abc_id=$24, student_mobile=$25, whatsapp=$26,
      parents_mobile=$27, parents_whatsapp=$28,
      photo_path=$29, status='pending', remark=NULL,
      updated_at=NOW()
    WHERE id=$30
  `, params);

  await logAction(req, 'ADMISSION_EDITED', row.id, 'Admission edited and returned to pending');
  res.json({ ok: true });
});

// ---------- Approve (admin - final authority) ----------
router.post('/:id/approve', requireLogin, requireRole('admin'), async (req, res) => {
  const result = await db.query('SELECT * FROM admissions WHERE id = $1', [req.params.id]);
  const row = result.rows[0];
  if (!row) return res.status(404).json({ error: 'Admission form not found' });

  // Document verification is visible to the Admin for review, but it never
  // blocks final approval. The Admin is the final admission authority.
  const docSummaryRes = await db.query(`
    SELECT COUNT(*) AS total,
      SUM(CASE WHEN verification_status IN ('verified','not_applicable') THEN 1 ELSE 0 END) AS completed
    FROM document_verification
    WHERE admission_id=$1
  `, [row.id]);

  const total = Number(docSummaryRes.rows[0]?.total || 0);
  const completed = Number(docSummaryRes.rows[0]?.completed || 0);
  const issueCount = Math.max(0, total - completed);
  const regNo = req.body.reg_no ? String(req.body.reg_no).trim() : row.reg_no;

  await db.query(`
    UPDATE admissions SET
      status='approved', reg_no=$1, remark=NULL,
      approved_by=$2, approved_at=NOW(), updated_at=NOW()
    WHERE id=$3
  `, [regNo, req.session.user.id, req.params.id]);

  const details = issueCount > 0
    ? `ADMIN FINAL AUTHORITY OVERRIDE: Admission approved with ${issueCount} document verification issue(s).${regNo ? ` Registration No: ${regNo}` : ''}`
    : (regNo ? `Registration No: ${regNo}` : 'Admission approved by Admin final authority');

  await logAction(req, issueCount > 0 ? 'ADMIN_OVERRIDE_APPROVAL' : 'ADMISSION_APPROVED', row.id, details);
  queueAdmissionEmail('ADMISSION_APPROVED', row.id);

  res.json({
    ok: true,
    message: 'Admission approved successfully',
    document_issues_overridden: issueCount
  });
});

// ---------- Reject (admin) ----------
router.post('/:id/reject', requireLogin, requireRole('admin'), async (req, res) => {
  const result = await db.query('SELECT * FROM admissions WHERE id = $1', [req.params.id]);
  const row = result.rows[0];
  if (!row) return res.status(404).json({ error: 'Not found' });

  const remark = req.body.remark ? String(req.body.remark).trim() : null;
  if (!remark) return res.status(400).json({ error: 'A remark is required when rejecting' });

  await db.query(`
    UPDATE admissions SET
      status='rejected', remark=$1, approved_by=$2, approved_at=NULL, updated_at=NOW()
    WHERE id=$3
  `, [remark, req.session.user.id, req.params.id]);

  await logAction(req, 'ADMISSION_REJECTED', row.id, remark);
  queueAdmissionEmail('ADMISSION_REJECTED', row.id, { remark });
  res.json({ ok: true });
});

module.exports = router;
