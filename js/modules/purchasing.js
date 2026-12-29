/* purchasing.js - shared helpers for the Purchasing pages (Suppliers, Purchase Orders, Goods Received, Purchase Return).
   Collections used by Purchasing:
     suppliers           { name, company, phone, address, city, notes, active }
     supplierPayments    { supplierId, amount, method, paidOn, note, userId }            money we paid to a supplier
     purchaseOrders      { poNo, supplierId, orderDate, expectedDate, status, note, total, userId }
     purchaseOrderItems  { poId, medicineId, packs, unitCost, receivedPacks }
     goodsReceived       { grnNo, supplierId, poId, billNo, receivedOn, total, note, userId }
     goodsReceivedItems  { grnId, poItemId, medicineId, batchId, batchNo, expiry, packs, unitCost, lineTotal }
     purchaseReturns     { returnNo, supplierId, grnId, returnDate, reason, note, total, userId }
     purchaseReturnItems { purchaseReturnId, medicineId, batchId, qtyUnits, unitCost, lineTotal }
   PO status: draft -> ordered -> partial -> received, or cancelled.
   What we owe a supplier = goods received - payments made - purchase returns.
   Needs storage.js and utils.js loaded first (and stock.js for receiveGoods / completeReturn). */
(function (w) {
  var P = {};
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  // { supplierId: { bought, paid, returned, owed } } for every supplier that has any activity
  P.balances = async function () {
    var out = {};
    function add(id, key, v) {
      if (!id) return;
      if (!out[id]) out[id] = { bought: 0, paid: 0, returned: 0, owed: 0 };
      out[id][key] += Number(v) || 0;
    }
    (await DB.all('goodsReceived')).forEach(function (g) { add(g.supplierId, 'bought', g.total); });
    (await DB.all('supplierPayments')).forEach(function (p) { add(p.supplierId, 'paid', p.amount); });
    (await DB.all('purchaseReturns')).forEach(function (r) { add(r.supplierId, 'returned', r.total); });
    Object.keys(out).forEach(function (id) {
      var b = out[id]; b.bought = r2(b.bought); b.paid = r2(b.paid); b.returned = r2(b.returned);
      b.owed = r2(b.bought - b.paid - b.returned);
    });
    return out;
  };
  P.balanceOf = async function (supplierId) {
    return (await P.balances())[supplierId] || { bought: 0, paid: 0, returned: 0, owed: 0 };
  };

  // Small coloured label for a purchase order status
  var STATUS = { draft: ['Draft', ''], ordered: ['Ordered', 'soon'], partial: ['Partly received', 'soon'], received: ['Received', ''], cancelled: ['Cancelled', 'expired'] };
  P.statusLabel = function (s) { return (STATUS[s] || [s, ''])[0]; };
  P.statusChip = function (s) { var x = STATUS[s] || [s, '']; return '<span class="chip ' + x[1] + '">' + Utils.esc(x[0]) + '</span>'; };

  // Price per pack we paid last time for a medicine ('' when unknown). batches = DB.all('batches')
  P.lastCost = function (medicineId, batches) {
    var list = batches.filter(function (b) { return b.medicineId === medicineId && b.purchasePrice !== null && b.purchasePrice !== undefined && b.purchasePrice !== ''; })
      .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    return list.length ? list[0].purchasePrice : '';
  };

  // Opens a clean printable sheet for PO / GRN / Purchase Return
  P.printDoc = function (title, bodyHtml) {
    var win = window.open('', '_blank');
    if (!win) {
      if (w.UI) UI.toast('The print window was blocked. Please allow pop-ups for this site.', true);
      return;
    }
    win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + Utils.esc(title) + '</title><style>' +
      'body{font:14px Arial,sans-serif;color:#000;margin:24px}h1{margin:0;font-size:22px}h2{margin:18px 0 6px;font-size:16px}p{margin:2px 0}' +
      'table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #444;padding:6px 8px;text-align:left}.r{text-align:right}' +
      '.sign{display:flex;justify-content:space-between;margin-top:60px}.sign div{border-top:1px solid #000;padding-top:4px;width:200px;text-align:center}</style><\/head><body>' +
      '<h1>Tariq Medical Store</h1><p>Main Bazaar, Hujra Shah Muqeem</p>' + bodyHtml +
      '<div class="sign"><div>Prepared by</div><div>Supplier signature</div></div><\/body><\/html>');
    win.document.close(); win.focus(); setTimeout(function () { win.print(); }, 250);
  };

  // ---------------- Goods Received (GRN)
  // o: { supplierId, poId, billNo, receivedOn, note, userId, items: [{ poItemId, medicineId, batchNo, expiry, packs, unitCost }] }
  P.receiveGoods = async function (o) {
    var sup = await DB.get('suppliers', o.supplierId);
    if (!sup) throw new Error('Please select a supplier.');
    if (!o.receivedOn) throw new Error('Please choose the received date.');
    if (o.receivedOn > Utils.today()) throw new Error('Received date cannot be in the future.');
    var rows = o.items || [];
    if (!rows.length) throw new Error('Please add at least one medicine.');

    var po = null, poItems = [], poById = {};
    if (o.poId) {
      po = await DB.get('purchaseOrders', o.poId);
      if (!po) throw new Error('The selected purchase order was not found.');
      if (po.status !== 'ordered' && po.status !== 'partial') throw new Error('Only ordered or partly received purchase orders can be received.');
      if (po.supplierId !== sup.id) throw new Error('The supplier does not match the selected purchase order.');
      poItems = await DB.find('purchaseOrderItems', function (x) { return x.poId === po.id; });
      poItems.forEach(function (i) { poById[i.id] = i; });
    }

    var meds = await DB.all('medicines'), medById = {};
    meds.forEach(function (m) { medById[m.id] = m; });
    var batches = await DB.all('batches');

    var prepared = [], total = 0, i;
    for (i = 0; i < rows.length; i++) {
      var r = rows[i], m = medById[r.medicineId];
      if (!m) throw new Error('A selected medicine was not found.');
      var packs = Number(r.packs), cost = Number(r.unitCost);
      if (!Number.isInteger(packs) || packs < 1) throw new Error('Packs received must be a whole number (1 or more) for ' + m.name + '.');
      if (r.unitCost === '' || r.unitCost === null || r.unitCost === undefined || !(cost >= 0)) throw new Error('Please enter a valid cost per pack for ' + m.name + '.');
      var days = Utils.daysUntil(r.expiry);
      if (days === null) throw new Error('Please enter a valid expiry date for ' + m.name + '.');
      if (days < 0) throw new Error(m.name + ': cannot receive an already expired batch.');
      if (r.poItemId) {
        var pi = poById[r.poItemId];
        if (!pi) throw new Error('Purchase order item not found for ' + m.name + '.');
        var rem = Math.max(0, pi.packs - (pi.receivedPacks || 0));
        if (packs > rem) throw new Error(m.name + ': only ' + rem + ' packs remaining on this purchase order.');
      }
      var lt = r2(packs * cost);
      total = r2(total + lt);
      prepared.push({
        poItemId: r.poItemId || null, med: m, batchNo: String(r.batchNo || '').trim(),
        expiry: r.expiry, packs: packs, unitCost: r2(cost), lineTotal: lt,
        units: packs * Stock.unitsPerPack(m)
      });
    }

    var grn = await DB.add('goodsReceived', {
      grnNo: await DB.nextNumber('grn'), supplierId: sup.id, poId: po ? po.id : null,
      billNo: String(o.billNo || '').trim(), receivedOn: o.receivedOn, total: total,
      note: String(o.note || '').trim(), userId: o.userId || ''
    });

    var grnItems = [];
    for (i = 0; i < prepared.length; i++) {
      var p = prepared[i], existing = null;
      if (p.batchNo) {
        var bn = p.batchNo.toLowerCase();
        existing = batches.filter(function (b) {
          return b.medicineId === p.med.id && String(b.batchNo || '').trim().toLowerCase() === bn && b.expiry === p.expiry;
        })[0] || null;
      }
      var batchId;
      if (existing) {
        var nextQty = Math.floor(Number(existing.qty) || 0) + p.units;
        var updated = await DB.update('batches', existing.id, { qty: nextQty, purchasePrice: p.unitCost });
        batches[batches.indexOf(existing)] = updated;
        batchId = updated.id;
      } else {
        var nb = await DB.add('batches', { medicineId: p.med.id, batchNo: p.batchNo, expiry: p.expiry, qty: p.units, purchasePrice: p.unitCost });
        batches.push(nb);
        batchId = nb.id;
      }
      await Stock.record({ batchId: batchId, medicineId: p.med.id, type: 'purchase', qty: p.units, refTable: 'goodsReceived', refId: grn.id, userId: o.userId });
      grnItems.push({
        grnId: grn.id, poItemId: p.poItemId, medicineId: p.med.id, batchId: batchId,
        batchNo: p.batchNo, expiry: p.expiry, packs: p.packs, unitCost: p.unitCost, lineTotal: p.lineTotal
      });
      if (p.poItemId) {
        var poi = poById[p.poItemId];
        poi.receivedPacks = (poi.receivedPacks || 0) + p.packs;
        await DB.update('purchaseOrderItems', poi.id, { receivedPacks: poi.receivedPacks });
      }
    }
    await DB.addMany('goodsReceivedItems', grnItems);

    if (po) {
      var allDone = poItems.every(function (x) { return (x.receivedPacks || 0) >= x.packs; });
      await DB.update('purchaseOrders', po.id, { status: allDone ? 'received' : 'partial' });
    }
    return grn;
  };

  // ---------------- Purchase Return
  // o: { supplierId, grnId, returnDate, reason, note, userId, items: [{ medicineId, batchId, qtyUnits, unitCost }] }
  P.completeReturn = async function (o) {
    var sup = await DB.get('suppliers', o.supplierId);
    if (!sup) throw new Error('Please select a supplier.');
    if (!o.returnDate) throw new Error('Please choose the return date.');
    if (o.returnDate > Utils.today()) throw new Error('Return date cannot be in the future.');
    var reason = String(o.reason || '').trim();
    if (reason.length < 3) throw new Error('Please write the reason for the return.');
    var rows = o.items || [];
    if (!rows.length) throw new Error('Please add at least one batch to return.');

    var meds = await DB.all('medicines'), medById = {};
    meds.forEach(function (m) { medById[m.id] = m; });
    var batches = await DB.all('batches'), batchById = {};
    batches.forEach(function (b) { batchById[b.id] = b; });

    var needByBatch = {}, prepared = [], total = 0, i;
    for (i = 0; i < rows.length; i++) {
      var r = rows[i], b = batchById[r.batchId];
      if (!b) throw new Error('A selected batch was not found.');
      var m = medById[b.medicineId];
      if (!m) throw new Error('Medicine for batch ' + (b.batchNo || '-') + ' was not found.');
      var units = Number(r.qtyUnits), cost = Number(r.unitCost);
      if (!Number.isInteger(units) || units < 1) throw new Error('Return quantity must be at least 1 unit for ' + m.name + '.');
      if (r.unitCost === '' || r.unitCost === null || r.unitCost === undefined || !(cost >= 0)) throw new Error('Please enter a valid cost per pack for ' + m.name + '.');
      needByBatch[b.id] = (needByBatch[b.id] || 0) + units;
      var avail = Math.floor(Number(b.qty) || 0);
      if (needByBatch[b.id] > avail) throw new Error(m.name + ' (Batch ' + (b.batchNo || '-') + '): only ' + Utils.stockText(avail, m) + ' in stock.');
      var lt = r2(cost / Stock.unitsPerPack(m) * units);
      total = r2(total + lt);
      prepared.push({ med: m, batch: b, units: units, unitCost: r2(cost), lineTotal: lt });
    }

    var ret = await DB.add('purchaseReturns', {
      returnNo: await DB.nextNumber('purchaseReturn'), supplierId: sup.id, grnId: o.grnId || null,
      returnDate: o.returnDate, reason: reason, note: String(o.note || '').trim(),
      total: total, userId: o.userId || ''
    });

    await DB.addMany('purchaseReturnItems', prepared.map(function (p) {
      return {
        purchaseReturnId: ret.id, medicineId: p.med.id, batchId: p.batch.id,
        qtyUnits: p.units, unitCost: p.unitCost, lineTotal: p.lineTotal
      };
    }));

    var bIds = Object.keys(needByBatch);
    for (i = 0; i < bIds.length; i++) {
      var bt = batchById[bIds[i]];
      await DB.update('batches', bt.id, { qty: Math.floor(Number(bt.qty) || 0) - needByBatch[bt.id] });
    }
    for (i = 0; i < prepared.length; i++) {
      var pr = prepared[i];
      await Stock.record({ batchId: pr.batch.id, medicineId: pr.med.id, type: 'purchase_return', qty: -pr.units, refTable: 'purchaseReturns', refId: ret.id, userId: o.userId });
    }
    return ret;
  };

  P.r2 = r2;
  w.Purchasing = P;
})(window);
