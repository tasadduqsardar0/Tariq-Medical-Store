require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const { byCollection } = require('./models');
const authRoutes = require('./routes/auth.routes');
const domainRoutes = require('./routes/domain.routes');
const collectionRoutes = require('./routes/collections.routes');

const app = express();

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'tariq-medical-store-api',
    collections: Object.keys(byCollection).sort()
  });
});

app.get('/api/health/collections', async (_req, res, next) => {
  try {
    const db = mongoose.connection.db;
    if (!db) return res.status(503).json({ ok: false, error: 'Database not connected.' });
    const existing = new Set((await db.listCollections().toArray()).map((c) => c.name));
    const report = [];
    for (const [name, Model] of Object.entries(byCollection).sort((a, b) => a[0].localeCompare(b[0]))) {
      const count = existing.has(name) ? await Model.countDocuments() : 0;
      report.push({ collection: name, model: Model.modelName, existsInMongoDB: existing.has(name), documents: count });
    }
    res.json({ ok: true, database: mongoose.connection.name, totalExpected: report.length, totalExisting: report.filter((r) => r.existsInMongoDB).length, collections: report });
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/domain', domainRoutes);
app.use('/api/collections', collectionRoutes);

// Centralized Mongoose / Express error handler
app.use((err, _req, res, _next) => {
  if (err && err.name === 'ValidationError') {
    const first = Object.values(err.errors || {})[0];
    return res.status(400).json({ error: first ? first.message : err.message });
  }
  if (err && err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'record';
    return res.status(409).json({ error: `Duplicate value for ${field}.` });
  }
  if (err && err.name === 'CastError') {
    return res.status(400).json({ error: `Invalid ID format for ${err.path || 'field'}.` });
  }
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error.' });
});

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`Tariq Medical Store API listening on http://localhost:${PORT}`);
    console.log(`Loaded ${Object.keys(byCollection).length} Mongoose collections.`);
  });
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { app, start };
