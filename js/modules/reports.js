/* reports.js - shared report calculations, CSV export, and printable report builder for Reports Hub.
   Reads: sales, saleItems, salePayments, returns, medicines, batches, categories,
          customers, customerLedger, suppliers, goodsReceived, purchaseReturns, supplierPayments,
          purchaseOrders, prescriptions, controlledDrugLogs, stockMovements, expenses, users.
   Needs storage.js, utils.js, stock.js loaded first. */
(function (w) {
  var R = {};
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  R.r2 = r2;

  R.dateBounds = function (period, from, to) {
    var now = new Date(), t = Utils.dateKey(now);
    if (period === 'today') return [t, t];
    if (period === 'yesterday') { var y = new Date(now); y.setDate(y.getDate() - 1); var yk = Utils.dateKey(y); return [yk, yk]; }
    if (period === 'week') { var w = new Date(now); w.setDate(w.getDate() - 6); return [Utils.dateKey(w), t]; }
    if (period === 'month') return [t.slice(0, 7) + '-01', t];
    if (period === 'lastmonth') {
      var first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      var last = new Date(now.getFullYear(), now.getMonth(), 0);
      return [Utils.dateKey(first), Utils.dateKey(last)];
    }
    if (period === 'custom') return [from || '', to || ''];
    return ['', ''];
  };

  R.rangeLabel = function (b) {
    if (!b[0] && !b[1]) return 'All time';
    if (b[0] === b[1]) return Utils.dateText(b[0] + 'T12:00:00');
    return (b[0] ? Utils.dateText(b[0] + 'T12:00:00') : 'Start') + ' to ' + (b[1] ? Utils.dateText(b[1] + 'T12:00:00') : 'Today');
  };

  function inDates(k, fromKey, toKey) {
    return (!fromKey || k >= fromKey) && (!toKey || k <= toKey);
  }

  R.computeAll = async function (fromKey, toKey) {
    var nearDays = Number(await DB.getSetting('nearExpiryDays', 30)) || 30;
    var [
      salesAll, saleItemsAll, salePaysAll, returnsAll, returnItemsAll,
      meds, batches, cats, custs, ledgerAll,
      sups, grnsAll, pRetsAll, supPaysAll, posAll,
      rxsAll, ctrlLogsAll, movementsAll, expensesAll, usersAll
    ] = await Promise.all([
      DB.all('sales'), DB.all('saleItems'), DB.all('salePayments'), DB.all('returns'), DB.all('returnItems'),
      DB.all('medicines'), DB.all('batches'), DB.all('categories'), DB.all('customers'), DB.all('customerLedger'),
      DB.all('suppliers'), DB.all('goodsReceived'), DB.all('purchaseReturns'), DB.all('supplierPayments'), DB.all('purchaseOrders'),
      DB.all('prescriptions'), DB.all('controlledDrugLogs'), DB.all('stockMovements'), DB.all('expenses'), DB.all('users')
    ]);

    var medById = {}, catById = {}, userById = {}, batchById = {};
    meds.forEach(function (m) { medById[m.id] = m; });
    cats.forEach(function (c) { catById[c.id] = c; });
    usersAll.forEach(function (u) { userById[u.id] = u; });
    batches.forEach(function (b) { batchById[b.id] = b; });

    // ---------- 1. Sales & Profit ----------
    var sales = salesAll.filter(function (s) { return inDates(Utils.dateKey(s.date), fromKey, toKey); });
    var returns = returnsAll.filter(function (r) { return inDates(Utils.dateKey(r.date), fromKey, toKey); });
    var expenses = expensesAll.filter(function (e) { return inDates(e.expenseDate || Utils.dateKey(e.createdAt), fromKey, toKey); });

    var saleIds = {}, saleById = {};
    sales.forEach(function (s) { saleIds[s.id] = 1; saleById[s.id] = s; });

    var subtotal = 0, discounts = 0, grossSales = 0, saleProfit = 0;
    var byDay = {}, byCashier = {};
    sales.forEach(function (s) {
      var dk = Utils.dateKey(s.date);
      if (!byDay[dk]) byDay[dk] = { date: dk, invoices: 0, gross: 0, discounts: 0, returns: 0, netSales: 0, profit: 0 };
      byDay[dk].invoices += 1;
      byDay[dk].gross = r2(byDay[dk].gross + (Number(s.total) || 0));
      byDay[dk].discounts = r2(byDay[dk].discounts + (Number(s.discount) || 0));
      byDay[dk].netSales = r2(byDay[dk].netSales + (Number(s.total) || 0));
      byDay[dk].profit = r2(byDay[dk].profit + (Number(s.profit) || 0));

      var uid = s.userId || '_unknown';
      if (!byCashier[uid]) byCashier[uid] = { userId: uid, name: userById[uid] ? userById[uid].name : 'Unknown', invoices: 0, netSales: 0, profit: 0 };
      byCashier[uid].invoices += 1;
      byCashier[uid].netSales = r2(byCashier[uid].netSales + (Number(s.total) || 0));
      byCashier[uid].profit = r2(byCashier[uid].profit + (Number(s.profit) || 0));

      subtotal += Number(s.subtotal) || 0;
      discounts += Number(s.discount) || 0;
      grossSales += Number(s.total) || 0;
      saleProfit += Number(s.profit) || 0;
    });

    var returnAmt = 0, returnProfit = 0;
    returns.forEach(function (ret) {
      var amt = Number(ret.amount) || 0, pr = Number(ret.profit) || 0;
      returnAmt += amt;
      returnProfit += pr;
      var dk = Utils.dateKey(ret.date);
      if (!byDay[dk]) byDay[dk] = { date: dk, invoices: 0, gross: 0, discounts: 0, returns: 0, netSales: 0, profit: 0 };
      byDay[dk].returns = r2(byDay[dk].returns + amt);
      byDay[dk].netSales = r2(byDay[dk].netSales - amt);
      byDay[dk].profit = r2(byDay[dk].profit - pr);
    });

    var payMap = { cash: 0, card: 0, credit: 0 };
    salePaysAll.forEach(function (p) {
      if (!saleIds[p.saleId]) return;
      if (payMap[p.method] !== undefined) payMap[p.method] = r2(payMap[p.method] + (Number(p.amount) || 0));
    });

    // Top medicines (gross sold in period)
    var topMap = {};
    saleItemsAll.forEach(function (si) {
      if (!saleIds[si.saleId]) return;
      var m = medById[si.medicineId];
      var key = si.medicineId || '_unknown';
      if (!topMap[key]) {
        topMap[key] = {
          medicineId: key,
          name: m ? m.name : 'Deleted medicine',
          generic: m ? (m.generic || '') : '',
          med: m || null,
          qtyUnits: 0,
          revenue: 0,
          cost: 0,
          profit: 0
        };
      }
      var s = saleById[si.saleId];
      var discShare = s && s.subtotal > 0 ? (Number(s.discount) || 0) * (Number(si.lineTotal) || 0) / s.subtotal : 0;
      var rev = r2((Number(si.lineTotal) || 0) - discShare);
      var cost = Number(si.costPrice) || 0;
      topMap[key].qtyUnits += Number(si.qtyUnits) || 0;
      topMap[key].revenue = r2(topMap[key].revenue + rev);
      topMap[key].cost = r2(topMap[key].cost + cost);
      topMap[key].profit = r2(topMap[key].revenue - topMap[key].cost);
    });

    var netSales = r2(grossSales - returnAmt);
    var grossProfit = r2(saleProfit - returnProfit);
    var expensesTotal = r2(Utils.sum(expenses, 'amount'));
    var netProfit = r2(grossProfit - expensesTotal);

    var dailyRows = Object.values(byDay).sort(function (a, b) { return b.date.localeCompare(a.date); });
    var topMeds = Object.values(topMap).sort(function (a, b) { return b.revenue - a.revenue; });
    var cashierRows = Object.values(byCashier).sort(function (a, b) { return b.netSales - a.netSales; });

    // ---------- 2. Inventory Valuation & Movements ----------
    var an = Stock.analyze(meds, batches, nearDays);
    var sellableCost = 0, sellableRetail = 0, nearCost = 0, expiredCost = 0, lowCount = 0, outCount = 0;
    var byCat = {};
    meds.forEach(function (m) {
      var rec = an.byMed[m.id];
      var f = Stock.flags(m, rec);
      if (f.out) outCount++;
      else if (f.low) lowCount++;

      var upp = Stock.unitsPerPack(m);
      var retailPerUnit = (Number(m.salePrice) || 0) / upp;
      var medRetail = r2(rec.sellable * retailPerUnit);
      var medCost = 0;
      rec.batches.forEach(function (b) {
        var q = Math.max(0, Math.floor(Number(b.qty) || 0));
        if (q <= 0) return;
        var d = Utils.daysUntil(b.expiry);
        var c = Stock.costOf(b, m, q) || 0;
        if (d !== null && d < 0) expiredCost += c;
        else {
          medCost += c;
          if (d !== null && d <= nearDays) nearCost += c;
        }
      });
      sellableCost += medCost;
      sellableRetail += medRetail;

      var cid = m.categoryId || '_none';
      if (!byCat[cid]) {
        byCat[cid] = {
          category: cid === '_none' ? 'Uncategorized' : (catById[cid] ? catById[cid].name : 'Uncategorized'),
          medicines: 0,
          sellableUnits: 0,
          costValue: 0,
          retailValue: 0
        };
      }
      byCat[cid].medicines += 1;
      byCat[cid].sellableUnits += rec.sellable;
      byCat[cid].costValue = r2(byCat[cid].costValue + medCost);
      byCat[cid].retailValue = r2(byCat[cid].retailValue + medRetail);
    });

    var moveSummary = {};
    movementsAll.forEach(function (mv) {
      if (!inDates(Utils.dateKey(mv.createdAt), fromKey, toKey)) return;
      var t = mv.movementType || 'other';
      if (!moveSummary[t]) moveSummary[t] = { type: t, count: 0, netUnits: 0 };
      moveSummary[t].count += 1;
      moveSummary[t].netUnits += Number(mv.qtyChangeUnits) || 0;
    });

    // ---------- 3. Purchasing & Suppliers ----------
    var grns = grnsAll.filter(function (g) { return inDates(g.receivedOn || Utils.dateKey(g.createdAt), fromKey, toKey); });
    var pRets = pRetsAll.filter(function (p) { return inDates(p.returnDate || Utils.dateKey(p.createdAt), fromKey, toKey); });
    var supPays = supPaysAll.filter(function (p) { return inDates(p.paidOn || Utils.dateKey(p.createdAt), fromKey, toKey); });

    var supMap = {};
    sups.forEach(function (s) {
      supMap[s.id] = { id: s.id, name: s.name, company: s.company || '', boughtAll: 0, returnedAll: 0, paidAll: 0, owed: 0, periodBought: 0, periodPaid: 0, openPOs: 0 };
    });
    grnsAll.forEach(function (g) { if (supMap[g.supplierId]) supMap[g.supplierId].boughtAll += Number(g.total) || 0; });
    pRetsAll.forEach(function (p) { if (supMap[p.supplierId]) supMap[p.supplierId].returnedAll += Number(p.total) || 0; });
    supPaysAll.forEach(function (p) { if (supMap[p.supplierId]) supMap[p.supplierId].paidAll += Number(p.amount) || 0; });
    grns.forEach(function (g) { if (supMap[g.supplierId]) supMap[g.supplierId].periodBought += Number(g.total) || 0; });
    supPays.forEach(function (p) { if (supMap[p.supplierId]) supMap[p.supplierId].periodPaid += Number(p.amount) || 0; });
    posAll.forEach(function (po) {
      if ((po.status === 'ordered' || po.status === 'partial') && supMap[po.supplierId]) supMap[po.supplierId].openPOs += 1;
    });

    var totalOwed = 0;
    var supplierRows = Object.values(supMap).map(function (x) {
      x.boughtAll = r2(x.boughtAll); x.returnedAll = r2(x.returnedAll); x.paidAll = r2(x.paidAll);
      x.owed = r2(x.boughtAll - x.returnedAll - x.paidAll);
      x.periodBought = r2(x.periodBought); x.periodPaid = r2(x.periodPaid);
      if (x.owed > 0) totalOwed = r2(totalOwed + x.owed);
      return x;
    }).sort(function (a, b) { return b.owed - a.owed; });

    // ---------- 4. Customers & Udhaar ----------
    var periodLedger = ledgerAll.filter(function (l) { return inDates(Utils.dateKey(l.entryDate || l.createdAt), fromKey, toKey); });
    var custMap = {};
    custs.forEach(function (c) {
      custMap[c.id] = { id: c.id, name: c.name, phone: c.phone || '', creditLimit: Number(c.creditLimit) || 0, balance: r2(c.balance), periodCredit: 0, periodPaid: 0 };
    });
    periodLedger.forEach(function (l) {
      var cm = custMap[l.customerId]; if (!cm) return;
      if (l.entryType === 'credit_sale') cm.periodCredit = r2(cm.periodCredit + (Number(l.amount) || 0));
      else if (l.entryType === 'payment') cm.periodPaid = r2(cm.periodPaid + (Number(l.amount) || 0));
    });
    var totalReceivable = 0, overLimitCount = 0;
    var customerRows = Object.values(custMap).map(function (c) {
      if (c.balance > 0) totalReceivable = r2(totalReceivable + c.balance);
      if (c.creditLimit > 0 && c.balance > c.creditLimit) overLimitCount++;
      return c;
    }).sort(function (a, b) { return b.balance - a.balance; });

    // ---------- 5. Prescriptions & Controlled Drugs ----------
    var rxs = rxsAll.filter(function (rx) { return inDates(rx.rxDate || Utils.dateKey(rx.createdAt), fromKey, toKey); });
    var ctrlLogs = ctrlLogsAll.filter(function (l) { return inDates(l.entryDate || Utils.dateKey(l.createdAt), fromKey, toKey); });
    var rxStatus = { pending: 0, partial: 0, dispensed: 0, cancelled: 0 };
    var docMap = {};
    rxs.forEach(function (rx) {
      if (rxStatus[rx.status] !== undefined) rxStatus[rx.status]++;
      var dName = rx.doctorName || 'Unknown';
      if (!docMap[dName]) docMap[dName] = { doctor: dName, clinic: rx.clinicName || '', count: 0, dispensed: 0 };
      docMap[dName].count++;
      if (rx.status === 'dispensed' || rx.status === 'partial') docMap[dName].dispensed++;
    });
    var ctrlMedMap = {};
    ctrlLogs.forEach(function (l) {
      var k = l.medicineId || l.medicineName;
      if (!ctrlMedMap[k]) ctrlMedMap[k] = { medicine: l.medicineName, med: medById[l.medicineId] || null, entries: 0, qtyUnits: 0 };
      ctrlMedMap[k].entries++;
      ctrlMedMap[k].qtyUnits += Number(l.qtyUnits) || 0;
    });

    return {
      sales: {
        invoiceCount: sales.length,
        returnCount: returns.length,
        subtotal: r2(subtotal),
        discounts: r2(discounts),
        grossSales: r2(grossSales),
        returnsAmount: r2(returnAmt),
        netSales: netSales,
        grossProfit: grossProfit,
        expensesTotal: expensesTotal,
        netProfit: netProfit,
        payMap: payMap,
        dailyRows: dailyRows,
        topMeds: topMeds,
        cashierRows: cashierRows
      },
      inventory: {
        totalMedicines: meds.length,
        lowCount: lowCount,
        outCount: outCount,
        sellableCost: r2(sellableCost),
        sellableRetail: r2(sellableRetail),
        potentialProfit: r2(sellableRetail - sellableCost),
        nearCost: r2(nearCost),
        expiredCost: r2(expiredCost),
        categoryRows: Object.values(byCat).sort(function (a, b) { return b.retailValue - a.retailValue; }),
        moveRows: Object.values(moveSummary).sort(function (a, b) { return b.count - a.count; })
      },
      purchasing: {
        supplierCount: sups.length,
        periodBought: r2(Utils.sum(grns, 'total')),
        periodReturned: r2(Utils.sum(pRets, 'total')),
        periodPaid: r2(Utils.sum(supPays, 'amount')),
        totalOwed: totalOwed,
        supplierRows: supplierRows
      },
      customers: {
        customerCount: custs.length,
        totalReceivable: totalReceivable,
        overLimitCount: overLimitCount,
        periodCreditSales: r2(Utils.sum(customerRows, 'periodCredit')),
        periodPayments: r2(Utils.sum(customerRows, 'periodPaid')),
        customerRows: customerRows
      },
      prescriptions: {
        totalRx: rxs.length,
        status: rxStatus,
        controlledEntries: ctrlLogs.length,
        doctorRows: Object.values(docMap).sort(function (a, b) { return b.count - a.count; }),
        controlledRows: Object.values(ctrlMedMap).sort(function (a, b) { return b.entries - a.entries; })
      }
    };
  };

  R.exportCsv = function (filename, headers, rows) {
    function cell(v) {
      var s = String(v == null ? '' : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }
    var csv = [headers.map(cell).join(',')].concat(rows.map(function (r) { return r.map(cell).join(','); })).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  R.printReport = function (title, rangeText, bodyHtml) {
    var win = window.open('', '_blank');
    if (!win) {
      if (w.UI) UI.toast('The print window was blocked. Please allow pop-ups for this site.', true);
      return;
    }
    win.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + Utils.esc(title) + '</title><style>' +
      'body{font:13px Arial,sans-serif;color:#111;margin:24px}h1{margin:0;font-size:20px}h2{margin:16px 0 6px;font-size:16px}p{margin:2px 0}' +
      'table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #475569;padding:6px 8px;text-align:left}.r{text-align:right}' +
      '.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}.kpi-box{border:1px solid #cbd5e1;padding:8px;border-radius:4px}' +
      '.kpi-box small{display:block;color:#475569;font-size:11px}.kpi-box b{font-size:15px}' +
      '@media print{body{margin:12px}}</style><\/head><body>' +
      '<h1>Tariq Medical Store</h1><p>Main Bazaar, Hujra Shah Muqeem</p>' +
      '<h2>' + Utils.esc(title) + '</h2><p><b>Period:</b> ' + Utils.esc(rangeText) + ' | <b>Generated:</b> ' + Utils.dateText(new Date().toISOString()) + '</p>' +
      bodyHtml + '<\/body><\/html>');
    win.document.close(); win.focus(); setTimeout(function () { win.print(); }, 250);
  };

  w.Reports = R;
})(window);
