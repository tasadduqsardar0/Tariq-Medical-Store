/* billing.js - all billing rules in one place (New Sale, Held Bills, Sales History, Sales Return, Receipt).
   Needs storage.js, utils.js and stock.js. Data it writes (names match the 40-table design):
   sales, saleItems (one row per batch used), salePayments, heldBills, heldBillItems, returns, returnItems, customerLedger, stockMovements.
   A cart line is { medicineId, soldAs: 'pack' | 'loose', qty }. Stock is always kept in the smallest unit. */
(function (w) {
  var Billing = {};
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  Billing.r2 = r2;
  function pdate(b) { var d = Utils.parseExpiry(b.expiry); return d ? d.getTime() : 9e15; }

  Billing.unitsOf = function (line, med) { return line.soldAs === 'pack' ? line.qty * Stock.unitsPerPack(med) : line.qty; };
  Billing.priceOf = function (line, med) { return line.soldAs === 'pack' ? Number(med.salePrice) : Number(med.loosePrice); };
  // batches that may be sold: stock left and not expired, soonest expiry first (FEFO)
  Billing.usableBatches = function (batches, medId) {
    return batches.filter(function (b) {
      var d = Utils.daysUntil(b.expiry);
      return b.medicineId === medId && Math.floor(Number(b.qty) || 0) > 0 && (d === null || d >= 0);
    }).sort(function (a, b) { return (pdate(a) - pdate(b)) || (new Date(a.createdAt) - new Date(b.createdAt)); });
  };
  Billing.sellableUnits = function (batches, medId) {
    return Billing.usableBatches(batches, medId).reduce(function (t, b) { return t + Math.floor(Number(b.qty) || 0); }, 0);
  };
  // takes `units` from the batches in FEFO order; used[batchId] = units already taken by earlier lines of this bill
  Billing.allocate = function (units, usable, used) {
    var left = units, out = [];
    for (var i = 0; i < usable.length && left > 0; i++) {
      var b = usable[i], free = Math.floor(Number(b.qty) || 0) - (used[b.id] || 0);
      if (free <= 0) continue;
      var take = Math.min(free, left); out.push({ batch: b, units: take }); left -= take;
    }
    return left > 0 ? null : out;
  };
  // discount: { type: 'amount' | 'percent', value }
  Billing.discountAmount = function (subtotal, d) {
    var v = Number(d && d.value) || 0; if (v < 0) return NaN;
    var amt = d && d.type === 'percent' ? r2(subtotal * v / 100) : r2(v);
    return amt;
  };
  // prices and stock checks for a cart; medsById = { id: medicine }
  Billing.compute = function (cart, medsById, batches, discount) {
    var lines = [], errors = [], subtotal = 0, need = {};
    cart.forEach(function (l) {
      var m = medsById[l.medicineId]; if (!m) { errors.push('A medicine in the bill no longer exists.'); return; }
      var units = Billing.unitsOf(l, m), price = Billing.priceOf(l, m), total = r2(price * l.qty);
      if (l.soldAs === 'loose' && !(Stock.unitsPerPack(m) > 1 && m.allowLoose)) errors.push(m.name + ' cannot be sold loose.');
      need[m.id] = (need[m.id] || 0) + units; subtotal += total;
      lines.push({ line: l, med: m, units: units, price: price, total: total, error: '' });
    });
    lines.forEach(function (x) {
      var have = Billing.sellableUnits(batches, x.med.id);
      if (need[x.med.id] > have) { x.error = 'Only ' + Utils.stockText(have, x.med) + ' in stock.'; if (errors.indexOf(x.med.name + ': ' + x.error) < 0) errors.push(x.med.name + ': ' + x.error); }
    });
    subtotal = r2(subtotal);
    var disc = Billing.discountAmount(subtotal, discount), dErr = '';
    if (isNaN(disc)) { dErr = 'The discount cannot be negative.'; disc = 0; }
    else if (disc > subtotal) { dErr = 'The discount cannot be more than the bill amount.'; }
    if (dErr) errors.push(dErr);
    return { lines: lines, subtotal: subtotal, discount: dErr ? 0 : disc, discountError: dErr, total: r2(subtotal - (dErr ? 0 : disc)), errors: errors };
  };

  // ---------------- complete a sale
  // o: { cart, customerId, discount, payments:[{method,amount}], tendered, userId }
  Billing.completeSale = async function (o) {
    var meds = await DB.all('medicines'), batches = await DB.all('batches'), byId = {};
    meds.forEach(function (m) { byId[m.id] = m; });
    var calc = Billing.compute(o.cart, byId, batches, o.discount);
    if (!calc.lines.length) throw new Error('The bill is empty.');
    if (calc.errors.length) throw new Error(calc.errors[0]);
    var pays = (o.payments || []).filter(function (p) { return Number(p.amount) > 0; }), paid = 0, credit = 0, cash = 0;
    pays.forEach(function (p) { paid += Number(p.amount); if (p.method === 'credit') credit += Number(p.amount); if (p.method === 'cash') cash += Number(p.amount); });
    paid = r2(paid); credit = r2(credit); cash = r2(cash);
    if (Math.abs(paid - calc.total) > 0.005) throw new Error('The payments must add up to the bill total (' + Utils.rs(calc.total) + ').');
    var cust = null;
    if (o.customerId) { cust = await DB.get('customers', o.customerId); if (!cust) throw new Error('The customer was not found.'); }
    if (credit > 0 && !cust) throw new Error('Please choose a customer for a credit (udhaar) sale.');
    var tendered = (o.tendered === undefined || o.tendered === null || o.tendered === '') ? null : Number(o.tendered);
    if (tendered !== null && cash > 0 && tendered + 0.005 < cash) throw new Error('The cash received is less than the cash amount.');
    // split every line over the batches (FEFO)
    var used = {}, pieces = [], i, j;
    for (i = 0; i < calc.lines.length; i++) {
      var L = calc.lines[i], parts = Billing.allocate(L.units, Billing.usableBatches(batches, L.med.id), used);
      if (!parts) throw new Error(L.med.name + ': not enough stock.');
      var given = 0;
      for (j = 0; j < parts.length; j++) {
        var pt = parts[j], last = j === parts.length - 1;
        var lt = last ? r2(L.total - given) : r2(L.total * pt.units / L.units); given = r2(given + lt);
        used[pt.batch.id] = (used[pt.batch.id] || 0) + pt.units;
        var cost = pt.batch.purchasePrice === null || pt.batch.purchasePrice === undefined || pt.batch.purchasePrice === '' ? 0 : r2(Number(pt.batch.purchasePrice) / Stock.unitsPerPack(L.med) * pt.units);
        pieces.push({ med: L.med, batch: pt.batch, units: pt.units, soldAs: L.line.soldAs, unitPrice: L.price, lineTotal: lt, cost: cost });
      }
    }
    var costTotal = 0; pieces.forEach(function (p) { costTotal += p.cost; });
    var now = new Date().toISOString();
    var openReg = (await DB.find('cashRegisters', function (r) { return r.status === 'open'; }))[0] || null;
    var sale = await DB.add('sales', { invoice: await DB.nextNumber('invoice'), date: now, customerId: cust ? cust.id : null, subtotal: calc.subtotal, discount: calc.discount,
      total: calc.total, profit: r2(calc.total - costTotal), status: 'completed', userId: o.userId, cashRegisterId: openReg ? openReg.id : null,
      prescriptionId: o.prescriptionId || null, rxNo: o.rxNo || '',
      cashTendered: tendered !== null && cash > 0 ? tendered : null, changeGiven: tendered !== null && cash > 0 ? r2(tendered - cash) : 0 });
    var savedItems = await DB.addMany('saleItems', pieces.map(function (p) { return { saleId: sale.id, medicineId: p.med.id, batchId: p.batch.id, qtyUnits: p.units, soldAs: p.soldAs,
      unitPrice: p.unitPrice, lineDiscount: 0, lineTotal: p.lineTotal, costPrice: p.cost }; }));
    await DB.addMany('salePayments', pays.map(function (p) { return { saleId: sale.id, method: p.method, amount: r2(p.amount) }; }));
    var ids = Object.keys(used);
    for (i = 0; i < ids.length; i++) {
      var b = batches.filter(function (x) { return x.id === ids[i]; })[0];
      await DB.update('batches', b.id, { qty: Math.floor(Number(b.qty) || 0) - used[b.id] });
    }
    for (i = 0; i < pieces.length; i++) {
      await Stock.record({ batchId: pieces[i].batch.id, medicineId: pieces[i].med.id, type: 'sale', qty: -pieces[i].units, refTable: 'sales', refId: sale.id, userId: o.userId });
    }
    var balance = cust ? Number(cust.balance) || 0 : 0;
    if (credit > 0) {
      balance = r2(balance + credit);
      await DB.update('customers', cust.id, { balance: balance });
      await DB.add('customerLedger', { customerId: cust.id, entryType: 'credit_sale', amount: credit, saleId: sale.id, balanceAfter: balance, note: 'Credit sale ' + sale.invoice, entryDate: now, userId: o.userId });
    }
    var overLimit = !!(cust && credit > 0 && Number(cust.creditLimit) > 0 && balance > Number(cust.creditLimit));
    return { sale: sale, saleItems: savedItems, change: sale.changeGiven, overLimit: overLimit, balance: balance };
  };

  // ---------------- held bills
  // cart lines are saved without a batch (FEFO is applied when the bill is finally paid)
  Billing.holdBill = async function (o) { // o: { cart, customerId, note, userId }
    if (!o.cart.length) throw new Error('The bill is empty.');
    var meds = await DB.all('medicines'), byId = {}; meds.forEach(function (m) { byId[m.id] = m; });
    var h = await DB.add('heldBills', { holdNumber: await DB.nextNumber('held'), customerId: o.customerId || null, note: o.note || '', userId: o.userId });
    await DB.addMany('heldBillItems', o.cart.map(function (l) { var m = byId[l.medicineId];
      return { heldBillId: h.id, medicineId: l.medicineId, qtyUnits: Billing.unitsOf(l, m), soldAs: l.soldAs, unitPrice: Billing.priceOf(l, m) }; }));
    return h;
  };
  // returns { cart, customerId, changedPrices:[names] } and removes the held bill
  Billing.resumeBill = async function (id) {
    var h = await DB.get('heldBills', id); if (!h) throw new Error('This held bill no longer exists.');
    var items = await DB.find('heldBillItems', function (x) { return x.heldBillId === id; }), meds = await DB.all('medicines'), byId = {};
    meds.forEach(function (m) { byId[m.id] = m; });
    var cart = [], changed = [], gone = [];
    items.forEach(function (it) {
      var m = byId[it.medicineId]; if (!m) { gone.push('a deleted medicine'); return; }
      var line = { medicineId: m.id, soldAs: it.soldAs, qty: it.soldAs === 'pack' ? Math.round(it.qtyUnits / Stock.unitsPerPack(m)) : it.qtyUnits };
      if (line.qty < 1) line.qty = 1;
      if (Math.abs(Billing.priceOf(line, m) - Number(it.unitPrice)) > 0.005) changed.push(m.name);
      cart.push(line);
    });
    await DB.removeWhere('heldBillItems', function (x) { return x.heldBillId === id; }); await DB.remove('heldBills', id);
    return { cart: cart, customerId: h.customerId, changedPrices: changed, gone: gone };
  };
  Billing.deleteHeld = async function (id) {
    await DB.removeWhere('heldBillItems', function (x) { return x.heldBillId === id; }); await DB.remove('heldBills', id);
  };

  // ---------------- one sale with everything that belongs to it
  Billing.saleDetail = async function (saleId) {
    var sale = await DB.get('sales', saleId); if (!sale) return null;
    var items = await DB.find('saleItems', function (x) { return x.saleId === saleId; });
    var pays = await DB.find('salePayments', function (x) { return x.saleId === saleId; });
    var rets = await DB.find('returns', function (x) { return x.saleId === saleId; }), rids = {}; rets.forEach(function (r) { rids[r.id] = 1; });
    var retItems = await DB.find('returnItems', function (x) { return rids[x.returnId]; });
    var meds = {}; (await DB.all('medicines')).forEach(function (m) { meds[m.id] = m; });
    var batches = {}; (await DB.all('batches')).forEach(function (b) { batches[b.id] = b; });
    var cust = sale.customerId ? await DB.get('customers', sale.customerId) : null, user = sale.userId ? await DB.get('users', sale.userId) : null;
    return { sale: sale, items: items, payments: pays, returns: rets, returnItems: retItems, meds: meds, batches: batches, customer: cust, user: user };
  };
  // one display line per medicine, sold-as and price (the bill may have used several batches)
  Billing.groupLines = function (items, meds) {
    var map = {}, out = [];
    items.forEach(function (it) {
      var k = it.medicineId + '|' + it.soldAs + '|' + it.unitPrice, m = meds[it.medicineId];
      if (!map[k]) { map[k] = { med: m, soldAs: it.soldAs, unitPrice: it.unitPrice, units: 0, total: 0 }; out.push(map[k]); }
      map[k].units += it.qtyUnits; map[k].total = r2(map[k].total + it.lineTotal);
    });
    return out;
  };
  Billing.qtyText = function (g) {
    var m = g.med || {}, upp = Stock.unitsPerPack(m);
    if (g.soldAs === 'pack' && upp > 1 && g.units % upp === 0) { var n = g.units / upp; return n + ' ' + Utils.plural(m.packLabel || 'Pack', n); }
    if (g.soldAs === 'loose') return g.units + ' ' + Utils.plural(m.looseLabel || 'Unit', g.units);
    return Utils.stockText(g.units, m);
  };
  Billing.remaining = function (item, retItems) {
    var back = 0, money = 0;
    retItems.forEach(function (r) { if (r.saleItemId === item.id) { back += r.qtyUnits; money += r.amount; } });
    return { units: item.qtyUnits - back, returned: back, refunded: r2(money) };
  };
  // Completed, Partly returned or Returned
  Billing.statusOf = function (items, retItems) {
    var tot = 0, back = 0; items.forEach(function (i) { tot += i.qtyUnits; }); retItems.forEach(function (r) { back += r.qtyUnits; });
    return back <= 0 ? 'completed' : back >= tot ? 'returned' : 'partly';
  };
  // money value of a sale line after its share of the bill discount
  Billing.netOfItem = function (sale, item) {
    var share = sale.subtotal > 0 ? sale.discount * item.lineTotal / sale.subtotal : 0;
    return r2(item.lineTotal - share);
  };

  // refund money and cost for returning `units` of one sale item (the last part of a line gets the exact rest, so rounding never loses a paisa)
  Billing.refundFor = function (sale, item, retItems, units) {
    var rem = Billing.remaining(item, retItems), net = Billing.netOfItem(sale, item);
    return { amount: units === rem.units ? r2(net - rem.refunded) : r2(net * units / item.qtyUnits), cost: r2(item.costPrice * units / item.qtyUnits) };
  };

  // ---------------- sales return
  // o: { saleId, lines:[{saleItemId, units}], method: 'cash' | 'card' | 'udhaar', reason, restock, userId }
  Billing.completeReturn = async function (o) {
    var d = await Billing.saleDetail(o.saleId); if (!d) throw new Error('The invoice was not found.');
    if (!o.reason || o.reason.trim().length < 3) throw new Error('Please write the reason for the return.');
    var lines = (o.lines || []).filter(function (l) { return l.units > 0; }); if (!lines.length) throw new Error('Please enter the quantity to return.');
    var sale = d.sale, total = 0, profit = 0, rows = [], i;
    for (i = 0; i < lines.length; i++) {
      var it = d.items.filter(function (x) { return x.id === lines[i].saleItemId; })[0]; if (!it) throw new Error('A line of the invoice was not found.');
      var rem = Billing.remaining(it, d.returnItems), u = lines[i].units, m = d.meds[it.medicineId] || {};
      if (!Number.isInteger(u) || u < 0) throw new Error('The return quantity must be a whole number.');
      if (u > rem.units) throw new Error((m.name || 'This medicine') + ': only ' + Utils.stockText(rem.units, m) + ' can still be returned.');
      var rf = Billing.refundFor(sale, it, d.returnItems, u), amt = rf.amount, cost = rf.cost;
      var b = d.batches[it.batchId], back = !!o.restock && !!b && !(Utils.daysUntil(b.expiry) !== null && Utils.daysUntil(b.expiry) < 0);
      total = r2(total + amt); profit = r2(profit + (back ? amt - cost : amt)); rows.push({ item: it, units: u, amount: amt, restocked: back, batch: b });
    }
    if (total <= 0) throw new Error('The refund amount is zero.');
    var cust = d.customer, balance = cust ? Number(cust.balance) || 0 : 0;
    if (o.method === 'udhaar') {
      if (!cust) throw new Error('Refund against udhaar needs an invoice with a customer. Choose cash or card.');
      if (total > balance + 0.005) throw new Error('The customer owes only ' + Utils.rs(balance) + ', which is less than the refund. Choose cash or card.');
    }
    var now = new Date().toISOString();
    var ret = await DB.add('returns', { returnNumber: await DB.nextNumber('saleReturn'), saleId: sale.id, date: now, amount: total, profit: profit, refundMethod: o.method, reason: o.reason.trim(), restock: !!o.restock, userId: o.userId });
    await DB.addMany('returnItems', rows.map(function (r) { return { returnId: ret.id, saleItemId: r.item.id, qtyUnits: r.units, amount: r.amount, restocked: r.restocked }; }));
    for (i = 0; i < rows.length; i++) {
      if (!rows[i].restocked) continue;
      var fresh = await DB.get('batches', rows[i].batch.id);
      await DB.update('batches', fresh.id, { qty: Math.floor(Number(fresh.qty) || 0) + rows[i].units });
      await Stock.record({ batchId: fresh.id, medicineId: rows[i].item.medicineId, type: 'sale_return', qty: rows[i].units, refTable: 'returns', refId: ret.id, userId: o.userId });
    }
    if (o.method === 'udhaar') {
      balance = r2(balance - total); await DB.update('customers', cust.id, { balance: balance });
      await DB.add('customerLedger', { customerId: cust.id, entryType: 'return', amount: total, saleId: sale.id, balanceAfter: balance, note: 'Return ' + ret.returnNumber + ' of ' + sale.invoice, entryDate: now, userId: o.userId });
    }
    return ret;
  };

  // ---------------- receipt (80 mm)
  Billing.store = async function () {
    return { name: await DB.getSetting('storeName', 'Tariq Medical Store') || 'Tariq Medical Store',
             address: await DB.getSetting('storeAddress', 'Main Bazaar, Hujra Shah Muqeem'),
             phone: await DB.getSetting('storePhone', ''),
             license: await DB.getSetting('storeLicenseNo', ''),
             footer: await DB.getSetting('receiptFooter', 'Thank you for shopping with us.') };
  };
  Billing.receiptHtml = async function (saleId) {
    var d = await Billing.saleDetail(saleId); if (!d) return '<div class="receipt"><p class="c">Invoice not found.</p></div>';
    var st = await Billing.store(), s = d.sale, esc = Utils.esc, rs = Utils.rs, h = '';
    h += '<div class="receipt"><h3>' + esc(st.name) + '</h3>' + (st.address ? '<div class="c">' + esc(st.address) + '</div>' : '') + (st.phone ? '<div class="c">Phone: ' + esc(st.phone) + '</div>' : '') + (st.license ? '<div class="c">Lic: ' + esc(st.license) + '</div>' : '') + '<hr>';
    h += '<table><tr><td>Invoice</td><td class="r"><b>' + esc(s.invoice) + '</b></td></tr><tr><td>Date</td><td class="r">' + Utils.dateText(s.date) + ' ' + Utils.timeText(s.date) + '</td></tr>';
    if (d.customer) h += '<tr><td>Customer</td><td class="r">' + esc(d.customer.name) + '</td></tr>';
    if (s.rxNo) h += '<tr><td>Prescription</td><td class="r"><b>' + esc(s.rxNo) + '</b></td></tr>';
    if (d.user) h += '<tr><td>Cashier</td><td class="r">' + esc(d.user.name) + '</td></tr>';
    h += '</table><hr>';
    // items table: # | Item | Qty | Price | Amount (numbers only; amounts are in Rs)
    var num = function (n) { return (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }); };
    h += '<table class="items"><colgroup><col class="c-no"><col class="c-item"><col class="c-qty"><col class="c-price"><col class="c-amt"></colgroup>' +
      '<thead><tr><th>#</th><th>Item</th><th>Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>';
    Billing.groupLines(d.items, d.meds).forEach(function (g, n) {
      h += '<tr><td>' + (n + 1) + '</td><td>' + esc(g.med ? g.med.name : 'Medicine') + '</td><td>' + esc(Billing.qtyText(g)) + '</td><td class="r">' + num(g.unitPrice) + '</td><td class="r">' + num(g.total) + '</td></tr>';
    });
    h += '</tbody></table><hr><table><tr><td>Subtotal</td><td class="r">' + rs(s.subtotal) + '</td></tr>';
    if (s.discount > 0) h += '<tr><td>Discount</td><td class="r">- ' + rs(s.discount) + '</td></tr>';
    h += '<tr class="tot"><td>TOTAL</td><td class="r">' + rs(s.total) + '</td></tr>';
    var names = { cash: 'Cash', card: 'Card', credit: 'Udhaar (credit)' };
    d.payments.forEach(function (p) { h += '<tr><td>' + (names[p.method] || esc(p.method)) + '</td><td class="r">' + rs(p.amount) + '</td></tr>'; });
    if (s.cashTendered !== null && s.cashTendered !== undefined) h += '<tr><td>Cash received</td><td class="r">' + rs(s.cashTendered) + '</td></tr><tr><td>Change</td><td class="r">' + rs(s.changeGiven) + '</td></tr>';
    if (d.customer && d.payments.some(function (p) { return p.method === 'credit'; })) h += '<tr><td>Udhaar balance</td><td class="r">' + rs(d.customer.balance) + '</td></tr>';
    h += '</table><hr><div class="c">' + esc(st.footer) + '</div></div>';
    return h;
  };
  // prints the receipt of a sale on the 80 mm paper (page size follows the receipt height)
  Billing.printReceipt = async function (saleId) {
    var box = document.getElementById('receiptPrint');
    if (!box) { box = document.createElement('div'); box.id = 'receiptPrint'; document.body.appendChild(box); }
    box.innerHTML = await Billing.receiptHtml(saleId);
    box.style.cssText = 'display:block;position:absolute;left:-9999px;top:0;width:72mm';
    var mm = Math.ceil(box.offsetHeight * 25.4 / 96) + 8; box.style.cssText = '';
    var st = document.createElement('style'); st.id = 'receiptPage'; st.textContent = '@page{size:80mm ' + mm + 'mm;margin:0}'; document.head.appendChild(st);
    document.body.classList.add('print-receipt');
    function done() { document.body.classList.remove('print-receipt'); st.remove(); window.removeEventListener('afterprint', done); }
    window.addEventListener('afterprint', done); window.print(); setTimeout(function () { if (document.getElementById('receiptPage')) done(); }, 1500);
  };
  w.Billing = Billing;
})(window);