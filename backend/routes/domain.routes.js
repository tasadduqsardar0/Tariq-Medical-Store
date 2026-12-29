const express = require('express');
const {
  Medicine,
  Batch,
  Customer,
  Supplier,
  GoodsReceived,
  SupplierPayment,
  PurchaseReturn,
  Sale,
  SaleItem,
  SalePayment,
  SaleReturn,
  Expense,
  Prescription,
  PrescriptionItem,
  ControlledDrugLog,
  Counter,
  NUMBER_DEFAULTS
} = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

async function nextSeq(type) {
  const def = NUMBER_DEFAULTS[type];
  let doc = await Counter.findOneAndUpdate({ type }, { $inc: { seq: 1 } }, { new: true });
  if (!doc) {
    doc = await Counter.create({ type, prefix: def[0], seq: def[1] + 1 });
    return `${def[0]}${def[1]}`;
  }
  return `${doc.prefix}${doc.seq - 1}`;
}

// List prescriptions with nested items
router.get('/prescriptions', requireAuth, async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const rxs = await Prescription.find(filter).sort({ createdAt: -1 }).lean();
    const ids = rxs.map((r) => r._id);
    const items = await PrescriptionItem.find({ prescriptionId: { $in: ids } }).lean();
    const byRx = {};
    items.forEach((it) => {
      const k = String(it.prescriptionId);
      if (!byRx[k]) byRx[k] = [];
      byRx[k].push({ ...it, id: String(it._id) });
    });
    res.json(rxs.map((r) => ({ ...r, id: String(r._id), items: byRx[String(r._id)] || [] })));
  } catch (err) {
    next(err);
  }
});

// Create prescription + items
router.post('/prescriptions', requireAuth, async (req, res, next) => {
  try {
    const body = req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) return res.status(400).json({ error: 'Please add at least one prescribed medicine.' });

    const rxNo = await nextSeq('rx');
    const rx = await Prescription.create({
      ...body,
      rxNo,
      status: 'pending',
      refillsUsed: 0,
      userId: req.user._id
    });
    const createdItems = await PrescriptionItem.insertMany(
      items.map((it) => ({ ...it, prescriptionId: rx._id }))
    );
    res.status(201).json({ ...rx.toJSON(), items: createdItems.map((i) => i.toJSON()) });
  } catch (err) {
    next(err);
  }
});

// Start a refill on a dispensed prescription
router.post('/prescriptions/:id/refill', requireAuth, async (req, res, next) => {
  try {
    const rx = await Prescription.findById(req.params.id);
    if (!rx) return res.status(404).json({ error: 'Prescription not found.' });
    if (rx.status !== 'dispensed') {
      return res.status(400).json({ error: 'Only fully dispensed prescriptions can start a refill.' });
    }
    if ((rx.refillsUsed || 0) >= (rx.refillsAllowed || 0)) {
      return res.status(400).json({ error: 'No refills remaining on this prescription.' });
    }
    await PrescriptionItem.updateMany({ prescriptionId: rx._id }, { dispensedUnits: 0 });
    rx.status = 'pending';
    rx.refillsUsed = (rx.refillsUsed || 0) + 1;
    await rx.save();
    res.json(rx.toJSON());
  } catch (err) {
    next(err);
  }
});

// Controlled Drugs Register query
router.get('/controlled-drugs', requireAuth, async (req, res, next) => {
  try {
    const { from, to, medicineId } = req.query;
    const filter = {};
    if (medicineId) filter.medicineId = medicineId;
    if (from || to) {
      filter.entryDate = {};
      if (from) filter.entryDate.$gte = from;
      if (to) filter.entryDate.$lte = to;
    }
    const logs = await ControlledDrugLog.find(filter)
      .sort({ entryDate: -1, createdAt: -1 })
      .populate('medicineId', 'name generic strength packLabel looseLabel unitsPerPack')
      .populate('userId', 'name username');
    res.json(logs);
  } catch (err) {
    next(err);
  }
});

