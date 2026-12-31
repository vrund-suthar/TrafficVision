const router = require('express').Router();
const { query, stamp } = require('../db');
const { requireLogin, requireAdmin, wrap } = require('../auth');

router.use(requireLogin, requireAdmin);

router.get('/users', wrap(async (req, res) => {
  res.json(await query('SELECT id, name, email, role, created_at FROM users ORDER BY id'));
}));

router.put('/users/:id/role', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'You cannot change your own role' });
  if (!['user', 'admin'].includes(req.body.role)) return res.status(400).json({ error: 'Invalid role' });
  await query('UPDATE users SET role = ? WHERE id = ?', [req.body.role, id]);
  res.json({ message: 'Updated' });
}));

router.delete('/users/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'You cannot delete yourself' });
  await query('DELETE FROM users WHERE id = ?', [id]);
  res.json({ message: 'Deleted' });
}));

router.post('/locations', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const lat = Number(req.body.lat), lng = Number(req.body.lng), capacity = Number(req.body.capacity);
  if (!name || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180) || !(Number.isInteger(capacity) && capacity > 0)) {
    return res.status(400).json({ error: 'Name, latitude, longitude and capacity are required' });
  }
  await query('INSERT INTO locations (name, lat, lng, capacity) VALUES (?,?,?,?)', [name, lat, lng, capacity]);
  res.status(201).json({ message: 'Added' });
}));

router.delete('/locations/:id', wrap(async (req, res) => {
  await query('DELETE FROM locations WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Deleted' });
}));

router.post('/notifications', wrap(async (req, res) => {
  const title = String(req.body.title || '').trim(), message = String(req.body.message || '').trim();
  if (!title || !message) return res.status(400).json({ error: 'Title and message are required' });
  await query('INSERT INTO notifications (title, message, level, created_at) VALUES (?,?,?,?)', [title, message, 'Info', stamp()]);
  res.status(201).json({ message: 'Sent' });
}));

router.delete('/notifications/:id', wrap(async (req, res) => {
  await query('DELETE FROM notifications WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Deleted' });
}));

module.exports = router;
