const express = require('express');
const { byCollection, Counter, Setting, NUMBER_DEFAULTS } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

const OWNER_ONLY_WRITE_COLLECTIONS = new Set([
  'users',
  'suppliers',
  'supplierPayments',
  'purchaseOrders',
  'purchaseOrderItems',
  'goodsReceived',
  'goodsReceivedItems',
  'purchaseReturns',
  'purchaseReturnItems',
  'cashRegisters',
  'cashEntries',
  'expenses'
]);

// Atomic auto-numbering matching DB.nextNumber(type)
router.post('/counters/:type/next', requireAuth, async (req, res, next) => {
  try {
    const { type } = req.params;
    const def = NUMBER_DEFAULTS[type];
    if (!def) return res.status(400).json({ error: `Unknown counter type: ${type}` });

    let doc = await Counter.findOneAndUpdate(
      { type },
      { $inc: { seq: 1 } },
      { new: true }
    );
    if (!doc) {
      doc = await Counter.create({ type, prefix: def[0], seq: def[1] + 1 });
      return res.json({ value: `${def[0]}${def[1]}` });
    }
    res.json({ value: `${doc.prefix}${doc.seq - 1}` });
  } catch (err) {
    next(err);
  }
});

router.delete('/counters/:type', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    await Counter.deleteOne({ type: req.params.type });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Settings endpoints matching DB.getSetting / DB.setSetting
router.get('/settings/:key', requireAuth, async (req, res, next) => {
  try {
    if (req.params.key === 'recovery') return res.status(403).json({ error: 'Forbidden.' });
    const s = await Setting.findOne({ key: req.params.key });
    res.json({ key: req.params.key, value: s ? s.value : null });
  } catch (err) {
    next(err);
  }
});

router.put('/settings/:key', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    if (req.params.key === 'recovery') return res.status(403).json({ error: 'Forbidden.' });
    const doc = await Setting.findOneAndUpdate(
      { key: req.params.key },
      { value: req.body ? req.body.value : null },
      { upsert: true, new: true }
    );
    res.json(doc);
  } catch (err) {
    next(err);
  }
});

// Full JSON backup export (owner only)
router.get('/backup/export', requireAuth, requireRole('owner'), async (_req, res, next) => {
  try {
    const data = {};
    const entries = Object.entries(byCollection);
    for (const [name, Model] of entries) {
      if (name === 'counters' || name === 'settings') continue;
      data[name] = await Model.find().lean();
    }
    res.json({
      app: 'tariq-medical-store',
      version: 1,
      exportedAt: new Date().toISOString(),
      data
    });
  } catch (err) {
    next(err);
  }
});

// Middleware to resolve collection model and enforce role guards
function resolveCollection(req, res, next) {
  const name = req.params.name;
  const Model = byCollection[name];
  if (!Model) return res.status(404).json({ error: `Unknown collection: ${name}` });
  if (name === 'settings' || name === 'counters') {
    return res.status(403).json({ error: `Use dedicated endpoints for ${name}.` });
  }
  req.collectionName = name;
  req.Model = Model;
  next();
}

function guardWrite(req, res, next) {
  if (OWNER_ONLY_WRITE_COLLECTIONS.has(req.collectionName) && req.user.role !== 'owner') {
    return res.status(403).json({ error: 'Owner role required for this collection.' });
  }
  next();
}

// List / query records (supports ?q=text&fields=a,b and exact field filters)
router.get('/:name', requireAuth, resolveCollection, async (req, res, next) => {
  try {
    const { q, fields, limit, sort, ...exactFilters } = req.query;
    const filter = {};
    Object.entries(exactFilters).forEach(([k, v]) => {
      if (v === 'true') filter[k] = true;
      else if (v === 'false') filter[k] = false;
      else if (v !== '') filter[k] = v;
    });
    if (q && fields) {
      const escaped = String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = String(fields)
        .split(',')
        .map((f) => ({ [f.trim()]: regex }));
    }
    let query = req.Model.find(filter);
    if (sort) query = query.sort(sort);
    if (limit) query = query.limit(Math.min(500, Math.max(1, Number(limit) || 100)));
    const docs = await query;
    res.json(docs);
  } catch (err) {
    next(err);
  }
});

// Get one record
router.get('/:name/:id', requireAuth, resolveCollection, async (req, res, next) => {
  try {
    const doc = await req.Model.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Record not found.' });
    res.json(doc);
  } catch (err) {
    next(err);
  }
});

// Create one record
router.post('/:name', requireAuth, resolveCollection, guardWrite, async (req, res, next) => {
  try {
    if (req.collectionName === 'users') {
      return res.status(400).json({ error: 'Use /api/auth/users to create users.' });
    }
    const doc = await req.Model.create(req.body || {});
    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
});

// Bulk insert (DB.addMany)
router.post('/:name/many', requireAuth, resolveCollection, guardWrite, async (req, res, next) => {
  try {
    if (req.collectionName === 'users') {
      return res.status(400).json({ error: 'Bulk user creation is not permitted.' });
    }
    const items = Array.isArray(req.body && req.body.items) ? req.body.items : [];
    const docs = await req.Model.insertMany(items);
    res.status(201).json(docs);
  } catch (err) {
    next(err);
  }
});

// Update one record
router.patch('/:name/:id', requireAuth, resolveCollection, guardWrite, async (req, res, next) => {
  try {
    const patch = { ...(req.body || {}) };
    if (req.collectionName === 'users') {
      delete patch.salt;
      delete patch.hash;
    }
    const doc = await req.Model.findByIdAndUpdate(req.params.id, patch, {
      new: true,
      runValidators: true
    });
    if (!doc) return res.status(404).json({ error: 'Record not found.' });
    res.json(doc);
  } catch (err) {
    next(err);
  }
});

// Delete one record
router.delete('/:name/:id', requireAuth, resolveCollection, guardWrite, async (req, res, next) => {
  try {
    const doc = await req.Model.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Record not found.' });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
