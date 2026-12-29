/* prescriptions.js - shared rules for Prescriptions and Controlled Drugs Register.
   Collections used:
     prescriptions       { rxNo, customerId, patientName, patientAge, patientGender, patientPhone, patientCnic,
                           doctorName, doctorPmdc, clinicName, rxDate, validUntil, diagnosis, notes,
                           refillsAllowed, refillsUsed, status, lastDispensedAt, saleIds[], userId }
     prescriptionItems   { prescriptionId, medicineId, medicineName, dosage, frequency, duration,
                           soldAs, qty, qtyUnits, dispensedUnits, instructions }
     controlledDrugLogs  { entryDate, medicineId, medicineName, batchId, batchNo, soldAs, qty, qtyUnits,
                           prescriptionId, rxNo, saleId, invoice, patientName, patientCnic, patientPhone,
                           patientAddress, doctorName, doctorPmdc, entryType, notes, userId }
   Prescription status: pending -> partial -> dispensed, or cancelled.
   Needs storage.js, utils.js, stock.js loaded first. */
(function (w) {
  var Rx = {};
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  Rx.r2 = r2;

  var STATUS = {
    pending: ['Pending', 'soon'],
    partial: ['Partly dispensed', 'soon'],
    dispensed: ['Dispensed', ''],
    cancelled: ['Cancelled', 'expired']
  };
  Rx.statusLabel = function (s) { return (STATUS[s] || [s, ''])[0]; };
  Rx.statusChip = function (s) {
    var x = STATUS[s] || [s, ''];
    return '<span class="chip ' + x[1] + '">' + Utils.esc(x[0]) + '</span>';
  };

  Rx.isExpired = function (rx) {
    if (!rx || !rx.validUntil) return false;
    var d = Utils.daysUntil(rx.validUntil);
    return d !== null && d < 0;
  };

  Rx.remainingRefills = function (rx) {
    return Math.max(0, (Number(rx && rx.refillsAllowed) || 0) - (Number(rx && rx.refillsUsed) || 0));
  };

  // Remaining smallest units on a prescription item
  Rx.remainingUnits = function (item) {
    return Math.max(0, (Number(item.qtyUnits) || 0) - (Number(item.dispensedUnits) || 0));
  };

  // Formats quantity for a prescription item (with or without a linked inventory medicine)
  Rx.itemQtyText = function (item, med) {
    var q = Number(item.qty) || 0;
    if (med) {
      if (item.soldAs === 'loose') return q + ' ' + Utils.plural(med.looseLabel || 'Unit', q);
      return q + ' ' + Utils.plural(med.packLabel || 'Pack', q);
    }
    return q + ' ' + (item.soldAs === 'loose' ? Utils.plural('Unit', q) : Utils.plural('Pack', q));
  };

  // Builds a clean printable prescription summary or controlled register sheet
  Rx.printDoc = function (title, bodyHtml, footerNote) {
    var win = window.open('', '_blank');
    if (!win) {
      if (w.UI) UI.toast('The print window was blocked. Please allow pop-ups for this site.', true);
      return;
    }
    win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + Utils.esc(title) + '</title><style>' +
      'body{font:13px Arial,sans-serif;color:#111;margin:24px}h1{margin:0;font-size:20px}h2{margin:16px 0 6px;font-size:15px}p{margin:2px 0}' +
      '.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;margin:12px 0;padding:10px;border:1px solid #cbd5e1;border-radius:6px}' +
      'table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #475569;padding:6px 8px;text-align:left;vertical-align:top}.r{text-align:right}' +
      '.sign{display:flex;justify-content:space-between;margin-top:48px}.sign div{border-top:1px solid #111;padding-top:4px;width:200px;text-align:center}' +
      '.foot{margin-top:18px;font-size:12px;color:#475569}@media print{body{margin:12px}}</style><\/head><body>' +
      '<h1>Tariq Medical Store</h1><p>Main Bazaar, Hujra Shah Muqeem</p>' + bodyHtml +
      (footerNote ? '<p class="foot">' + Utils.esc(footerNote) + '</p>' : '') +
      '<div class="sign"><div>Pharmacist / Staff</div><div>Patient / Receiver</div></div><\/body><\/html>');
    win.document.close(); win.focus(); setTimeout(function () { win.print(); }, 250);
  };

  // Saves a new prescription or updates an existing pending prescription
  // o: { id?, customerId, patientName, patientAge, patientGender, patientPhone, patientCnic,
  //      doctorName, doctorPmdc, clinicName, rxDate, validUntil, diagnosis, notes, refillsAllowed, userId,
  //      items: [{ medicineId, medicineName, dosage, frequency, duration, soldAs, qty, instructions }] }
  Rx.savePrescription = async function (o) {
    var patientName = String(o.patientName || '').trim();
    var doctorName = String(o.doctorName || '').trim();
    if (!patientName) throw new Error('Patient name is required.');
    if (!doctorName) throw new Error('Doctor name is required.');
    var rxDate = o.rxDate || Utils.today();
    if (o.validUntil && o.validUntil < rxDate) throw new Error('Valid until date cannot be before the prescription date.');
    var refills = Number(o.refillsAllowed === '' || o.refillsAllowed === undefined ? 0 : o.refillsAllowed);
    if (!Number.isInteger(refills) || refills < 0) throw new Error('Refills allowed must be a whole number (0 or more).');

    var rows = o.items || [];
    if (!rows.length) throw new Error('Please add at least one prescribed medicine.');

    var meds = await DB.all('medicines'), medById = {};
    meds.forEach(function (m) { medById[m.id] = m; });

    var prepared = [], i;
    for (i = 0; i < rows.length; i++) {
      var r = rows[i];
      var m = r.medicineId ? medById[r.medicineId] : null;
      var mName = m ? m.name : String(r.medicineName || '').trim();
      if (!mName) throw new Error('Please select a medicine or type a medicine name on line ' + (i + 1) + '.');
      var soldAs = r.soldAs === 'loose' ? 'loose' : 'pack';
      if (m && soldAs === 'loose' && !(Stock.unitsPerPack(m) > 1 && m.allowLoose)) {
        throw new Error(m.name + ' cannot be sold loose. Choose pack instead.');
      }
      var qty = Number(r.qty);
      if (!Number.isInteger(qty) || qty < 1) throw new Error('Quantity must be a whole number (1 or more) for ' + mName + '.');
      var units = m ? (soldAs === 'pack' ? qty * Stock.unitsPerPack(m) : qty) : qty;
      prepared.push({
        medicineId: m ? m.id : null,
        medicineName: mName,
        dosage: String(r.dosage || '').trim(),
        frequency: String(r.frequency || '').trim(),
        duration: String(r.duration || '').trim(),
        soldAs: soldAs,
        qty: qty,
        qtyUnits: units,
        dispensedUnits: 0,
        instructions: String(r.instructions || '').trim()
      });
    }

    var base = {
      customerId: o.customerId || null,
      patientName: patientName,
      patientAge: String(o.patientAge || '').trim(),
      patientGender: String(o.patientGender || '').trim(),
      patientPhone: String(o.patientPhone || '').trim(),
      patientCnic: String(o.patientCnic || '').trim(),
      doctorName: doctorName,
      doctorPmdc: String(o.doctorPmdc || '').trim(),
      clinicName: String(o.clinicName || '').trim(),
      rxDate: rxDate,
      validUntil: String(o.validUntil || '').trim(),
      diagnosis: String(o.diagnosis || '').trim(),
      notes: String(o.notes || '').trim(),
      refillsAllowed: refills
    };

    var rx;
    if (o.id) {
      var ex = await DB.get('prescriptions', o.id);
      if (!ex) throw new Error('Prescription not found.');
      if (ex.status !== 'pending') throw new Error('Only pending prescriptions can be edited.');
      rx = await DB.update('prescriptions', ex.id, base);
      await DB.removeWhere('prescriptionItems', function (x) { return x.prescriptionId === ex.id; });
    } else {
      rx = await DB.add('prescriptions', Object.assign(base, {
        rxNo: await DB.nextNumber('rx'),
        refillsUsed: 0,
        status: 'pending',
        lastDispensedAt: null,
        saleIds: [],
        userId: o.userId || ''
      }));
    }

    await DB.addMany('prescriptionItems', prepared.map(function (p) {
      return Object.assign({ prescriptionId: rx.id }, p);
    }));
    return rx;
  };

  // Prepares cart lines from a prescription for POS (pos.html?rx=<id>)
  Rx.prepareForPos = async function (rxId) {
    var rx = await DB.get('prescriptions', rxId);
    if (!rx) throw new Error('Prescription not found.');
    if (rx.status === 'cancelled') throw new Error('This prescription is cancelled.');
    if (rx.status === 'dispensed') throw new Error('This prescription is already fully dispensed. Use Refill first if refills remain.');
    if (Rx.isExpired(rx)) throw new Error('This prescription expired on ' + Utils.expiryText(rx.validUntil) + '.');

    var items = await DB.find('prescriptionItems', function (x) { return x.prescriptionId === rx.id; });
    var meds = await DB.all('medicines'), medById = {};
    meds.forEach(function (m) { medById[m.id] = m; });
    var batches = await DB.all('batches');

    var cart = [], skipped = [], adjusted = [];
    items.forEach(function (it) {
      var rem = Rx.remainingUnits(it);
      if (rem <= 0) return;
      var m = it.medicineId ? medById[it.medicineId] : null;
      if (!m) {
        skipped.push(it.medicineName + ' (not linked to store inventory)');
        return;
      }
      var upp = Stock.unitsPerPack(m);
      var soldAs = it.soldAs === 'loose' && upp > 1 && m.allowLoose ? 'loose' : 'pack';
      var qty = soldAs === 'pack' ? Math.ceil(rem / upp) : rem;
      var haveUnits = batches.filter(function (b) {
        var d = Utils.daysUntil(b.expiry);
        return b.medicineId === m.id && Math.floor(Number(b.qty) || 0) > 0 && (d === null || d >= 0);
      }).reduce(function (t, b) { return t + Math.floor(Number(b.qty) || 0); }, 0);

      var maxQty = soldAs === 'pack' ? Math.floor(haveUnits / upp) : haveUnits;
      if (maxQty <= 0) {
        skipped.push(m.name + ' (out of stock)');
        return;
      }
      if (qty > maxQty) {
        qty = maxQty;
        adjusted.push(m.name + ' (reduced to available stock: ' + maxQty + ')');
      }
      cart.push({ medicineId: m.id, soldAs: soldAs, qty: qty });
    });

    return { rx: rx, items: items, cart: cart, skipped: skipped, adjusted: adjusted };
  };

  // Opens a refill cycle on an already dispensed prescription (if refills remain)
  Rx.useRefill = async function (rxId) {
    var rx = await DB.get('prescriptions', rxId);
    if (!rx) throw new Error('Prescription not found.');
    if (rx.status !== 'dispensed') throw new Error('Only fully dispensed prescriptions can start a refill.');
    if (Rx.isExpired(rx)) throw new Error('This prescription has expired.');
    if (Rx.remainingRefills(rx) <= 0) throw new Error('No refills remaining on this prescription.');
    var items = await DB.find('prescriptionItems', function (x) { return x.prescriptionId === rx.id; });
    for (var i = 0; i < items.length; i++) {
      await DB.update('prescriptionItems', items[i].id, { dispensedUnits: 0 });
    }
    return await DB.update('prescriptions', rx.id, {
      status: 'pending',
      refillsUsed: (Number(rx.refillsUsed) || 0) + 1
    });
  };

  // Called after a sale completes in POS:
  // 1) Updates dispensedUnits and prescription status when linked to a prescriptionId
  // 2) Automatically logs any controlled medicines sold into controlledDrugLogs
  // o: { sale, saleItems, medsById, batchesById, prescriptionId, rxDetails, userId }
  Rx.recordSaleDispense = async function (o) {
    var sale = o.sale, saleItems = o.saleItems || [], medsById = o.medsById || {}, batchesById = o.batchesById || {};
    var now = new Date().toISOString();
    var rx = o.prescriptionId ? await DB.get('prescriptions', o.prescriptionId) : null;
    var rxDetails = o.rxDetails || {};

    // Group sold units by medicineId
    var soldByMed = {};
    saleItems.forEach(function (si) {
      soldByMed[si.medicineId] = (soldByMed[si.medicineId] || 0) + (Number(si.qtyUnits) || 0);
    });

    if (rx) {
      var rxItems = await DB.find('prescriptionItems', function (x) { return x.prescriptionId === rx.id; });
      for (var i = 0; i < rxItems.length; i++) {
        var it = rxItems[i];
        if (!it.medicineId || !soldByMed[it.medicineId]) continue;
        var rem = Rx.remainingUnits(it);
        if (rem <= 0) continue;
        var take = Math.min(rem, soldByMed[it.medicineId]);
        soldByMed[it.medicineId] -= take;
        await DB.update('prescriptionItems', it.id, { dispensedUnits: (Number(it.dispensedUnits) || 0) + take });
      }
      var refreshed = await DB.find('prescriptionItems', function (x) { return x.prescriptionId === rx.id; });
      var invItems = refreshed.filter(function (x) { return !!x.medicineId; });
      var allDone = invItems.length > 0 && invItems.every(function (x) { return Rx.remainingUnits(x) <= 0; });
      var anyDone = refreshed.some(function (x) { return (Number(x.dispensedUnits) || 0) > 0; });
      var nextStatus = allDone ? 'dispensed' : (anyDone ? 'partial' : rx.status);
      var saleIds = Array.isArray(rx.saleIds) ? rx.saleIds.slice() : [];
      if (sale && saleIds.indexOf(sale.id) < 0) saleIds.push(sale.id);
      rx = await DB.update('prescriptions', rx.id, {
        status: nextStatus,
        lastDispensedAt: now,
        saleIds: saleIds
      });
    }

    // Log controlled drugs sold in this invoice
    var logged = 0;
    for (var j = 0; j < saleItems.length; j++) {
      var si = saleItems[j], m = medsById[si.medicineId];
      if (!m || !m.isControlled) continue;
      var b = batchesById[si.batchId];
      var upp = Stock.unitsPerPack(m);
      var q = si.soldAs === 'pack' && upp > 1 ? Math.round(si.qtyUnits / upp) : si.qtyUnits;
      await DB.add('controlledDrugLogs', {
        entryDate: Utils.dateKey(sale ? sale.date : now),
        medicineId: m.id,
        medicineName: m.name,
        batchId: si.batchId || null,
        batchNo: b ? (b.batchNo || '') : '',
        soldAs: si.soldAs || 'pack',
        qty: q,
        qtyUnits: si.qtyUnits,
        prescriptionId: rx ? rx.id : null,
        rxNo: rx ? rx.rxNo : String(rxDetails.rxNo || '').trim(),
        saleId: sale ? sale.id : null,
        invoice: sale ? sale.invoice : '',
        patientName: rx ? rx.patientName : String(rxDetails.patientName || '').trim(),
        patientCnic: rx ? (rx.patientCnic || '') : String(rxDetails.patientCnic || '').trim(),
        patientPhone: rx ? (rx.patientPhone || '') : String(rxDetails.patientPhone || '').trim(),
        patientAddress: String(rxDetails.patientAddress || '').trim(),
        doctorName: rx ? rx.doctorName : String(rxDetails.doctorName || '').trim(),
        doctorPmdc: rx ? (rx.doctorPmdc || '') : String(rxDetails.doctorPmdc || '').trim(),
        entryType: 'dispense',
        notes: sale ? ('Dispensed via ' + sale.invoice) : '',
        userId: o.userId || ''
      });
      logged++;
    }
    return { rx: rx, controlledLogged: logged };
  };

  // Adds a manual entry to the Controlled Drugs Register (e.g. walk-in log or historical entry)
  Rx.addControlledLog = async function (o) {
    var m = await DB.get('medicines', o.medicineId);
    if (!m) throw new Error('Please select a controlled medicine.');
    var patientName = String(o.patientName || '').trim();
    var patientCnic = String(o.patientCnic || '').trim();
    var doctorName = String(o.doctorName || '').trim();
    if (!patientName) throw new Error('Patient name is required.');
    if (!patientCnic) throw new Error('Patient CNIC / ID number is required for controlled drugs.');
    if (!doctorName) throw new Error('Prescribing doctor name is required.');
    var entryDate = o.entryDate || Utils.today();
    if (entryDate > Utils.today()) throw new Error('Entry date cannot be in the future.');

    var soldAs = o.soldAs === 'loose' && Stock.unitsPerPack(m) > 1 && m.allowLoose ? 'loose' : 'pack';
    var qty = Number(o.qty);
    if (!Number.isInteger(qty) || qty < 1) throw new Error('Quantity must be a whole number (1 or more).');
    var units = soldAs === 'pack' ? qty * Stock.unitsPerPack(m) : qty;

    var batch = o.batchId ? await DB.get('batches', o.batchId) : null;
    var rx = o.prescriptionId ? await DB.get('prescriptions', o.prescriptionId) : null;

    return await DB.add('controlledDrugLogs', {
      entryDate: entryDate,
      medicineId: m.id,
      medicineName: m.name,
      batchId: batch ? batch.id : null,
      batchNo: batch ? (batch.batchNo || '') : String(o.batchNo || '').trim(),
      soldAs: soldAs,
      qty: qty,
      qtyUnits: units,
      prescriptionId: rx ? rx.id : null,
      rxNo: rx ? rx.rxNo : String(o.rxNo || '').trim(),
      saleId: null,
      invoice: String(o.invoice || '').trim(),
      patientName: patientName,
      patientCnic: patientCnic,
      patientPhone: String(o.patientPhone || '').trim(),
      patientAddress: String(o.patientAddress || '').trim(),
      doctorName: doctorName,
      doctorPmdc: String(o.doctorPmdc || '').trim(),
      entryType: 'manual',
      notes: String(o.notes || '').trim(),
      userId: o.userId || ''
    });
  };

  w.Prescriptions = Rx;
})(window);
