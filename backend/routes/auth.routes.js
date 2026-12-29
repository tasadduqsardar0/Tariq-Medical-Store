const crypto = require('crypto');
const express = require('express');
const { User, Setting } = require('../models');
const {
  sha256,
  makeSalt,
  hashPassword,
  safeEqualHex,
  signToken,
  requireAuth,
  requireRole
} = require('../middleware/auth');

const router = express.Router();

function makeRecoveryCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  let out = '';
  for (let i = 0; i < 12; i++) {
    out += chars[bytes[i] % chars.length];
    if (i % 4 === 3 && i < 11) out += '-';
  }
  return out;
}

function normalizeCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

async function generateRecovery() {
  const code = makeRecoveryCode();
  const salt = makeSalt();
  await Setting.findOneAndUpdate(
    { key: 'recovery' },
    { value: { salt, hash: sha256(`${salt}:${normalizeCode(code)}`) } },
    { upsert: true, new: true }
  );
  return code;
}

// Check if initial owner setup is needed
router.get('/status', async (_req, res, next) => {
  try {
    const count = await User.countDocuments();
    res.json({ hasUsers: count > 0 });
  } catch (err) {
    next(err);
  }
});

// First-run owner setup
router.post('/setup-owner', async (req, res, next) => {
  try {
    if ((await User.countDocuments()) > 0) {
      return res.status(400).json({ error: 'Setup is already done. Please log in.' });
    }
    const { name, username, password, password2 } = req.body || {};
    if (!String(name || '').trim()) return res.status(400).json({ error: 'Please enter the full name.' });
    if (!String(password || '') || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (password2 !== undefined && password !== password2) {
      return res.status(400).json({ error: 'The two passwords do not match.' });
    }

    const salt = makeSalt();
    const user = await User.create({
      name: String(name).trim(),
      username: String(username || '').trim().toLowerCase(),
      role: 'owner',
      salt,
      hash: hashPassword(salt, password),
      active: true
    });
    const recoveryCode = await generateRecovery();
    const token = signToken(user);

    res.status(201).json({ user: user.toJSON(), token, recoveryCode });
  } catch (err) {
    next(err);
  }
});

// Login
router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    const uname = String(username || '').trim().toLowerCase();
    const user = await User.findOne({ username: uname }).select('+salt +hash');
    if (!user || !user.active || !safeEqualHex(hashPassword(user.salt, String(password || '')), user.hash)) {
      return res.status(401).json({ error: 'Wrong username or password.' });
    }
    user.lastLoginAt = new Date();
    await user.save();
    const token = signToken(user);
    res.json({ user: user.toJSON(), token });
  } catch (err) {
    next(err);
  }
});

// Current authenticated user
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toJSON() });
});

// Owner password reset via recovery code
router.post('/reset-owner', async (req, res, next) => {
  try {
    const { username, code, newPassword, newPassword2 } = req.body || {};
    const user = await User.findOne({
      username: String(username || '').trim().toLowerCase(),
      role: 'owner'
    });
    const rec = await Setting.findOne({ key: 'recovery' });
    if (!user || !rec || !rec.value) {
      return res.status(400).json({ error: 'Wrong username or recovery code. Only the owner can use this endpoint.' });
    }
    const candidate = sha256(`${rec.value.salt}:${normalizeCode(code)}`);
    if (!safeEqualHex(candidate, rec.value.hash)) {
      return res.status(400).json({ error: 'Wrong username or recovery code. Only the owner can use this endpoint.' });
    }
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (newPassword2 !== undefined && newPassword !== newPassword2) {
      return res.status(400).json({ error: 'The two passwords do not match.' });
    }

    const salt = makeSalt();
    await User.findByIdAndUpdate(user._id, { salt, hash: hashPassword(salt, newPassword) });
    const recoveryCode = await generateRecovery();
    res.json({ ok: true, recoveryCode });
  } catch (err) {
    next(err);
  }
});

// Staff management (owner only)
router.get('/users', requireAuth, requireRole('owner'), async (_req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    res.json(users);
  } catch (err) {
    next(err);
  }
});

router.post('/users', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const { name, username, password, role, phone, email, salary } = req.body || {};
    if (!String(name || '').trim()) return res.status(400).json({ error: 'Please enter the full name.' });
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    const salt = makeSalt();
    const user = await User.create({
      name: String(name).trim(),
      username: String(username || '').trim().toLowerCase(),
      role: role === 'owner' ? 'owner' : 'staff',
      salt,
      hash: hashPassword(salt, password),
      phone: phone || '',
      email: email || '',
      salary: Number(salary) || 0,
      active: true
    });
    res.status(201).json(user.toJSON());
  } catch (err) {
    next(err);
  }
});

module.exports = router;
