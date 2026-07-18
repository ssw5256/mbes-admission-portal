const express = require('express');
const db = require('../db/connection');
const { requireLogin, requireRole } = require('../middleware/auth');
const { sendAdmissionEmail, smtpConfigured } = require('../services/notifications');

const router = express.Router();
router.use(requireLogin, requireRole('admin'));

router.get('/', async (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit || 200)));
  const result = await db.query(`
    SELECT * FROM notification_history ORDER BY created_at DESC, id DESC LIMIT $1
  `, [limit]);
  res.json({ notifications: result.rows, smtp_configured: smtpConfigured() });
});

router.post('/:id/resend', async (req, res) => {
  const result = await db.query('SELECT * FROM notification_history WHERE id=$1', [req.params.id]);
  const row = result.rows[0];
  if (!row) return res.status(404).json({ error:'Notification not found' });

  let payload = {};
  try { payload = JSON.parse(row.payload_json || '{}'); } catch (_) {}
  try {
    const result = await sendAdmissionEmail(row.event_type, row.admission_id, payload.extra || {}, { resend:true });
    if (!result.ok) return res.status(502).json({ error: result.error, history_id: result.historyId });
    res.json({ ok:true, history_id:result.historyId });
  } catch (e) {
    res.status(500).json({ error:e.message || 'Email resend failed' });
  }
});

module.exports = router;
