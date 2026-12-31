const router = require('express').Router();
const { query, stamp } = require('../db');
const { hashPassword, checkPassword, makeToken, requireLogin, wrap } = require('../auth');

router.post('/register', wrap(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!name || !email.includes('@') || password.length < 6) {
    return res.status(400).json({ error: 'Name, valid email and password (6+ characters) are required' });
  }
  const exists = await query('SELECT id FROM users WHERE email = ?', [email]);
  if (exists.length) return res.status(409).json({ error: 'Email already registered' });
  await query('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?,?,?,?,?)',
    [name, email, hashPassword(password), 'user', stamp()]);
  res.status(201).json({ message: 'Registered' });
}));

router.post('/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const [user] = await query('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !checkPassword(String(req.body.password || ''), user.password_hash)) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  res.json({ token: makeToken(user.id), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}));

router.get('/me', requireLogin, (req, res) => res.json(req.user));

module.exports = router;
