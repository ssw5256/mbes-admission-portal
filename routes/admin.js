const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/connection');
const { requireLogin, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireLogin, requireRole('admin'));

router.get('/clerks', async (req, res) => {
  const result = await db.query(`
    SELECT u.id, u.full_name, u.username, u.active, u.created_at,
           COUNT(a.id) AS forms_count
    FROM users u
    LEFT JOIN admissions a ON a.created_by = u.id
    WHERE u.role = 'clerk'
    GROUP BY u.id
    ORDER BY u.full_name, u.username
  `);
  res.json({ clerks: result.rows });
});

router.post('/clerks', async (req, res) => {
  const fullName = String(req.body.full_name || '').trim();
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!fullName || !username || !password) {
    return res.status(400).json({ error: 'Name, username and password are required' });
  }
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(username)) {
    return res.status(400).json({ error: 'Username must be 3-30 characters using letters, numbers, dot, underscore or hyphen' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  try {
    const hash = bcrypt.hashSync(password, 10);
    const result = await db.query(`
      INSERT INTO users (username, password_hash, role, full_name, active)
      VALUES ($1, $2, 'clerk', $3, true)
      RETURNING id
    `, [username, hash, fullName]);
    res.status(201).json({ id: result.rows[0].id });
  } catch (e) {
    if (String(e.message).includes('unique')) return res.status(409).json({ error: 'Username already exists' });
    throw e;
  }
});

router.post('/clerks/:id/toggle', async (req, res) => {
  const result = await db.query("SELECT * FROM users WHERE id=$1 AND role='clerk'", [req.params.id]);
  const clerk = result.rows[0];
  if (!clerk) return res.status(404).json({ error: 'Clerk not found' });
  await db.query("UPDATE users SET active=$1 WHERE id=$2", [!clerk.active, clerk.id]);
  res.json({ ok: true });
});

router.post('/clerks/:id/reset-password', async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  const result = await db.query("SELECT id FROM users WHERE id=$1 AND role='clerk'", [req.params.id]);
  const clerk = result.rows[0];
  if (!clerk) return res.status(404).json({ error: 'Clerk not found' });
  await db.query("UPDATE users SET password_hash=$1 WHERE id=$2", [bcrypt.hashSync(password, 10), clerk.id]);
  res.json({ ok: true });
});

module.exports = router;