// Create controlled drug register log
router.post('/controlled-drugs', requireAuth, async (req, res, next) => {
  try {
    const body = req.body || {};
    const med = await Medicine.findById(body.medicineId);
    if (!med) return res.status(400).json({ error: 'Selected medicine was not found.' });
    const log = await ControlledDrugLog.create({
      ...body,
      medicineName: med.name,
      userId: req.user._id
    });
    res.status(201).json(log.toJSON());
  } catch (err) {
    next(err);
  }
});

// Dashboard KPIs summary
router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [todaySales, todayReturns, medicinesCount, batchesCount, pendingRxCount, controlledCount] = await Promise.all([
      Sale.find({ date: { $gte: startOfDay } }).lean(),
      SaleReturn.find({ date: { $gte: startOfDay } }).lean(),
      Medicine.countDocuments({ active: true }),
      Batch.countDocuments({ qty: { $gt: 0 } }),
      Prescription.countDocuments({ status: { $in: ['pending', 'partial'] } }),
      ControlledDrugLog.countDocuments()
    ]);

    const salesTotal = todaySales.reduce((s, r) => s + (r.total || 0), 0);
    const returnsTotal = todayReturns.reduce((s, r) => s + (r.amount || 0), 0);
    const netTodaySales = Math.round((salesTotal - returnsTotal) * 100) / 100;

    const payload = {
      todaySales: netTodaySales,
      medicinesCount,
      activeBatches: batchesCount,
      pendingPrescriptions: pendingRxCount,
      controlledLogsCount: controlledCount
    };
    if (req.user.role === 'owner') {
      const salesProfit = todaySales.reduce((s, r) => s + (r.profit || 0), 0);
      const returnsProfit = todayReturns.reduce((s, r) => s + (r.profit || 0), 0);
      payload.todayProfit = Math.round((salesProfit - returnsProfit) * 100) / 100;
    }
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

// Profit & Loss report (owner only)
router.get('/reports/profit-loss', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const dateFilter = {};
    if (from) dateFilter.$gte = new Date(`${from}T00:00:00.000Z`);
    if (to) dateFilter.$lte = new Date(`${to}T23:59:59.999Z`);

    const saleFilter = Object.keys(dateFilter).length ? { date: dateFilter } : {};
    const expFilter = {};
    if (from || to) {
      expFilter.expenseDate = {};
      if (from) expFilter.expenseDate.$gte = from;
      if (to) expFilter.expenseDate.$lte = to;
    }

    const [sales, returns, expenses] = await Promise.all([
      Sale.find(saleFilter).lean(),
      SaleReturn.find(saleFilter).lean(),
      Expense.find(expFilter).lean()
    ]);

    const grossSales = sales.reduce((s, x) => s + (x.total || 0), 0);
    const discounts = sales.reduce((s, x) => s + (x.discount || 0), 0);
    const grossProfit = sales.reduce((s, x) => s + (x.profit || 0), 0);
    const salesReturns = returns.reduce((s, x) => s + (x.amount || 0), 0);
    const returnProfit = returns.reduce((s, x) => s + (x.profit || 0), 0);
    const expensesTotal = expenses.reduce((s, x) => s + (x.amount || 0), 0);

    const netSales = Math.round((grossSales - salesReturns) * 100) / 100;
    const netProfitBeforeExp = Math.round((grossProfit - returnProfit) * 100) / 100;
    const netProfit = Math.round((netProfitBeforeExp - expensesTotal) * 100) / 100;

    res.json({
      grossSales,
      discounts,
      salesReturns,
      netSales,
      grossProfit: netProfitBeforeExp,
      expensesTotal,
      netProfit
    });
  } catch (err) {
    next(err);
  }
});

