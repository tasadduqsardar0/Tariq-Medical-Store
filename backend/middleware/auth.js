const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { User } = require('../models');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

function sha256(text) {
  return crypto.createHash('sha256').update(String(text)).digest('hex');
}

function makeSalt() {
  return crypto.randomBytes(16).toString('hex');
}

function hashPassword(salt, password) {
  return sha256(`${salt}:${password}`);
}

function safeEqualHex(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function signToken(user) {
  return jwt.sign(
    { sub: String(user._id || user.id), role: user.role, username: user.username },
    JWT_SECRET,
    { expiresIn: '12h' }
  );
}

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'Authentication required.' });

    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.sub);
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Session is invalid or user is inactive.' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission for this action.' });
    }
    next();
  };
}

module.exports = {
  sha256,
  makeSalt,
  hashPassword,
  safeEqualHex,
  signToken,
  requireAuth,
  requireRole
};
