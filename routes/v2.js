const express = require('express');
const db = require('../db/connection');
const { requireLogin, requireRole } = require('../middleware/auth');
const { queueAdmissionEmail } = require('../services/notifications');

const router = express.Router();

async function logAction(req, action, admissionId = null, details = null) {
  try {
    await db.query(`INSERT INTO audit_logs (user_id, username, action, admission_id, details)
                VALUES ($1, $2, $3, $4, $5)`,
      [req.session.user.id, req.session.user.username, action, admissionId, details]);
  } catch (_) {}
}

router.get('/dashboard', requireLogin, requireRole('admin'), async (req, res) => {
  const result = await db.query('SELECT * FROM admissions');
  const forms = result.rows;
  const capTypes = ['CAP-I','CAP-II','CAP-III','CAP-IV','Against CAP','Institute Level'];
  const capStats = Object.fromEntries(capTypes.map(t => [t, forms.filter(f => f.admission_type === t).length]));

  const academicYearsResult = await db.query(`
    SELECT academic_year, COUNT(*) as count FROM admissions
    GROUP BY academic_year ORDER BY academic_year DESC
  `);
  const academicYears = academicYearsResult.rows;

  const seatsResult = await db.query(`
    SELECT s.*,
      (SELECT COUNT(*) FROM admissions a
       WHERE a.academic_year=s.academic_year
       AND a.admission_category=s.admission_category
       AND TRIM(LOWER(a.course))=TRIM(LOWER(s.course))
       AND a.status='approved') as admitted
    FROM seat_intake s
    ORDER BY s.academic_year DESC, s.course
  `);
  const seats = seatsResult.rows.map(s => ({...s, vacant: Math.max(0, s.intake - s.admitted)}));

  res.json({ capStats, academicYears, seats });
});

router.get('/documents/:admissionId', requireLogin, async (req, res) => {
  const result = await db.query('SELECT * FROM admissions WHERE id=$1', [req.params.admissionId]);
  const admission = result.rows[0];
  if (!admission) return res.status(404).json({error:'Admission not found'});
  if (req.session.user.role !== 'admin' && admission.created_by !== req.session.user.id) {
    return res.status(403).json({error:'Not authorized'});
  }
  const docsResult = await db.query(`
    SELECT document_name, verification_status, remark, updated_at
    FROM document_verification WHERE admission_id=$1 ORDER BY id
  `, [req.params.admissionId]);
  res.json({documents: docsResult.rows});
});

// Clerk verifies all documents while filling the admission form.
// One request saves the complete checklist; there is no per-document Save button.
router.put('/documents/:admissionId', requireLogin, requireRole('clerk'), async (req, res) => {
  const admResult = await db.query('SELECT * FROM admissions WHERE id=$1', [req.params.admissionId]);
  const admission = admResult.rows[0];
  if (!admission) return res.status(404).json({error:'Admission not found'});
  if (admission.created_by !== req.session.user.id) return res.status(403).json({error:'Not authorized'});
  if (admission.status === 'approved') return res.status(400).json({error:'Approved admission is locked'});

  const documents = Array.isArray(req.body.documents) ? req.body.documents : [];
  if (!documents.length) return res.status(400).json({error:'Document verification list is empty'});

  const allowed = ['verified','pending','missing','not_applicable'];
  
  try {
    await db.query('BEGIN');
    
    for (const item of documents) {
      const name = String(item.document_name || '').trim();
      const status = String(item.status || 'pending').trim();
      const remark = String(item.remark || '').trim() || null;
      if (!name || !allowed.includes(status)) throw new Error('Invalid document verification data');
      
      await db.query(`
        INSERT INTO document_verification
          (admission_id, document_name, verification_status, remark, verified_by, updated_at)
        VALUES ($1, $2, $3, $4, $5, NOW())
        ON CONFLICT(admission_id, document_name) DO UPDATE SET
          verification_status=excluded.verification_status,
          remark=excluded.remark,
          verified_by=excluded.verified_by,
          updated_at=NOW()
      `, [admission.id, name, status, remark, req.session.user.id]);
    }
    
    await db.query('COMMIT');
  } catch (e) {
    await db.query('ROLLBACK');
    return res.status(400).json({error:e.message});
  }

  const attentionDocs = documents.filter(d => ['missing','pending'].includes(d.status)).map(d => d.document_name);
  await logAction(req, 'DOCUMENT_VERIFICATION_SAVED', admission.id,
    `${documents.filter(d => d.status === 'verified').length}/${documents.length} verified`);

  if (attentionDocs.length) queueAdmissionEmail('DOCUMENTS_PENDING', admission.id, { documents: attentionDocs });
  res.json({ok:true});
});

router.post('/seats', requireLogin, requireRole('admin'), async (req, res) => {
  const academicYear = String(req.body.academic_year || '').trim();
  const category = String(req.body.admission_category || '').trim();
  const course = String(req.body.course || '').trim();
  const intake = Number(req.body.intake);
  if (!/^\d{4}-\d{2}$/.test(academicYear) || !category || !course || !Number.isInteger(intake) || intake < 0) {
    return res.status(400).json({error:'Enter valid academic year, portal, course and intake'});
  }
  await db.query(`
    INSERT INTO seat_intake (academic_year, admission_category, course, intake)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT(academic_year, admission_category, course)
    DO UPDATE SET intake=excluded.intake
  `, [academicYear, category, course, intake]);
  await logAction(req, 'SEAT_INTAKE_UPDATED', null, `${academicYear} | ${category} | ${course} | ${intake}`);
  res.json({ok:true});
});

// ===============================
// Get Departments / Courses
// ===============================
router.get('/courses', requireLogin, requireRole('admin'), async (req, res) => {
    try {

        const result = await db.query(`
            SELECT DISTINCT course
            FROM admissions
            WHERE course IS NOT NULL
              AND course <> ''
            ORDER BY course
        `);

        res.json({
            courses: result.rows
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            error: 'Unable to load courses.'
        });

    }
});

router.get('/audit', requireLogin, requireRole('admin'), async (req, res) => {
  const result = await db.query(`
    SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 200
  `);
  res.json({logs: result.rows});
});

module.exports = router;
