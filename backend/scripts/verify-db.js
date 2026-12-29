require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const { byCollection, Counter, NUMBER_DEFAULTS } = require('../models');

async function main() {
  const conn = await connectDB();
  const db = conn.db;

  const existingBefore = new Set(
    (await db.listCollections().toArray()).map((c) => c.name)
  );

  // Ensure all 36 collections physically exist in MongoDB and indexes are synced
  const entries = Object.entries(byCollection).sort((a, b) => a[0].localeCompare(b[0]));
  for (const [colName, Model] of entries) {
    if (!existingBefore.has(colName)) {
      await db.createCollection(colName);
    }
    await Model.createIndexes();
  }

  // Ensure default number counters exist (without overwriting existing sequences)
  for (const [type, [prefix, start]] of Object.entries(NUMBER_DEFAULTS)) {
    await Counter.updateOne(
      { type },
      { $setOnInsert: { type, prefix, seq: start } },
      { upsert: true }
    );
  }

  const existingAfter = new Set(
    (await db.listCollections().toArray()).map((c) => c.name)
  );

  console.log('\nMongoDB Database:', conn.name);
  console.log('Host:', conn.host);
  console.log('Total Mongoose collections:', entries.length);
  console.log('-------------------------------------------------------------------');

  let okCount = 0;
  for (const [colName, Model] of entries) {
    const exists = existingAfter.has(colName);
    const docs = await Model.countDocuments();
    const idxs = await db.collection(colName).indexes();
    if (exists) okCount++;
    console.log(
      `${exists ? '[OK]' : '[MISSING]'} ${colName.padEnd(22)} | Model: ${Model.modelName.padEnd(20)} | Docs: ${String(docs).padStart(4)} | Indexes: ${idxs.length}`
    );
  }

  console.log('-------------------------------------------------------------------');
  console.log(`Verified ${okCount}/${entries.length} collections physically exist in MongoDB Atlas.\n`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('verify-db failed:', err);
  process.exit(1);
});
