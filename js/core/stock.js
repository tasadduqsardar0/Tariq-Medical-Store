/* stock.js - the ONE place where stock rules live (used by Dashboard, Notifications and Inventory pages).
   Stock is saved in the SMALLEST unit (e.g. tablets) inside batches. A medicine has unitsPerPack (1 strip = 10 tablets).
   Expired batches are not sellable. minStock is counted in PACKS. */
(function (w) {
  var Stock = {
    unitsPerPack: function (m) { return Math.max(1, Math.floor(Number(m && m.unitsPerPack) || 1)); },
    minPacks: function (m) { var v = m && m.minStock; return (v === undefined || v === null || v === '') ? 10 : Number(v); },
    // byMed[id] = { sellable, expired, total, near, batches[] } (all in smallest units); rows = one entry per batch that still has stock
    analyze: function (meds, batches, nearDays) {
      var by = {}, byId = {}, rows = [];
      meds.forEach(function (m) { byId[m.id] = m; by[m.id] = { sellable: 0, expired: 0, total: 0, near: 0, batches: [] }; });
      batches.forEach(function (b) {
        var q = Math.max(0, Math.floor(Number(b.qty) || 0)), rec = by[b.medicineId];
        if (rec) rec.batches.push(b);
        if (q <= 0) return;
        var d = Utils.daysUntil(b.expiry), expired = d !== null && d < 0, near = !expired && d !== null && d <= nearDays;
        if (rec) { rec.total += q; if (expired) rec.expired += q; else { rec.sellable += q; if (near) rec.near += q; } }
        rows.push({ batch: b, med: byId[b.medicineId] || null, qty: q, days: d, expired: expired, near: near });
      });
      return { byMed: by, rows: rows };
    },
    // out = nothing sellable, low = sellable packs <= minimum (includes out), near/expired = some stock is in that state
    flags: function (m, rec) {
      return { out: rec.sellable <= 0, low: rec.sellable / this.unitsPerPack(m) <= this.minPacks(m), near: rec.near > 0, expired: rec.expired > 0 };
    }
  };
  // ---- Stock ledger and adjustments (need storage.js) ----
  // Writes one row in the stock ledger. type: opening, purchase, sale, sale_return, purchase_return, adjustment, disposal, audit
  Stock.record = function (o) {
    return DB.add('stockMovements', { batchId: o.batchId, medicineId: o.medicineId, movementType: o.type, qtyChangeUnits: o.qty,
      referenceTable: o.refTable || '', referenceId: o.refId || '', userId: o.userId || '', createdAt: o.createdAt, demo: o.demo });
  };
  // Sets a batch to a new quantity (smallest units) and records why. type: correction, damage or disposal
  Stock.adjust = async function (o) {
    var before = Math.max(0, Math.floor(Number(o.batch.qty) || 0)), after = o.newQty, delta = after - before;
    if (delta === 0) throw new Error('The new quantity is the same as the current quantity.');
    await DB.update('batches', o.batch.id, { qty: after });
    var adj = await DB.add('stockAdjustments', { batchId: o.batch.id, medicineId: o.batch.medicineId, adjustmentType: o.type,
      qtyChangeUnits: delta, qtyBefore: before, qtyAfter: after, reason: o.reason, userId: o.userId });
    await Stock.record({ batchId: o.batch.id, medicineId: o.batch.medicineId, type: o.movementType || (o.type === 'disposal' ? 'disposal' : 'adjustment'),
      qty: delta, refTable: 'stockAdjustments', refId: adj.id, userId: o.userId });
    return adj;
  };
  // Cost of some units of a batch (purchase price is per pack); null when the price is unknown
  Stock.costOf = function (batch, med, units) {
    if (!batch || batch.purchasePrice === null || batch.purchasePrice === undefined || batch.purchasePrice === '') return null;
    return Math.round(Number(batch.purchasePrice) / Stock.unitsPerPack(med) * units * 100) / 100;
  };
  // ---- Substitutes: same salt (combination salts match in any order), strength compared without spaces ----
  Stock.saltKey = function (m) {
    return String((m && m.generic) || '').toLowerCase().split('+').map(function (s) { return s.replace(/\s+/g, ' ').trim(); })
      .filter(Boolean).sort().join('+');
  };
  Stock.strengthKey = function (m) { return String((m && m.strength) || '').toLowerCase().replace(/\s+/g, ''); };
  w.Stock = Stock;
})(window);
