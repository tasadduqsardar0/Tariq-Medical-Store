/* demo.js - demo data for testing. Every demo record has demo:true, so it can be removed safely.
   Needs storage.js and auth.js. Dates are relative to today, so alerts always show. */
(function (w) {
  var Demo = {};
  var COLS = ['categories', 'medicines', 'batches', 'customers', 'sales', 'saleItems', 'salePayments', 'returns', 'returnItems',
              'customerLedger', 'stockMovements', 'stockAdjustments', 'heldBills', 'heldBillItems', 'prescriptions', 'prescriptionItems', 'controlledDrugLogs'];
  function r2(n) { return Math.round(n * 100) / 100; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function expiryIn(days) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days); return ymd(d); }
  function at(dayOffset, hhmm) { var d = new Date(), p = hhmm.split(':'); d.setDate(d.getDate() + dayOffset); d.setHours(+p[0], +p[1], 0, 0); return d; }
  function minutesAgo(m) { return new Date(Date.now() - m * 60000); }
  function same(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }

  // writes one stock ledger row (same fields as Stock.record in stock.js)
  function record(o) {
    return DB.add('stockMovements', { batchId: o.batchId, medicineId: o.medicineId, movementType: o.type, qtyChangeUnits: o.qty,
      referenceTable: o.refTable || '', referenceId: o.refId || '', userId: o.userId || '', createdAt: o.createdAt, demo: o.demo });
  }

  var STRENGTH = { 'Panadol 500mg': '500mg', 'Brufen 400mg': '400mg', 'Disprin 300mg': '300mg', 'Calpol Syrup 120mg': '120mg/5ml', 'Amoxil 500mg': '500mg',
    'Augmentin 625mg': '625mg', 'Ventolin Inhaler 100mcg': '100mcg', 'Nexum 20mg': '20mg', 'Risek 20mg': '20mg', 'Flagyl 400mg': '400mg', 'Cefix 400mg': '400mg',
    'Voltral 50mg': '50mg', 'Ponstan Forte 500mg': '500mg', 'Zyrtec 10mg': '10mg', 'Ciproxin 500mg': '500mg', 'Voltral Injection 75mg': '75mg' };
  var CATS = ['Tablets', 'Capsules', 'Syrups', 'Injections', 'Ointments and Creams', 'Drops', 'Others'];
  // name, generic, company, category, form, pack, units per pack, loose unit, price per pack, minimum packs
  var MEDS = [
    ['Panadol 500mg', 'Paracetamol', 'GSK', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 60, 20],
    ['Brufen 400mg', 'Ibuprofen', 'Abbott', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 90, 15],
    ['Disprin 300mg', 'Aspirin', 'Reckitt', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 40, 10],
    ['Calpol Syrup 120mg', 'Paracetamol', 'GSK', 'Syrups', 'Syrup', 'Bottle', 1, '', 95, 10],
    ['Amoxil 500mg', 'Amoxicillin', 'GSK', 'Capsules', 'Capsule', 'Strip', 8, 'Capsule', 210, 10],
    ['Augmentin 625mg', 'Amoxicillin + Clavulanic Acid', 'GSK', 'Tablets', 'Tablet', 'Strip', 6, 'Tablet', 520, 8],
    ['Ventolin Inhaler 100mcg', 'Salbutamol', 'GSK', 'Others', 'Other', 'Pack', 1, '', 480, 5],
    ['Arinac Forte', 'Ibuprofen + Pseudoephedrine', 'Abbott', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 85, 15],
    ['Surbex Z', 'Multivitamin + Zinc', 'Abbott', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 220, 10],
    ['Nexum 20mg', 'Esomeprazole', 'Getz Pharma', 'Tablets', 'Tablet', 'Strip', 14, 'Tablet', 480, 8],
    ['Risek 20mg', 'Omeprazole', 'Getz Pharma', 'Capsules', 'Capsule', 'Strip', 14, 'Capsule', 330, 8],
    ['Flagyl 400mg', 'Metronidazole', 'Sanofi', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 110, 10],
    ['Cefix 400mg', 'Cefixime', 'Searle', 'Capsules', 'Capsule', 'Strip', 5, 'Capsule', 640, 6],
    ['Voltral 50mg', 'Diclofenac', 'Novartis', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 120, 10],
    ['Ponstan Forte 500mg', 'Mefenamic Acid', 'Pfizer', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 115, 10],
    ['Zyrtec 10mg', 'Cetirizine', 'UCB', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 130, 10],
    ['ORS Sachet', 'Oral Rehydration Salts', 'Searle', 'Others', 'Powder', 'Sachet', 1, '', 25, 30],
    ['Betadine Ointment 20g', 'Povidone Iodine', 'Mundipharma', 'Ointments and Creams', 'Ointment', 'Tube', 1, '', 160, 6],
    ['Canesten Cream 20g', 'Clotrimazole', 'Bayer', 'Ointments and Creams', 'Cream', 'Tube', 1, '', 290, 5],
    ['Maxitrol Eye Drops 5ml', 'Dexamethasone + Neomycin + Polymyxin B', 'Alcon', 'Drops', 'Drops', 'Bottle', 1, '', 380, 4],
    ['Ciproxin 500mg', 'Ciprofloxacin', 'Bayer', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 420, 6],
    ['Neurobion Injection', 'Vitamin B Complex', 'Merck', 'Injections', 'Injection', 'Box', 1, '', 310, 5],
    ['Voltral Injection 75mg', 'Diclofenac', 'Novartis', 'Injections', 'Injection', 'Box', 1, '', 190, 5],
    ['Gaviscon Syrup 150ml', 'Sodium Alginate', 'Reckitt', 'Syrups', 'Syrup', 'Bottle', 1, '', 520, 4],
    ['Benadryl Syrup 120ml', 'Diphenhydramine', 'Johnson and Johnson', 'Syrups', 'Syrup', 'Bottle', 1, '', 210, 6],
    // same-salt medicines, so Substitutes has something to show (last value = strength)
    ['Paracip 500mg', 'Paracetamol', 'Cipla', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 45, 10, '500mg'],
    ['Febrol 500mg', 'Paracetamol', 'Hilton Pharma', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 40, 10, '500mg'],
    ['Febrol Syrup 120mg', 'Paracetamol', 'Hilton Pharma', 'Syrups', 'Syrup', 'Bottle', 1, '', 80, 6, '120mg/5ml'],
    ['Calpol 6 Plus Syrup', 'Paracetamol', 'GSK', 'Syrups', 'Syrup', 'Bottle', 1, '', 130, 4, '250mg/5ml'],
    ['Ibufen 400mg', 'Ibuprofen', 'Getz Pharma', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 70, 10, '400mg'],
    ['Clavam 625mg', 'Amoxicillin + Clavulanic Acid', 'Getz Pharma', 'Tablets', 'Tablet', 'Strip', 6, 'Tablet', 430, 6, '625mg'],
    ['Esso 20mg', 'Esomeprazole', 'Hilton Pharma', 'Tablets', 'Tablet', 'Strip', 14, 'Tablet', 400, 8, '20mg'],
    ['Lexotanil 3mg', 'Bromazepam', 'Martin Dow', 'Tablets', 'Tablet', 'Strip', 10, 'Tablet', 160, 5, '3mg'],
    ['Tramal 50mg', 'Tramadol', 'Searle', 'Capsules', 'Capsule', 'Strip', 10, 'Capsule', 280, 5, '50mg']
  ];
  var RX_ONLY = { 'Amoxil 500mg': 1, 'Augmentin 625mg': 1, 'Cefix 400mg': 1, 'Ciproxin 500mg': 1, 'Flagyl 400mg': 1, 'Maxitrol Eye Drops 5ml': 1, 'Clavam 625mg': 1 };
  var CTRL_MEDS = { 'Lexotanil 3mg': 1, 'Tramal 50mg': 1 };
  // medicine -> batches: [batch no, packs now, loose now, days to expiry, purchase price as share of sale price]
  var BATCHES = {
    'Panadol 500mg': [['PN-2503', 34, 0, 420, .7], ['PN-2410', 2, 4, 25, .7]],
    'Brufen 400mg': [['BR-2504', 12, 0, 380, .72]],
    'Disprin 300mg': [['DS-2505', 25, 0, 330, .7], ['DS-2409', 10, 0, 25, .7], ['DS-2310', 0, 0, -60, .7]],
    'Calpol Syrup 120mg': [['CP-2506', 6, 0, 300, .72]],
    'Amoxil 500mg': [['AX-2412', 8, 0, 12, .7], ['AX-2507', 20, 0, 500, .7]],
    'Augmentin 625mg': [['AG-2504', 14, 2, 360, .72]],
    'Ventolin Inhaler 100mcg': [['VN-2508', 2, 0, 420, .75]],
    'Arinac Forte': [['AR-2505', 40, 0, 400, .7]],
    'Surbex Z': [['SZ-2504', 18, 5, 350, .7]],
    'Risek 20mg': [['RK-2506', 24, 0, 450, .72]],
    'Flagyl 400mg': [['FL-2406', 5, 0, -20, .7], ['FL-2507', 10, 0, 380, .7]],
    'Cefix 400mg': [['CF-2505', 12, 0, 300, .72]],
    'Voltral 50mg': [['VT-2505', 30, 0, 400, .7]],
    'Ponstan Forte 500mg': [['PS-2506', 22, 0, 420, .7]],
    'Zyrtec 10mg': [['ZY-2504', 16, 0, 330, .7]],
    'ORS Sachet': [['OR-2410', 60, 0, -5, .65], ['OR-2508', 200, 0, 500, .65]],
    'Betadine Ointment 20g': [['BT-2412', 10, 0, 28, .7]],
    'Canesten Cream 20g': [['CN-2507', 9, 0, 380, .72]],
    'Maxitrol Eye Drops 5ml': [['MX-2408', 0, 0, 200, .72]],
    'Ciproxin 500mg': [['CX-2506', 14, 0, 420, .72]],
    'Neurobion Injection': [['NB-2411', 12, 0, 6, .7], ['NB-2509', 10, 0, 520, .7]],
    'Voltral Injection 75mg': [['VI-2505', 25, 0, 400, .7]],
    'Gaviscon Syrup 150ml': [['GV-2506', 7, 0, 360, .72]],
    'Benadryl Syrup 120ml': [['BN-2505', 15, 0, 300, .72]],
    'Paracip 500mg': [['PC-2506', 30, 0, 380, .7]], 'Febrol 500mg': [['FB-2505', 25, 0, 340, .7]], 'Febrol Syrup 120mg': [['FS-2506', 12, 0, 300, .7]],
    'Calpol 6 Plus Syrup': [['C6-2507', 8, 0, 320, .72]], 'Ibufen 400mg': [['IB-2506', 18, 0, 360, .7]], 'Clavam 625mg': [['CL-2505', 10, 0, 350, .72]],
    'Esso 20mg': [['ES-2507', 12, 0, 400, .7]],
    'Lexotanil 3mg': [['LX-2506', 10, 0, 400, .72]],
    'Tramal 50mg': [['TR-2505', 8, 0, 360, .72]]
  };
  var CUSTOMERS = [['Ahmed Khan', 20000], ['Bilal Ali', 5000], ['Sana Bibi', 5000], ['Hamza Traders', 50000], ['Fatima Noor', 5000], ['Usman Ghani', 10000]];
  // when (Date), customer name or null, payment method, discount, items [medicine, 'p' pack or 'l' loose, quantity]
  function salesPlan() {
    return [
      { when: at(-5, '13:15'), cust: 'Ahmed Khan', pay: 'credit', disc: 0, items: [['Ventolin Inhaler 100mcg', 'p', 1], ['Ciproxin 500mg', 'p', 1]] },
      { when: at(-4, '15:30'), cust: null, pay: 'cash', disc: 0, items: [['Arinac Forte', 'p', 2], ['Ponstan Forte 500mg', 'p', 1]] },
      { when: at(-3, '12:00'), cust: 'Usman Ghani', pay: 'credit', disc: 0, items: [['Betadine Ointment 20g', 'p', 2], ['Canesten Cream 20g', 'p', 1]] },
      { when: at(-2, '10:30'), cust: null, pay: 'cash', disc: 0, items: [['Cefix 400mg', 'p', 1], ['Voltral 50mg', 'p', 2]] },
      { when: at(-2, '16:10'), cust: 'Hamza Traders', pay: 'credit', disc: 100, items: [['Panadol 500mg', 'p', 10], ['Brufen 400mg', 'p', 5], ['ORS Sachet', 'p', 20], ['Augmentin 625mg', 'p', 5]] },
      { when: at(-1, '11:20'), cust: null, pay: 'cash', disc: 0, items: [['Zyrtec 10mg', 'p', 1], ['Panadol 500mg', 'p', 1]] },
      { when: at(-1, '14:05'), cust: 'Sana Bibi', pay: 'credit', disc: 0, items: [['Benadryl Syrup 120ml', 'p', 1], ['Gaviscon Syrup 150ml', 'p', 1]] },
      { when: at(-1, '17:40'), cust: null, pay: 'card', disc: 0, items: [['Risek 20mg', 'p', 1], ['Flagyl 400mg', 'p', 1]] },
      { when: minutesAgo(45), cust: null, pay: 'cash', disc: 0, items: [['Panadol 500mg', 'p', 2], ['Calpol Syrup 120mg', 'p', 1]], returnFirst: true },
      { when: minutesAgo(25), cust: 'Ahmed Khan', pay: 'credit', disc: 0, items: [['Augmentin 625mg', 'p', 2], ['Surbex Z', 'p', 1]] },
      { when: minutesAgo(10), cust: null, pay: 'cash', disc: 10, items: [['Brufen 400mg', 'l', 6], ['Disprin 300mg', 'l', 4], ['ORS Sachet', 'p', 3]] }
    ];
  }

  Demo.isLoaded = async function () { return (await DB.find('medicines', function (r) { return r.demo; })).length > 0; };
  Demo.counts = async function () {
    var o = {};
    for (var i = 0; i < COLS.length; i++) o[COLS[i]] = (await DB.find(COLS[i], function (r) { return r.demo; })).length;
    return o;
  };

  Demo.seed = async function () {
    if (await Demo.isLoaded()) return { skipped: true };
    try { return await Demo._seed(); }
    catch (e) { try { await Demo.remove(); } catch (x) { /* nothing more to do */ } throw e; }
  };
  Demo._seed = async function () {
    var me = await Auth.current(), uid = me ? me.id : '';
    var T = { cats: 0 }, i, j;
    // categories (reuse a real one with the same name)
    var oldCats = await DB.all('categories'), catId = {};
    for (i = 0; i < CATS.length; i++) {
      var ex = oldCats.filter(function (c) { return same(c.name, CATS[i]); })[0];
      catId[CATS[i]] = ex ? ex.id : (await DB.add('categories', { name: CATS[i], demo: true })).id;
    }
    // medicines
    var oldMeds = await DB.all('medicines'), med = {};
    for (i = 0; i < MEDS.length; i++) {
      var m = MEDS[i], nm = m[0];
      if (oldMeds.some(function (o) { return same(o.name, nm) && same(o.manufacturer, m[2]); })) nm = nm + ' (demo)';
      var allow = m[6] > 1;
      var isCtrl = !!CTRL_MEDS[m[0]], reqRx = isCtrl || !!RX_ONLY[m[0]];
      var rec = await DB.add('medicines', { name: nm, generic: m[1], strength: m[10] !== undefined ? m[10] : (STRENGTH[m[0]] || ''), categoryId: catId[m[3]], manufacturer: m[2], form: m[4], packLabel: m[5],
        unitsPerPack: m[6], looseLabel: allow ? m[7] : '', allowLoose: allow, salePrice: m[8], loosePrice: allow ? r2(m[8] / m[6]) : null,
        minStock: m[9], barcode: '8964000' + (100 + i), requiresPrescription: reqRx, isControlled: isCtrl, demo: true });
      med[m[0]] = rec;
    }
    // batches (quantity is what is on the shelf now)
    var batches = {}, allBatches = [], names = Object.keys(BATCHES);
    for (i = 0; i < names.length; i++) {
      var md = med[names[i]], upp = md.unitsPerPack; batches[names[i]] = [];
      for (j = 0; j < BATCHES[names[i]].length; j++) {
        var b = BATCHES[names[i]][j];
        var br = await DB.add('batches', { medicineId: md.id, batchNo: b[0], expiry: expiryIn(b[3]), qty: b[1] * upp + b[2],
          purchasePrice: r2(md.salePrice * b[4]), demo: true, createdAt: at(-30, '09:00').toISOString() });
        br.days = b[3]; br.med = md; batches[names[i]].push(br); allBatches.push(br);
      }
    }
    // customers
    var cust = {};
    for (i = 0; i < CUSTOMERS.length; i++) {
      cust[CUSTOMERS[i][0]] = await DB.add('customers', { name: CUSTOMERS[i][0], phone: '0300-000000' + (i + 1), address: 'Hujra Shah Muqeem',
        creditLimit: CUSTOMERS[i][1], balance: 0, demo: true });
    }
    // two bills on hold (cart lines are saved without a batch; price is per pack or per loose unit)
    var holds = [
      { cust: null, note: 'Customer went to get cash', mins: 35, items: [['Panadol 500mg', 'pack', 2], ['Zyrtec 10mg', 'pack', 1]] },
      { cust: 'Ahmed Khan', note: '', mins: 12, items: [['Augmentin 625mg', 'pack', 1], ['Calpol Syrup 120mg', 'pack', 1], ['Brufen 400mg', 'loose', 4]] }
    ];
    for (i = 0; i < holds.length; i++) {
      var hb = holds[i], when = minutesAgo(hb.mins).toISOString();
      var held = await DB.add('heldBills', { holdNumber: await DB.nextNumber('held'), customerId: hb.cust ? cust[hb.cust].id : null, note: hb.note, userId: uid, demo: true, createdAt: when });
      for (j = 0; j < hb.items.length; j++) {
        var hm = med[hb.items[j][0]], hp = hb.items[j][1] === 'pack';
        await DB.add('heldBillItems', { heldBillId: held.id, medicineId: hm.id, qtyUnits: hp ? hb.items[j][2] * hm.unitsPerPack : hb.items[j][2], soldAs: hb.items[j][1],
          unitPrice: hp ? hm.salePrice : hm.loosePrice, demo: true, createdAt: when });
      }
    }
    // sales (oldest first so invoice numbers go up with time)
    var plan = salesPlan().sort(function (a, b) { return a.when - b.when; });
    var events = [], ledgerEv = [], returnsMade = 0;
    for (i = 0; i < plan.length; i++) {
      var sp = plan[i], lines = [], subtotal = 0, cost = 0;
      for (j = 0; j < sp.items.length; j++) {
        var it = sp.items[j], mm = med[it[0]], bt = batches[it[0]].filter(function (x) { return x.days >= 0; })[0];
        var units = it[1] === 'p' ? it[2] * mm.unitsPerPack : it[2], price = it[1] === 'p' ? mm.salePrice : mm.loosePrice;
        var line = r2(price * it[2]), lcost = r2(bt.purchasePrice / mm.unitsPerPack * units);
        lines.push({ mm: mm, bt: bt, units: units, as: it[1] === 'p' ? 'pack' : 'loose', price: price, line: line, cost: lcost });
        subtotal += line; cost += lcost;
      }
      var total = r2(subtotal - sp.disc);
      var sale = await DB.add('sales', { invoice: await DB.nextNumber('invoice'), date: sp.when.toISOString(), customerId: sp.cust ? cust[sp.cust].id : null,
        subtotal: r2(subtotal), discount: sp.disc, total: total, profit: r2(total - cost), status: 'completed', userId: uid, demo: true, createdAt: sp.when.toISOString() });
      await DB.add('salePayments', { saleId: sale.id, method: sp.pay, amount: total, demo: true, createdAt: sp.when.toISOString() });
      for (j = 0; j < lines.length; j++) {
        var L = lines[j];
        var si = await DB.add('saleItems', { saleId: sale.id, medicineId: L.mm.id, batchId: L.bt.id, qtyUnits: L.units, soldAs: L.as, unitPrice: L.price,
          lineDiscount: 0, lineTotal: L.line, costPrice: L.cost, demo: true, createdAt: sp.when.toISOString() });
        events.push({ time: sp.when.getTime(), batchId: L.bt.id, medicineId: L.mm.id, type: 'sale', delta: -L.units, refTable: 'sales', refId: sale.id });
        if (sp.returnFirst && j === 0) {   // today's return: 1 strip of the first item
          var ru = L.mm.unitsPerPack, ramt = L.mm.salePrice, rcost = r2(L.bt.purchasePrice), rtime = minutesAgo(5);
          var ret = await DB.add('returns', { returnNumber: await DB.nextNumber('saleReturn'), saleId: sale.id, date: rtime.toISOString(), amount: ramt,
            profit: r2(ramt - rcost), refundMethod: 'cash', reason: 'Customer changed mind', userId: uid, demo: true, createdAt: rtime.toISOString() });
          await DB.add('returnItems', { returnId: ret.id, saleItemId: si.id, qtyUnits: ru, amount: ramt, demo: true, createdAt: rtime.toISOString() });
          events.push({ time: rtime.getTime(), batchId: L.bt.id, medicineId: L.mm.id, type: 'sale_return', delta: ru, refTable: 'returns', refId: ret.id });
          returnsMade++;
        }
      }
      if (sp.cust && sp.pay === 'credit') ledgerEv.push({ time: sp.when.getTime(), cust: sp.cust, type: 'credit_sale', amount: total, saleId: sale.id, note: 'Credit sale ' + sale.invoice });
    }
    // customer payments
    ledgerEv.push({ time: at(-2, '18:00').getTime(), cust: 'Ahmed Khan', type: 'payment', amount: 500, saleId: null, note: 'Payment received' });
    ledgerEv.push({ time: at(-1, '12:30').getTime(), cust: 'Hamza Traders', type: 'payment', amount: 2000, saleId: null, note: 'Payment received' });
    ledgerEv.sort(function (a, b) { return a.time - b.time; });
    var bal = {};
    for (i = 0; i < ledgerEv.length; i++) {
      var le = ledgerEv[i]; bal[le.cust] = r2((bal[le.cust] || 0) + (le.type === 'payment' ? -le.amount : le.amount));
      await DB.add('customerLedger', { customerId: cust[le.cust].id, entryType: le.type, amount: le.amount, saleId: le.saleId, balanceAfter: bal[le.cust],
        note: le.note, entryDate: new Date(le.time).toISOString(), userId: uid, demo: true, createdAt: new Date(le.time).toISOString() });
    }
    for (i = 0; i < CUSTOMERS.length; i++) await DB.update('customers', cust[CUSTOMERS[i][0]].id, { balance: bal[CUSTOMERS[i][0]] || 0 });
    // stock adjustments (history) - quantities before/after are worked out from the ledger below
    var adjPlan = [
      { med: 'Brufen 400mg', batch: 0, delta: -10, type: 'damage', reason: 'Strip got wet, not sellable', when: at(-3, '10:00') },
      { med: 'Surbex Z', batch: 0, delta: 10, type: 'correction', reason: 'Counted one extra strip on the shelf', when: at(-2, '11:00') },
      { med: 'Calpol Syrup 120mg', batch: 0, delta: -1, type: 'damage', reason: 'Bottle broken', when: at(-1, '09:30') },
      { med: 'Disprin 300mg', batch: 2, delta: -30, type: 'disposal', reason: 'Expired', when: at(-10, '10:00') }
    ];
    adjPlan.forEach(function (a) { var bt = batches[a.med][a.batch]; events.push({ time: a.when.getTime(), batchId: bt.id, medicineId: med[a.med].id, type: 'adjust', delta: a.delta, adj: a }); });
    // opening stock = what is on the shelf now minus every later change, so the ledger always adds up
    var net = {}; events.forEach(function (e) { net[e.batchId] = (net[e.batchId] || 0) + e.delta; });
    var run = {};
    for (i = 0; i < allBatches.length; i++) {
      var ab = allBatches[i], open = ab.qty - (net[ab.id] || 0);
      if (open < 0) throw new Error('Demo data check failed for batch ' + ab.batchNo);
      run[ab.id] = open;
      if (open > 0) await record({ batchId: ab.id, medicineId: ab.medicineId, type: 'opening', qty: open, refTable: 'batches', refId: ab.id, userId: uid, demo: true, createdAt: at(-30, '09:00').toISOString() });
    }
    events.sort(function (a, b) { return a.time - b.time; });
    for (i = 0; i < events.length; i++) {
      var ev = events[i], before = run[ev.batchId]; run[ev.batchId] = before + ev.delta;
      if (ev.type === 'adjust') {
        var a = ev.adj, adj = await DB.add('stockAdjustments', { batchId: ev.batchId, medicineId: ev.medicineId, adjustmentType: a.type, qtyChangeUnits: ev.delta,
          qtyBefore: before, qtyAfter: run[ev.batchId], reason: a.reason, userId: uid, demo: true, createdAt: a.when.toISOString() });
        await record({ batchId: ev.batchId, medicineId: ev.medicineId, type: a.type === 'disposal' ? 'disposal' : 'adjustment', qty: ev.delta,
          refTable: 'stockAdjustments', refId: adj.id, userId: uid, demo: true, createdAt: a.when.toISOString() });
      } else {
        await record({ batchId: ev.batchId, medicineId: ev.medicineId, type: ev.type, qty: ev.delta, refTable: ev.refTable, refId: ev.refId, userId: uid, demo: true, createdAt: new Date(ev.time).toISOString() });
      }
    }
    // prescriptions & controlled drug register logs
    var rxPlan = [
      { cust: 'Ahmed Khan', age: '42 yrs', gender: 'Male', cnic: '35302-4418921-1', doc: 'Dr. Tariq Mahmood', pmdc: '45812-P', clinic: 'Al-Shifa Clinic, Hujra', diag: 'Acute pharyngitis',
        date: ymd(at(-1, '10:00')), valid: expiryIn(14), refillsAllowed: 1, refillsUsed: 0, status: 'pending', lastDispensedAt: null,
        items: [
          { med: 'Augmentin 625mg', as: 'pack', qty: 2, disp: 0, dos: '1 tab', freq: 'BD (Twice daily)', dur: '5 days', inst: 'After meals' },
          { med: 'Panadol 500mg', as: 'pack', qty: 1, disp: 0, dos: '1-2 tabs', freq: 'SOS (As needed)', dur: '5 days', inst: 'For fever or pain' }
        ] },
      { cust: 'Sana Bibi', age: '34 yrs', gender: 'Female', cnic: '35302-7721034-2', doc: 'Dr. Ayesha Siddiqui', pmdc: '61209-P', clinic: 'City Care Hospital', diag: 'Post-op pain & anxiety',
        date: ymd(at(-2, '11:30')), valid: expiryIn(7), refillsAllowed: 0, refillsUsed: 0, status: 'partial', lastDispensedAt: at(-2, '12:15').toISOString(),
        items: [
          { med: 'Tramal 50mg', as: 'pack', qty: 1, disp: 10, dos: '1 cap', freq: 'BD (Twice daily)', dur: '5 days', inst: 'After meals' },
          { med: 'Risek 20mg', as: 'pack', qty: 1, disp: 0, dos: '1 cap', freq: 'OD (Once daily)', dur: '14 days', inst: 'Before breakfast' }
        ] },
      { cust: 'Usman Ghani', age: '56 yrs', gender: 'Male', cnic: '35302-1190452-3', doc: 'Dr. Kamran Haider', pmdc: '38904-P', clinic: 'Hujra Medical Centre', diag: 'Insomnia / stress',
        date: ymd(at(-5, '16:00')), valid: expiryIn(25), refillsAllowed: 2, refillsUsed: 0, status: 'dispensed', lastDispensedAt: at(-5, '16:30').toISOString(),
        items: [
          { med: 'Lexotanil 3mg', as: 'pack', qty: 1, disp: 10, dos: '1 tab', freq: 'HS (At bedtime)', dur: '10 days', inst: 'Take at night' }
        ] }
    ];
    var seededRxs = [];
    for (i = 0; i < rxPlan.length; i++) {
      var rp = rxPlan[i], cu = cust[rp.cust];
      var rxRec = await DB.add('prescriptions', {
        rxNo: await DB.nextNumber('rx'), customerId: cu ? cu.id : null, patientName: rp.cust, patientAge: rp.age, patientGender: rp.gender,
        patientPhone: cu ? cu.phone : '', patientCnic: rp.cnic, doctorName: rp.doc, doctorPmdc: rp.pmdc, clinicName: rp.clinic,
        rxDate: rp.date, validUntil: rp.valid, diagnosis: rp.diag, notes: '', refillsAllowed: rp.refillsAllowed, refillsUsed: rp.refillsUsed,
        status: rp.status, lastDispensedAt: rp.lastDispensedAt, saleIds: [], userId: uid, demo: true, createdAt: rp.date + 'T10:00:00.000Z'
      });
      seededRxs.push(rxRec);
      for (j = 0; j < rp.items.length; j++) {
        var ri = rp.items[j], rm = med[ri.med], u = ri.as === 'pack' ? ri.qty * rm.unitsPerPack : ri.qty;
        await DB.add('prescriptionItems', {
          prescriptionId: rxRec.id, medicineId: rm.id, medicineName: rm.name, dosage: ri.dos, frequency: ri.freq, duration: ri.dur,
          soldAs: ri.as, qty: ri.qty, qtyUnits: u, dispensedUnits: ri.disp, instructions: ri.inst, demo: true
        });
      }
    }
    var ctrlLogs = [
      { rx: seededRxs[1], med: med['Tramal 50mg'], batch: batches['Tramal 50mg'][0], date: ymd(at(-2, '12:15')), qty: 1, as: 'pack', doc: 'Dr. Ayesha Siddiqui', pmdc: '61209-P', pat: 'Sana Bibi', cnic: '35302-7721034-2', phone: cust['Sana Bibi'].phone },
      { rx: seededRxs[2], med: med['Lexotanil 3mg'], batch: batches['Lexotanil 3mg'][0], date: ymd(at(-5, '16:30')), qty: 1, as: 'pack', doc: 'Dr. Kamran Haider', pmdc: '38904-P', pat: 'Usman Ghani', cnic: '35302-1190452-3', phone: cust['Usman Ghani'].phone }
    ];
    for (i = 0; i < ctrlLogs.length; i++) {
      var cl = ctrlLogs[i];
      await DB.add('controlledDrugLogs', {
        entryDate: cl.date, medicineId: cl.med.id, medicineName: cl.med.name, batchId: cl.batch.id, batchNo: cl.batch.batchNo,
        soldAs: cl.as, qty: cl.qty, qtyUnits: cl.qty * cl.med.unitsPerPack, prescriptionId: cl.rx.id, rxNo: cl.rx.rxNo,
        saleId: null, invoice: '', patientName: cl.pat, patientCnic: cl.cnic, patientPhone: cl.phone, patientAddress: 'Hujra Shah Muqeem',
        doctorName: cl.doc, doctorPmdc: cl.pmdc, entryType: 'manual', notes: 'Demo controlled drug log', userId: uid, demo: true, createdAt: cl.date + 'T12:00:00.000Z'
      });
    }
    await DB.setSetting('demoSeeded', true);
    return { medicines: MEDS.length, batches: allBatches.length, customers: CUSTOMERS.length, sales: plan.length, returns: returnsMade, adjustments: adjPlan.length, prescriptions: rxPlan.length };
  };
  // Removes the demo data AND anything created from it (for example test sales of demo medicines). Your own data stays.
  Demo.remove = async function () {
    function ids(list) { var o = {}; list.forEach(function (r) { o[r.id] = 1; }); return o; }
    var meds = await DB.all('medicines'), demoMed = ids(meds.filter(function (m) { return m.demo; }));
    var custs = await DB.all('customers'), demoCust = ids(custs.filter(function (c) { return c.demo; }));
    var batches = await DB.all('batches'), demoBatch = ids(batches.filter(function (b) { return b.demo || demoMed[b.medicineId]; }));
    var items = await DB.all('saleItems'), sales = await DB.all('sales');
    var demoSale = {};
    sales.forEach(function (s) { if (s.demo || (s.customerId && demoCust[s.customerId])) demoSale[s.id] = 1; });
    items.forEach(function (x) { if (demoMed[x.medicineId] || demoBatch[x.batchId]) demoSale[x.saleId] = 1; });
    var rets = await DB.all('returns'), demoRet = {};
    rets.forEach(function (r) { if (r.demo || demoSale[r.saleId]) demoRet[r.id] = 1; });
    var n = {};
    var heldGone = {};
    (await DB.all('heldBills')).forEach(function (h) { if (h.demo || (h.customerId && demoCust[h.customerId])) heldGone[h.id] = 1; });
    (await DB.all('heldBillItems')).forEach(function (x) { if (demoMed[x.medicineId]) heldGone[x.heldBillId] = 1; });
    n.heldBillItems = await DB.removeWhere('heldBillItems', function (r) { return r.demo || heldGone[r.heldBillId] || demoMed[r.medicineId]; });
    n.heldBills = await DB.removeWhere('heldBills', function (r) { return heldGone[r.id]; });
    if (!(await DB.all('heldBills')).length) await DB.resetNumber('held');
    var rxGone = {};
    (await DB.all('prescriptions')).forEach(function (rx) { if (rx.demo || (rx.customerId && demoCust[rx.customerId])) rxGone[rx.id] = 1; });
    n.controlledDrugLogs = await DB.removeWhere('controlledDrugLogs', function (r) { return r.demo || demoMed[r.medicineId] || (r.prescriptionId && rxGone[r.prescriptionId]); });
    n.prescriptionItems = await DB.removeWhere('prescriptionItems', function (r) { return r.demo || rxGone[r.prescriptionId] || demoMed[r.medicineId]; });
    n.prescriptions = await DB.removeWhere('prescriptions', function (r) { return rxGone[r.id]; });
    if (!(await DB.all('prescriptions')).length) await DB.resetNumber('rx');
    n.returnItems = await DB.removeWhere('returnItems', function (r) { return r.demo || demoRet[r.returnId]; });
    n.returns = await DB.removeWhere('returns', function (r) { return demoRet[r.id]; });
    n.salePayments = await DB.removeWhere('salePayments', function (r) { return r.demo || demoSale[r.saleId]; });
    n.saleItems = await DB.removeWhere('saleItems', function (r) { return r.demo || demoSale[r.saleId] || demoMed[r.medicineId]; });
    n.sales = await DB.removeWhere('sales', function (r) { return demoSale[r.id]; });
    n.customerLedger = await DB.removeWhere('customerLedger', function (r) { return r.demo || demoCust[r.customerId] || (r.saleId && demoSale[r.saleId]); });
    n.stockMovements = await DB.removeWhere('stockMovements', function (r) { return r.demo || demoBatch[r.batchId]; });
    n.stockAdjustments = await DB.removeWhere('stockAdjustments', function (r) { return r.demo || demoBatch[r.batchId]; });
    n.batches = await DB.removeWhere('batches', function (r) { return demoBatch[r.id]; });
    n.medicines = await DB.removeWhere('medicines', function (r) { return demoMed[r.id]; });
    n.customers = await DB.removeWhere('customers', function (r) { return demoCust[r.id]; });
    var left = await DB.all('medicines'), used = {};
    left.forEach(function (m) { if (m.categoryId) used[m.categoryId] = 1; });
    n.categories = await DB.removeWhere('categories', function (r) { return r.demo && !used[r.id]; });
    if (!(await DB.all('sales')).length) { await DB.resetNumber('invoice'); await DB.resetNumber('saleReturn'); }
    return n;
  };
  w.Demo = Demo;
})(window);