// Comprehensive Reports Hub overview (owner only)
router.get('/reports/overview', requireAuth, requireRole('owner'), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const dateFilter = {};
    if (from) dateFilter.$gte = new Date(`${from}T00:00:00.000Z`);
    if (to) dateFilter.$lte = new Date(`${to}T23:59:59.999Z`);
    const saleFilter = Object.keys(dateFilter).length ? { date: dateFilter } : {};

    const strFilter = (field) => {
      if (!from && !to) return {};
      const f = {};
      if (from) f.$gte = from;
      if (to) f.$lte = to;
      return { [field]: f };
    };

    const [
      sales, returns, expenses, meds, batches,
      customers, suppliers, grns, supPays, pRets, rxs, ctrlLogs
    ] = await Promise.all([
      Sale.find(saleFilter).lean(),
      SaleReturn.find(saleFilter).lean(),
      Expense.find(strFilter('expenseDate')).lean(),
      Medicine.find().lean(),
      Batch.find({ qty: { $gt: 0 } }).lean(),
      Customer.find().lean(),
      Supplier.find().lean(),
      GoodsReceived.find(strFilter('receivedOn')).lean(),
      SupplierPayment.find(strFilter('paidOn')).lean(),
      PurchaseReturn.find(strFilter('returnDate')).lean(),
      Prescription.find(strFilter('rxDate')).lean(),
      ControlledDrugLog.find(strFilter('entryDate')).lean()
    ]);

    const saleIds = sales.map((s) => s._id);
    const [saleItems, salePays] = await Promise.all([
      SaleItem.find({ saleId: { $in: saleIds } }).lean(),
      SalePayment.find({ saleId: { $in: saleIds } }).lean()
    ]);

    const medMap = {};
    meds.forEach((m) => { medMap[String(m._id)] = m; });

    const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
    const grossSales = r2(sales.reduce((s, x) => s + (x.total || 0), 0));
    const returnsAmount = r2(returns.reduce((s, x) => s + (x.amount || 0), 0));
    const netSales = r2(grossSales - returnsAmount);
    const grossProfit = r2(
      sales.reduce((s, x) => s + (x.profit || 0), 0) -
      returns.reduce((s, x) => s + (x.profit || 0), 0)
    );
    const expensesTotal = r2(expenses.reduce((s, x) => s + (x.amount || 0), 0));

    let sellableCost = 0;
    let sellableRetail = 0;
    const todayStr = new Date().toISOString().slice(0, 10);
    batches.forEach((b) => {
      const m = medMap[String(b.medicineId)];
      if (!m || (b.expiry && b.expiry < todayStr)) return;
      const upp = Math.max(1, m.unitsPerPack || 1);
      sellableRetail += (b.qty || 0) * ((m.salePrice || 0) / upp);
      if (b.purchasePrice != null) sellableCost += (b.qty || 0) * (b.purchasePrice / upp);
    });

    const topMap = {};
    saleItems.forEach((si) => {
      const k = String(si.medicineId);
      const m = medMap[k];
      if (!topMap[k]) topMap[k] = { medicineId: k, name: m ? m.name : 'Medicine', qtyUnits: 0, revenue: 0, profit: 0 };
      topMap[k].qtyUnits += si.qtyUnits || 0;
      topMap[k].revenue = r2(topMap[k].revenue + (si.lineTotal || 0));
      topMap[k].profit = r2(topMap[k].profit + ((si.lineTotal || 0) - (si.costPrice || 0)));
    });

    const payBreakdown = { cash: 0, card: 0, credit: 0 };
    salePays.forEach((p) => {
      if (payBreakdown[p.method] !== undefined) payBreakdown[p.method] = r2(payBreakdown[p.method] + (p.amount || 0));
    });

    res.json({
      sales: {
        invoiceCount: sales.length,
        returnCount: returns.length,
        grossSales,
        returnsAmount,
        netSales,
        grossProfit,
        expensesTotal,
        netProfit: r2(grossProfit - expensesTotal),
        payBreakdown,
        topMedicines: Object.values(topMap).sort((a, b) => b.revenue - a.revenue).slice(0, 20)
      },
      inventory: {
        medicinesCount: meds.length,
        sellableCost: r2(sellableCost),
        sellableRetail: r2(sellableRetail)
      },
      purchasing: {
        suppliersCount: suppliers.length,
        periodBought: r2(grns.reduce((s, x) => s + (x.total || 0), 0)),
        periodPaid: r2(supPays.reduce((s, x) => s + (x.amount || 0), 0)),
        periodReturned: r2(pRets.reduce((s, x) => s + (x.total || 0), 0))
      },
      customers: {
        customersCount: customers.length,
        totalReceivable: r2(customers.reduce((s, x) => s + Math.max(0, x.balance || 0), 0))
      },
      prescriptions: {
        totalRx: rxs.length,
        controlledEntries: ctrlLogs.length
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
