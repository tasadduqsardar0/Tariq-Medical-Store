/* finance.js - shared rules for Cash Register, Expenses, and Profit & Loss.
   Collections used:
     cashRegisters  { regNo, openedBy, openedAt, openingCash, status, closedBy, closedAt, expectedCash, countedCash, difference, note, closingNote }
     cashEntries    { registerId, type: 'in'|'out', amount, reason, userId }
     expenses       { expNo, category, description, amount, method, expenseDate, note, userId }
   Needs storage.js and utils.js loaded first. */
(function (w) {
  var F = {};
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  F.r2 = r2;

  F.EXPENSE_CATEGORIES = [
    'Rent', 'Electricity & Gas', 'Staff Salary', 'Maintenance',
    'Transport & Delivery', 'Supplies & Stationery', 'Taxes & Fees', 'Other'
  ];

  F.openRegister = async function () {
    return (await DB.find('cashRegisters', function (r) { return r.status === 'open'; }))[0] || null;
  };

  F.startShift = async function (o) {
    if (await F.openRegister()) throw new Error('A cash register shift is already open. Close it first before opening a new one.');
    var opening = Number(o.openingCash);
    if (o.openingCash === '' || o.openingCash === null || o.openingCash === undefined || !(opening >= 0))
      throw new Error('Please enter a valid opening cash amount (0 or more).');
    return await DB.add('cashRegisters', {
      regNo: await DB.nextNumber('register'),
      openedBy: o.userId || '',
      openedAt: new Date().toISOString(),
      openingCash: r2(opening),
      status: 'open',
      closedBy: null,
      closedAt: null,
      expectedCash: null,
      countedCash: null,
      difference: null,
      note: String(o.note || '').trim(),
      closingNote: ''
    });
  };

  F.addCashEntry = async function (o) {
    var reg = await DB.get('cashRegisters', o.registerId);
    if (!reg || reg.status !== 'open') throw new Error('The cash register is not open.');
    if (o.type !== 'in' && o.type !== 'out') throw new Error('Invalid entry type.');
    var amt = r2(o.amount);
    if (!(amt > 0)) throw new Error('Please enter an amount greater than 0.');
    var reason = String(o.reason || '').trim();
    if (reason.length < 2) throw new Error('Please write a short reason.');
    return await DB.add('cashEntries', {
      registerId: reg.id, type: o.type, amount: amt, reason: reason, userId: o.userId || ''
    });
  };

  F.registerSummary = async function (reg) {
    if (!reg) return null;
    var start = reg.openedAt, end = reg.closedAt || new Date().toISOString();
    function inWindow(iso) { return !!iso && iso >= start && iso <= end; }

    var sales = await DB.all('sales'), saleMap = {}, shiftSales = {};
    sales.forEach(function (s) {
      saleMap[s.id] = s;
      if (s.cashRegisterId === reg.id || (!s.cashRegisterId && inWindow(s.date))) shiftSales[s.id] = s;
    });

    var cashSales = 0, cardSales = 0, creditSales = 0;
    (await DB.all('salePayments')).forEach(function (p) {
      if (!shiftSales[p.saleId]) return;
      var a = Number(p.amount) || 0;
      if (p.method === 'cash') cashSales += a;
      else if (p.method === 'card') cardSales += a;
      else if (p.method === 'credit') creditSales += a;
    });

    var cashRefunds = 0;
    (await DB.all('returns')).forEach(function (r) {
      if (r.refundMethod === 'cash' && inWindow(r.date)) cashRefunds += Number(r.amount) || 0;
    });

    var customerCash = 0;
    (await DB.all('customerLedger')).forEach(function (l) {
      if (l.entryType === 'payment' && (!l.method || l.method === 'cash') && inWindow(l.createdAt)) customerCash += Number(l.amount) || 0;
    });

    var cashExpenses = 0;
    (await DB.all('expenses')).forEach(function (e) {
      if (e.method === 'cash' && inWindow(e.createdAt)) cashExpenses += Number(e.amount) || 0;
    });

    var supplierCash = 0;
    (await DB.all('supplierPayments')).forEach(function (p) {
      if (p.method === 'cash' && inWindow(p.createdAt)) supplierCash += Number(p.amount) || 0;
    });

    var entries = (await DB.find('cashEntries', function (e) { return e.registerId === reg.id; }))
      .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    var manualIn = 0, manualOut = 0;
    entries.forEach(function (e) {
      if (e.type === 'in') manualIn += Number(e.amount) || 0;
      else if (e.type === 'out') manualOut += Number(e.amount) || 0;
    });

    var opening = r2(reg.openingCash);
    cashSales = r2(cashSales); cardSales = r2(cardSales); creditSales = r2(creditSales);
    cashRefunds = r2(cashRefunds); customerCash = r2(customerCash);
    cashExpenses = r2(cashExpenses); supplierCash = r2(supplierCash);
    manualIn = r2(manualIn); manualOut = r2(manualOut);
    var expectedCash = r2(opening + cashSales - cashRefunds + customerCash + manualIn - cashExpenses - supplierCash - manualOut);

    return {
      openingCash: opening,
      cashSales: cashSales,
      cardSales: cardSales,
      creditSales: creditSales,
      salesCount: Object.keys(shiftSales).length,
      cashRefunds: cashRefunds,
      customerCash: customerCash,
      cashExpenses: cashExpenses,
      supplierCash: supplierCash,
      manualIn: manualIn,
      manualOut: manualOut,
      entries: entries,
      expectedCash: expectedCash
    };
  };

  F.closeShift = async function (o) {
    var reg = await DB.get('cashRegisters', o.registerId);
    if (!reg || reg.status !== 'open') throw new Error('This register shift is already closed.');
    var counted = Number(o.countedCash);
    if (o.countedCash === '' || o.countedCash === null || o.countedCash === undefined || !(counted >= 0))
      throw new Error('Please enter the counted cash amount (0 or more).');
    counted = r2(counted);
    var sum = await F.registerSummary(reg);
    return await DB.update('cashRegisters', reg.id, {
      status: 'closed',
      closedBy: o.userId || '',
      closedAt: new Date().toISOString(),
      expectedCash: sum.expectedCash,
      countedCash: counted,
      difference: r2(counted - sum.expectedCash),
      closingNote: String(o.note || '').trim()
    });
  };

  F.profitLoss = async function (fromKey, toKey) {
    function inDates(k) { return (!fromKey || k >= fromKey) && (!toKey || k <= toKey); }

    var sales = (await DB.all('sales')).filter(function (s) { return inDates(Utils.dateKey(s.date)); });
    var saleIds = {}; sales.forEach(function (s) { saleIds[s.id] = 1; });

    var subtotal = 0, discounts = 0, grossSales = 0, saleProfit = 0;
    sales.forEach(function (s) {
      subtotal += Number(s.subtotal) || 0;
      discounts += Number(s.discount) || 0;
      grossSales += Number(s.total) || 0;
      saleProfit += Number(s.profit) || 0;
    });

    var payBreakdown = { cash: 0, card: 0, credit: 0 };
    (await DB.all('salePayments')).forEach(function (p) {
      if (!saleIds[p.saleId]) return;
      if (payBreakdown[p.method] !== undefined) payBreakdown[p.method] += Number(p.amount) || 0;
    });

    var rets = (await DB.all('returns')).filter(function (r) { return inDates(Utils.dateKey(r.date)); });
    var salesReturns = 0, returnProfit = 0;
    rets.forEach(function (r) {
      salesReturns += Number(r.amount) || 0;
      returnProfit += Number(r.profit) || 0;
    });

    var exps = (await DB.all('expenses')).filter(function (e) { return inDates(e.expenseDate || Utils.dateKey(e.createdAt)); });
    var expensesTotal = 0, byCat = {};
    exps.forEach(function (e) {
      var a = Number(e.amount) || 0, cat = e.category || 'Other';
      expensesTotal += a;
      byCat[cat] = r2((byCat[cat] || 0) + a);
    });
    var expensesByCat = Object.keys(byCat).map(function (c) { return { category: c, amount: byCat[c] }; })
      .sort(function (a, b) { return b.amount - a.amount; });

    var boughtTotal = 0, purchaseReturnTotal = 0, supplierPaidTotal = 0;
    (await DB.all('goodsReceived')).forEach(function (g) { if (inDates(g.receivedOn)) boughtTotal += Number(g.total) || 0; });
    (await DB.all('purchaseReturns')).forEach(function (r) { if (inDates(r.returnDate)) purchaseReturnTotal += Number(r.total) || 0; });
    (await DB.all('supplierPayments')).forEach(function (p) { if (inDates(p.paidOn)) supplierPaidTotal += Number(p.amount) || 0; });

    subtotal = r2(subtotal); discounts = r2(discounts); grossSales = r2(grossSales);
    salesReturns = r2(salesReturns);
    var netSales = r2(grossSales - salesReturns);
    var grossProfit = r2(saleProfit - returnProfit);
    var cogs = r2(netSales - grossProfit);
    expensesTotal = r2(expensesTotal);
    var netProfit = r2(grossProfit - expensesTotal);
    var marginPct = netSales > 0 ? Math.round(netProfit / netSales * 1000) / 10 : 0;

    Object.keys(payBreakdown).forEach(function (k) { payBreakdown[k] = r2(payBreakdown[k]); });

    return {
      subtotal: subtotal, discounts: discounts, grossSales: grossSales,
      salesReturns: salesReturns, netSales: netSales, cogs: cogs, grossProfit: grossProfit,
      expensesTotal: expensesTotal, expensesByCat: expensesByCat,
      netProfit: netProfit, marginPct: marginPct, payBreakdown: payBreakdown,
      invoiceCount: sales.length, returnCount: rets.length, expenseCount: exps.length,
      boughtTotal: r2(boughtTotal), purchaseReturnTotal: r2(purchaseReturnTotal), supplierPaidTotal: r2(supplierPaidTotal)
    };
  };

  F.printDoc = function (title, bodyHtml) {
    var win = window.open('', '_blank');
    if (!win) {
      if (w.UI) UI.toast('The print window was blocked. Please allow pop-ups for this site.', true);
      return;
    }
    win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + Utils.esc(title) + '</title><style>' +
      'body{font:14px Arial,sans-serif;color:#000;margin:24px}h1{margin:0;font-size:22px}h2{margin:18px 0 8px;font-size:16px}p{margin:2px 0}' +
      'table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #444;padding:6px 8px;text-align:left}.r{text-align:right}' +
      '.tot td{font-weight:700;background:#f4f6f8}.sub td{padding-left:22px;color:#333}</style><\/head><body>' +
      '<h1>Tariq Medical Store</h1><p>Main Bazaar, Hujra Shah Muqeem</p>' + bodyHtml + '<\/body><\/html>');
    win.document.close(); win.focus(); setTimeout(function () { win.print(); }, 250);
  };

  w.Finance = F;
})(window);
