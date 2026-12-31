const crypto = require('crypto');
const { query } = require('./db');

const SECRET = process.env.JWT_SECRET;
if (!SECRET) throw new Error('JWT_SECRET is missing in .env');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), crypto.scryptSync(password, salt, 64));
}

const sign = (body) => crypto.createHmac('sha256', SECRET).update(body).digest('base64url');

function makeToken(userId) {
  const body = Buffer.from(JSON.stringify({ id: userId, exp: Date.now() + 86400000 })).toString('base64url');
  return `${body}.${sign(body)}`;
}

function readToken(token) {
  try {
    const [body, sig] = String(token).split('.');
    if (!body || !sig) return null;
    const expected = sign(body);
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

// Role is read from the database on every request, so role changes apply at once
async function requireLogin(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const data = readToken(token);
    if (!data) return res.status(401).json({ error: 'Please log in' });
    const [user] = await query('SELECT id, name, email, role FROM users WHERE id = ?', [data.id]);
    if (!user) return res.status(401).json({ error: 'Please log in' });
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}

const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

module.exports = { hashPassword, checkPassword, makeToken, requireLogin, requireAdmin, wrap };
