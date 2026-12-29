require('dotenv').config();
const crypto = require('crypto');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const {
  byCollection,
  NUMBER_DEFAULTS,
  User,
  Setting,
  Counter,
  ActivityLog,
  Notification,
  Category,
  Medicine,
  Batch,
  StockMovement,
  StockAdjustment,
  StockAudit,
  StockAuditItem,
  Customer,
  CustomerLedger,
  Sale,
  SaleItem,
  SalePayment,
  HeldBill,
  HeldBillItem,
  SaleReturn,
  ReturnItem,
  Doctor,
  Prescription,
  PrescriptionItem,
  ControlledDrugLog,
  Supplier,
  SupplierPayment,
  PurchaseOrder,
  PurchaseOrderItem,
  GoodsReceived,
  GoodsReceivedItem,
  PurchaseReturn,
  PurchaseReturnItem,
  CashRegister,
  CashEntry,
  Expense
} = require('../models');

function r2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function daysFromNowDate(days) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

function ymd(daysOffset = 0) {
  return daysFromNowDate(daysOffset).toISOString().slice(0, 10);
}

function isoAt(daysOffset, hour = 11, min = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, min, 0, 0);
  return d;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
  return { salt, hash };
}

function hashRecovery(code) {
  const salt = crypto.randomBytes(16).toString('hex');
  const norm = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const hash = crypto.createHash('sha256').update(`${salt}:${norm}`).digest('hex');
  return { salt, hash };
}

async function seedReal() {
  const conn = await connectDB();
  console.log('Connected to MongoDB:', conn.name, 'on', conn.host);

  const wipeAll = process.argv.includes('--fresh');
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0 && !wipeAll) {
    console.log('Database already contains data. Re-running with --fresh to replace all collections with clean real data...');
  }

  // Clear all 36 collections for a clean, relationally consistent real dataset
  for (const [colName, Model] of Object.entries(byCollection)) {
    await Model.deleteMany({});
  }
  console.log('Cleared existing records across all 36 collections.');

  // 1. Users (Owner + Staff)
  const ownerCred = hashPassword('Tariq@2026');
  const pharmCred = hashPassword('Staff@2026');
  const cashCred = hashPassword('Cashier@2026');

  const [owner, pharmacist, cashier] = await User.create([
    {
      name: 'Haji Tariq Mahmood',
      username: 'tariq_owner',
      role: 'owner',
      salt: ownerCred.salt,
      hash: ownerCred.hash,
      phone: '0300-6941201',
      email: 'tariq.mahmood@tariqmedical.pk',
      salary: 0,
      active: true,
      joinedAt: isoAt(-365, 9, 0),
      lastLoginAt: isoAt(0, 8, 45),
      demo: false
    },
    {
      name: 'Usman Farooq (Pharmacist)',
      username: 'usman_pharm',
      role: 'staff',
      salt: pharmCred.salt,
      hash: pharmCred.hash,
      phone: '0301-7458210',
      email: 'usman.farooq@tariqmedical.pk',
      salary: 45000,
      active: true,
      joinedAt: isoAt(-180, 9, 0),
      lastLoginAt: isoAt(0, 9, 5),
      demo: false
    },
    {
      name: 'Bilal Raza (Cashier)',
      username: 'bilal_cashier',
      role: 'staff',
      salt: cashCred.salt,
      hash: cashCred.hash,
      phone: '0321-4890312',
      email: 'bilal.raza@tariqmedical.pk',
      salary: 32000,
      active: true,
      joinedAt: isoAt(-90, 9, 0),
      lastLoginAt: isoAt(-1, 18, 15),
      demo: false
    }
  ]);

  // 2. Settings
  await Setting.create([
    { key: 'storeName', value: 'Tariq Medical Store' },
    { key: 'storeAddress', value: 'Main Bazaar, Hujra Shah Muqeem, Dist. Okara' },
    { key: 'storePhone', value: '044-4801122' },
    { key: 'storeLicenseNo', value: 'DSL-OKR-2026-0419' },
    { key: 'receiptFooter', value: 'Thank you for choosing Tariq Medical Store. Medicines once sold are returnable within 7 days with invoice.' },
    { key: 'nearExpiryDays', value: 30 },
    { key: 'defaultMinStock', value: 10 },
    { key: 'demoSeeded', value: false },
    { key: 'recovery', value: hashRecovery('TMS-9482-HUJRA') }
  ]);

  // 3. Categories
  const categories = await Category.create([
    { name: 'Tablets', description: 'Oral solid tablets and caplets', active: true, demo: false },
    { name: 'Capsules', description: 'Gelatin and enteric-coated capsules', active: true, demo: false },
    { name: 'Syrups & Suspensions', description: 'Pediatric and adult liquid oral formulations', active: true, demo: false },
    { name: 'Injections', description: 'IV/IM ampoules and vials', active: true, demo: false },
    { name: 'Ointments & Creams', description: 'Topical dermatological tubes', active: true, demo: false },
    { name: 'Eye & Ear Drops', description: 'Sterile ophthalmic and otic drops', active: true, demo: false },
    { name: 'Inhalers & Nebules', description: 'Respiratory inhalers and nebulizer solutions', active: true, demo: false },
    { name: 'OTC & Surgical', description: 'ORS sachets, bandages, syringes and wellness', active: true, demo: false }
  ]);
  const catByName = {};
  categories.forEach((c) => { catByName[c.name] = c; });

  // 4. Suppliers
  const suppliers = await Supplier.create([
    { name: 'Al-Noor Pharma Distributors', company: 'GSK / Abbott Authorized', phone: '0300-8412209', address: 'Plot 14, Medicine Market', city: 'Lahore', notes: 'Main distributor for GSK & Abbott lines', active: true },
    { name: 'Madina Healthcare Agencies', company: 'Getz / Searle / Sami', phone: '0322-6501188', address: 'Shop 7, Grain Market Road', city: 'Okara', notes: 'Same-day delivery to Hujra Shah Muqeem', active: true },
    { name: 'Lahore Medicos Wholesale', company: 'Novartis / Bayer / Pfizer', phone: '0333-4190876', address: 'Lohari Gate Medicine Bazaar', city: 'Lahore', notes: 'Antibiotics and controlled analgesics', active: true },
    { name: 'Sadiq Surgical & Wellness', company: 'Reckitt / Martin Dow', phone: '0304-7719234', address: 'Depalpur Chowk', city: 'Okara', notes: 'Inhalers, drips, and surgical consumables', active: true }
  ]);

  // 5. Medicines (Real Pakistani pharmacy inventory)
  const medSpecs = [
    { name: 'Panadol 500mg', generic: 'Paracetamol', strength: '500mg', cat: 'Tablets', mfg: 'GSK', form: 'Tablet', packLabel: 'Strip', upp: 10, looseLabel: 'Tablet', allowLoose: true, salePrice: 40, minStock: 25, barcode: '8964000100101', rx: false, ctrl: false, rack: 'A-01' },
    { name: 'Panadol Extra', generic: 'Paracetamol + Caffeine', strength: '500mg/65mg', cat: 'Tablets', mfg: 'GSK', form: 'Tablet', packLabel: 'Strip', upp: 10, looseLabel: 'Tablet', allowLoose: true, salePrice: 55, minStock: 20, barcode: '8964000100102', rx: false, ctrl: false, rack: 'A-01' },
    { name: 'Brufen 400mg', generic: 'Ibuprofen', strength: '400mg', cat: 'Tablets', mfg: 'Abbott', form: 'Tablet', packLabel: 'Strip', upp: 10, looseLabel: 'Tablet', allowLoose: true, salePrice: 95, minStock: 15, barcode: '8964000100103', rx: false, ctrl: false, rack: 'A-02' },
    { name: 'Augmentin 625mg', generic: 'Amoxicillin + Clavulanic Acid', strength: '625mg', cat: 'Tablets', mfg: 'GSK', form: 'Tablet', packLabel: 'Strip', upp: 6, looseLabel: 'Tablet', allowLoose: true, salePrice: 540, minStock: 10, barcode: '8964000100104', rx: true, ctrl: false, rack: 'B-01' },
    { name: 'Amoxil 500mg', generic: 'Amoxicillin', strength: '500mg', cat: 'Capsules', mfg: 'GSK', form: 'Capsule', packLabel: 'Strip', upp: 8, looseLabel: 'Capsule', allowLoose: true, salePrice: 220, minStock: 12, barcode: '8964000100105', rx: true, ctrl: false, rack: 'B-02' },
    { name: 'Risek 20mg', generic: 'Omeprazole', strength: '20mg', cat: 'Capsules', mfg: 'Getz Pharma', form: 'Capsule', packLabel: 'Strip', upp: 14, looseLabel: 'Capsule', allowLoose: true, salePrice: 350, minStock: 12, barcode: '8964000100106', rx: false, ctrl: false, rack: 'C-01' },
    { name: 'Nexum 40mg', generic: 'Esomeprazole', strength: '40mg', cat: 'Capsules', mfg: 'Getz Pharma', form: 'Capsule', packLabel: 'Strip', upp: 14, looseLabel: 'Capsule', allowLoose: true, salePrice: 560, minStock: 8, barcode: '8964000100107', rx: true, ctrl: false, rack: 'C-01' },
    { name: 'Flagyl 400mg', generic: 'Metronidazole', strength: '400mg', cat: 'Tablets', mfg: 'Sanofi', form: 'Tablet', packLabel: 'Strip', upp: 10, looseLabel: 'Tablet', allowLoose: true, salePrice: 115, minStock: 15, barcode: '8964000100108', rx: true, ctrl: false, rack: 'B-03' },
    { name: 'Cefix 400mg', generic: 'Cefixime', strength: '400mg', cat: 'Capsules', mfg: 'Searle', form: 'Capsule', packLabel: 'Strip', upp: 5, looseLabel: 'Capsule', allowLoose: true, salePrice: 650, minStock: 8, barcode: '8964000100109', rx: true, ctrl: false, rack: 'B-04' },
    { name: 'Ciproxin 500mg', generic: 'Ciprofloxacin', strength: '500mg', cat: 'Tablets', mfg: 'Bayer', form: 'Tablet', packLabel: 'Strip', upp: 10, looseLabel: 'Tablet', allowLoose: true, salePrice: 430, minStock: 8, barcode: '8964000100110', rx: true, ctrl: false, rack: 'B-04' },
    { name: 'Calpol Syrup 120mg', generic: 'Paracetamol', strength: '120mg/5ml', cat: 'Syrups & Suspensions', mfg: 'GSK', form: 'Syrup', packLabel: 'Bottle', upp: 1, looseLabel: '', allowLoose: false, salePrice: 110, minStock: 12, barcode: '8964000100111', rx: false, ctrl: false, rack: 'D-01' },
    { name: 'Gaviscon Syrup 150ml', generic: 'Sodium Alginate', strength: '150ml', cat: 'Syrups & Suspensions', mfg: 'Reckitt', form: 'Syrup', packLabel: 'Bottle', upp: 1, looseLabel: '', allowLoose: false, salePrice: 540, minStock: 6, barcode: '8964000100112', rx: false, ctrl: false, rack: 'D-02' },
    { name: 'Ventolin Inhaler 100mcg', generic: 'Salbutamol', strength: '100mcg', cat: 'Inhalers & Nebules', mfg: 'GSK', form: 'Other', packLabel: 'Pack', upp: 1, looseLabel: '', allowLoose: false, salePrice: 510, minStock: 6, barcode: '8964000100113', rx: true, ctrl: false, rack: 'E-01' },
    { name: 'Maxitrol Eye Drops 5ml', generic: 'Dexamethasone + Neomycin + Polymyxin B', strength: '5ml', cat: 'Eye & Ear Drops', mfg: 'Alcon', form: 'Drops', packLabel: 'Bottle', upp: 1, looseLabel: '', allowLoose: false, salePrice: 390, minStock: 5, barcode: '8964000100114', rx: true, ctrl: false, rack: 'E-03' },
    { name: 'Betadine Ointment 20g', generic: 'Povidone Iodine', strength: '10%', cat: 'Ointments & Creams', mfg: 'Mundipharma', form: 'Ointment', packLabel: 'Tube', upp: 1, looseLabel: '', allowLoose: false, salePrice: 175, minStock: 8, barcode: '8964000100115', rx: false, ctrl: false, rack: 'F-01' },
    { name: 'Voltral Injection 75mg', generic: 'Diclofenac Sodium', strength: '75mg/3ml', cat: 'Injections', mfg: 'Novartis', form: 'Injection', packLabel: 'Box', upp: 5, looseLabel: 'Ampoule', allowLoose: true, salePrice: 225, minStock: 6, barcode: '8964000100116', rx: true, ctrl: false, rack: 'G-01' },
    { name: 'ORS Sachet', generic: 'Oral Rehydration Salts', strength: '20.5g', cat: 'OTC & Surgical', mfg: 'Searle', form: 'Powder', packLabel: 'Sachet', upp: 1, looseLabel: '', allowLoose: false, salePrice: 30, minStock: 40, barcode: '8964000100117', rx: false, ctrl: false, rack: 'H-01' },
    { name: 'Zyrtec 10mg', generic: 'Cetirizine', strength: '10mg', cat: 'Tablets', mfg: 'UCB', form: 'Tablet', packLabel: 'Strip', upp: 10, looseLabel: 'Tablet', allowLoose: true, salePrice: 140, minStock: 12, barcode: '8964000100118', rx: false, ctrl: false, rack: 'A-04' },
    { name: 'Lexotanil 3mg', generic: 'Bromazepam', strength: '3mg', cat: 'Tablets', mfg: 'Martin Dow', form: 'Tablet', packLabel: 'Strip', upp: 10, looseLabel: 'Tablet', allowLoose: true, salePrice: 170, minStock: 5, barcode: '8964000100119', rx: true, ctrl: true, rack: 'LOCK-01' },
    { name: 'Tramal 50mg', generic: 'Tramadol HCl', strength: '50mg', cat: 'Capsules', mfg: 'Searle', form: 'Capsule', packLabel: 'Strip', upp: 10, looseLabel: 'Capsule', allowLoose: true, salePrice: 290, minStock: 5, barcode: '8964000100120', rx: true, ctrl: true, rack: 'LOCK-01' }
  ];

  const medicines = await Medicine.create(
    medSpecs.map((m) => ({
      name: m.name,
      generic: m.generic,
      strength: m.strength,
      categoryId: catByName[m.cat]._id,
      manufacturer: m.mfg,
      form: m.form,
      packLabel: m.packLabel,
      unitsPerPack: m.upp,
      looseLabel: m.looseLabel,
      allowLoose: m.allowLoose,
      salePrice: m.salePrice,
      loosePrice: m.allowLoose ? r2(m.salePrice / m.upp) : null,
      minStock: m.minStock,
      barcode: m.barcode,
      requiresPrescription: m.rx,
      isControlled: m.ctrl,
      rackLocation: m.rack,
      active: true,
      demo: false
    }))
  );
  const medByName = {};
  medicines.forEach((m) => { medByName[m.name] = m; });

  // 6. Batches (covering healthy stock, near expiry, low stock, and 1 expired batch for disposal)
  const batchPlan = [
    { med: 'Panadol 500mg', batchNo: 'PN-2601', packs: 45, expiryDays: 420, costRatio: 0.72, sup: 0 },
    { med: 'Panadol Extra', batchNo: 'PE-2602', packs: 30, expiryDays: 390, costRatio: 0.72, sup: 0 },
    { med: 'Brufen 400mg', batchNo: 'BR-2601', packs: 22, expiryDays: 360, costRatio: 0.74, sup: 0 },
    { med: 'Augmentin 625mg', batchNo: 'AG-2603', packs: 18, expiryDays: 320, costRatio: 0.75, sup: 0 },
    { med: 'Amoxil 500mg', batchNo: 'AX-2509', packs: 6, expiryDays: 18, costRatio: 0.74, sup: 0 }, // near expiry
    { med: 'Amoxil 500mg', batchNo: 'AX-2604', packs: 20, expiryDays: 480, costRatio: 0.74, sup: 0 },
    { med: 'Risek 20mg', batchNo: 'RK-2602', packs: 28, expiryDays: 450, costRatio: 0.72, sup: 1 },
    { med: 'Nexum 40mg', batchNo: 'NX-2601', packs: 14, expiryDays: 410, costRatio: 0.73, sup: 1 },
    { med: 'Flagyl 400mg', batchNo: 'FL-2411', packs: 3, expiryDays: -12, costRatio: 0.70, sup: 2 }, // expired
    { med: 'Flagyl 400mg', batchNo: 'FL-2602', packs: 24, expiryDays: 380, costRatio: 0.70, sup: 2 },
    { med: 'Cefix 400mg', batchNo: 'CF-2601', packs: 16, expiryDays: 340, costRatio: 0.75, sup: 1 },
    { med: 'Ciproxin 500mg', batchNo: 'CX-2603', packs: 14, expiryDays: 400, costRatio: 0.74, sup: 2 },
    { med: 'Calpol Syrup 120mg', batchNo: 'CP-2601', packs: 18, expiryDays: 290, costRatio: 0.73, sup: 0 },
    { med: 'Gaviscon Syrup 150ml', batchNo: 'GV-2602', packs: 9, expiryDays: 350, costRatio: 0.74, sup: 3 },
    { med: 'Ventolin Inhaler 100mcg', batchNo: 'VN-2601', packs: 4, expiryDays: 410, costRatio: 0.76, sup: 3 }, // low stock (<6)
    { med: 'Maxitrol Eye Drops 5ml', batchNo: 'MX-2511', packs: 5, expiryDays: 21, costRatio: 0.74, sup: 2 }, // near expiry
    { med: 'Betadine Ointment 20g', batchNo: 'BT-2601', packs: 15, expiryDays: 330, costRatio: 0.72, sup: 3 },
    { med: 'Voltral Injection 75mg', batchNo: 'VI-2602', packs: 12, expiryDays: 380, costRatio: 0.72, sup: 2 },
    { med: 'ORS Sachet', batchNo: 'OR-2604', packs: 120, expiryDays: 520, costRatio: 0.65, sup: 1 },
    { med: 'Zyrtec 10mg', batchNo: 'ZY-2601', packs: 20, expiryDays: 370, costRatio: 0.72, sup: 2 },
    { med: 'Lexotanil 3mg', batchNo: 'LX-2602', packs: 12, expiryDays: 430, costRatio: 0.75, sup: 3 },
    { med: 'Tramal 50mg', batchNo: 'TR-2601', packs: 10, expiryDays: 390, costRatio: 0.75, sup: 1 }
  ];

  const batches = await Batch.create(
    batchPlan.map((bp) => {
      const m = medByName[bp.med];
      return {
        medicineId: m._id,
        batchNo: bp.batchNo,
        expiry: ymd(bp.expiryDays),
        qty: bp.packs * m.unitsPerPack,
        purchasePrice: r2(m.salePrice * bp.costRatio),
        supplierId: suppliers[bp.sup]._id,
        demo: false
      };
    })
  );
  const batchByNo = {};
  batches.forEach((b) => { batchByNo[b.batchNo] = b; });

  // Record opening stock movements for initial batches
  const stockMovesToCreate = batches.map((b) => ({
    batchId: b._id,
    medicineId: b.medicineId,
    movementType: 'opening',
    qtyChangeUnits: b.qty,
    referenceTable: 'batches',
    referenceId: String(b._id),
    userId: owner._id,
    demo: false,
    createdAt: isoAt(-30, 9, 0)
  }));

  // 7. Purchasing: Purchase Orders, Goods Received (GRN), Supplier Payments, Purchase Returns
  const po1ItemsRaw = [
    { med: medByName['Panadol 500mg'], packs: 20, cost: r2(medByName['Panadol 500mg'].salePrice * 0.72) },
    { med: medByName['Augmentin 625mg'], packs: 10, cost: r2(medByName['Augmentin 625mg'].salePrice * 0.75) }
  ];
  const po1Total = r2(po1ItemsRaw.reduce((s, x) => s + x.packs * x.cost, 0));

  const po2ItemsRaw = [
    { med: medByName['Ventolin Inhaler 100mcg'], packs: 15, cost: r2(medByName['Ventolin Inhaler 100mcg'].salePrice * 0.76) },
    { med: medByName['Gaviscon Syrup 150ml'], packs: 10, cost: r2(medByName['Gaviscon Syrup 150ml'].salePrice * 0.74) }
  ];
  const po2Total = r2(po2ItemsRaw.reduce((s, x) => s + x.packs * x.cost, 0));

  const [po1, po2] = await PurchaseOrder.create([
    {
      poNo: 'PO-2001',
      supplierId: suppliers[0]._id,
      orderDate: ymd(-14),
      expectedDate: ymd(-12),
      status: 'received',
      note: 'Weekly GSK restock order',
      total: po1Total,
      userId: owner._id
    },
    {
      poNo: 'PO-2002',
      supplierId: suppliers[3]._id,
      orderDate: ymd(-2),
      expectedDate: ymd(2),
      status: 'ordered',
      note: 'Urgent inhaler & syrup replenishment',
      total: po2Total,
      userId: owner._id
    }
  ]);

  const po1Items = await PurchaseOrderItem.create(
    po1ItemsRaw.map((x) => ({
      poId: po1._id,
      medicineId: x.med._id,
      packs: x.packs,
      unitCost: x.cost,
      receivedPacks: x.packs
    }))
  );
  await PurchaseOrderItem.create(
    po2ItemsRaw.map((x) => ({
      poId: po2._id,
      medicineId: x.med._id,
      packs: x.packs,
      unitCost: x.cost,
      receivedPacks: 0
    }))
  );

  // GRN for PO-2001
  const grn1 = await GoodsReceived.create({
    grnNo: 'GRN-6001',
    supplierId: suppliers[0]._id,
    poId: po1._id,
    billNo: 'ALN-88412',
    receivedOn: ymd(-12),
    total: po1Total,
    note: 'Received in full condition',
    userId: owner._id
  });

  await GoodsReceivedItem.create([
    {
      grnId: grn1._id,
      poItemId: po1Items[0]._id,
      medicineId: medByName['Panadol 500mg']._id,
      batchId: batchByNo['PN-2601']._id,
      batchNo: 'PN-2601',
      expiry: batchByNo['PN-2601'].expiry,
      packs: 20,
      unitCost: po1ItemsRaw[0].cost,
      lineTotal: r2(20 * po1ItemsRaw[0].cost)
    },
    {
      grnId: grn1._id,
      poItemId: po1Items[1]._id,
      medicineId: medByName['Augmentin 625mg']._id,
      batchId: batchByNo['AG-2603']._id,
      batchNo: 'AG-2603',
      expiry: batchByNo['AG-2603'].expiry,
      packs: 10,
      unitCost: po1ItemsRaw[1].cost,
      lineTotal: r2(10 * po1ItemsRaw[1].cost)
    }
  ]);

  // Update batch qty & stock movements for GRN-6001
  await Batch.findByIdAndUpdate(batchByNo['PN-2601']._id, { $inc: { qty: 20 * 10 } });
  await Batch.findByIdAndUpdate(batchByNo['AG-2603']._id, { $inc: { qty: 10 * 6 } });
  stockMovesToCreate.push(
    { batchId: batchByNo['PN-2601']._id, medicineId: medByName['Panadol 500mg']._id, movementType: 'purchase', qtyChangeUnits: 200, referenceTable: 'goodsReceived', referenceId: String(grn1._id), userId: owner._id, demo: false, createdAt: isoAt(-12, 14, 0) },
    { batchId: batchByNo['AG-2603']._id, medicineId: medByName['Augmentin 625mg']._id, movementType: 'purchase', qtyChangeUnits: 60, referenceTable: 'goodsReceived', referenceId: String(grn1._id), userId: owner._id, demo: false, createdAt: isoAt(-12, 14, 0) }
  );

  // Purchase Return (expired Flagyl batch FL-2411 returned to Lahore Medicos)
  const flExpBatch = batchByNo['FL-2411'];
  const pretCost = flExpBatch.purchasePrice;
  const pretUnits = 10; // 1 strip
  const pretTotal = r2(pretCost * 1);
  const pret1 = await PurchaseReturn.create({
    returnNo: 'PRET-4001',
    supplierId: suppliers[2]._id,
    grnId: null,
    returnDate: ymd(-6),
    reason: 'Near/expired stock claim',
    note: 'Returned 1 strip of batch FL-2411',
    total: pretTotal,
    userId: owner._id
  });
  await PurchaseReturnItem.create({
    purchaseReturnId: pret1._id,
    medicineId: medByName['Flagyl 400mg']._id,
    batchId: flExpBatch._id,
    qtyUnits: pretUnits,
    unitCost: pretCost,
    lineTotal: pretTotal
  });
  await Batch.findByIdAndUpdate(flExpBatch._id, { $inc: { qty: -pretUnits } });
  stockMovesToCreate.push({
    batchId: flExpBatch._id,
    medicineId: medByName['Flagyl 400mg']._id,
    movementType: 'purchase_return',
    qtyChangeUnits: -pretUnits,
    referenceTable: 'purchaseReturns',
    referenceId: String(pret1._id),
    userId: owner._id,
    demo: false,
    createdAt: isoAt(-6, 15, 0)
  });

  // Supplier Payments
  await SupplierPayment.create([
    { supplierId: suppliers[0]._id, amount: 4000, method: 'bank', paidOn: ymd(-10), note: 'Partial settlement against ALN-88412', userId: owner._id },
    { supplierId: suppliers[1]._id, amount: 2500, method: 'cash', paidOn: ymd(-4), note: 'Cash advance to Madina Healthcare', userId: owner._id }
  ]);

  // 8. Customers & Doctors
  const customers = await Customer.create([
    { name: 'Chaudhary Muhammad Aslam', phone: '0300-4451920', cnic: '35302-4418921-1', address: 'Mohalla Islampura, Hujra Shah Muqeem', creditLimit: 25000, balance: 0, notes: 'Regular family account', active: true, demo: false },
    { name: 'Haji Abdul Ghafoor', phone: '0301-6782314', cnic: '35302-1190452-3', address: 'Chak 4/1R, Hujra Road', creditLimit: 15000, balance: 0, notes: 'Chronic medication patient', active: true, demo: false },
    { name: 'Sanaullah Clinic Account', phone: '0321-8891204', cnic: '35302-5589012-5', address: 'Hospital Road, Hujra Shah Muqeem', creditLimit: 50000, balance: 0, notes: 'Clinic bulk billing account', active: true, demo: false },
    { name: 'Rukhsana Bibi', phone: '0334-9012445', cnic: '35302-7721034-2', address: 'Gali Masjid Aqsa, Hujra', creditLimit: 5000, balance: 0, notes: '', active: true, demo: false }
  ]);

  const doctors = await Doctor.create([
    { name: 'Dr. Tariq Mehmood', pmdcNo: '45812-P', specialization: 'General Physician', clinicName: 'Al-Shifa Clinic, Hujra', phone: '0300-6948811', address: 'Main Bazaar, Hujra Shah Muqeem', active: true },
    { name: 'Dr. Ayesha Siddiqui', pmdcNo: '61209-P', specialization: 'Gynecologist & Obstetrician', clinicName: 'City Care Hospital, Okara', phone: '0321-7789012', address: 'Depalpur Road, Okara', active: true },
    { name: 'Dr. Kamran Haider', pmdcNo: '38904-P', specialization: 'Consultant Neuropsychiatrist', clinicName: 'Hujra Medical Centre', phone: '0333-4512098', address: 'Tehsil Road, Hujra', active: true }
  ]);

  // 9. Cash Registers & Cash Entries & Expenses
  const regClosed = await CashRegister.create({
    regNo: 'REG-101',
    openedBy: cashier._id,
    openedAt: isoAt(-1, 8, 30),
    openingCash: 5000,
    status: 'closed',
    closedBy: owner._id,
    closedAt: isoAt(-1, 22, 0),
    expectedCash: 7530,
    countedCash: 7530,
    difference: 0,
    note: 'Morning shift',
    closingNote: 'Balanced exactly'
  });

  const regOpen = await CashRegister.create({
    regNo: 'REG-102',
    openedBy: pharmacist._id,
    openedAt: isoAt(0, 8, 30),
    openingCash: 5000,
    status: 'open',
    note: 'Today shift started'
  });

  await CashEntry.create([
    { registerId: regClosed._id, type: 'in', amount: 1000, reason: 'Added small change notes to drawer', userId: owner._id },
    { registerId: regOpen._id, type: 'out', amount: 300, reason: 'Tea and hospitality for distributor delivery', userId: pharmacist._id }
  ]);

  await Expense.create([
    { expNo: 'EXP-1', category: 'Rent', description: 'Shop monthly rent - December', amount: 28000, method: 'bank', expenseDate: ymd(-10), note: 'Paid to landlord Haji Akram', userId: owner._id },
    { expNo: 'EXP-2', category: 'Electricity & Gas', description: 'WAPDA electricity bill', amount: 9450, method: 'cash', expenseDate: ymd(-5), note: 'Refrigerator + counter AC usage', userId: owner._id },
    { expNo: 'EXP-3', category: 'Supplies & Stationery', description: 'Thermal 80mm receipt paper rolls & poly bags', amount: 1400, method: 'cash', expenseDate: ymd(-1), note: '20 thermal rolls', userId: cashier._id }
  ]);

  // 10. Prescriptions (pending, partial, dispensed)
  const [rx1, rx2, rx3] = await Prescription.create([
    {
      rxNo: 'RX-5001',
      customerId: customers[0]._id,
      doctorId: doctors[0]._id,
      patientName: customers[0].name,
      patientAge: '46 yrs',
      patientGender: 'Male',
      patientPhone: customers[0].phone,
      patientCnic: customers[0].cnic,
      doctorName: doctors[0].name,
      doctorPmdc: doctors[0].pmdcNo,
      clinicName: doctors[0].clinicName,
      rxDate: ymd(0),
      validUntil: ymd(14),
      diagnosis: 'Acute bacterial sinusitis',
      notes: 'Complete full antibiotic course',
      refillsAllowed: 1,
      refillsUsed: 0,
      status: 'pending',
      saleIds: [],
      userId: pharmacist._id,
      demo: false
    },
    {
      rxNo: 'RX-5002',
      customerId: customers[3]._id,
      doctorId: doctors[1]._id,
      patientName: customers[3].name,
      patientAge: '34 yrs',
      patientGender: 'Female',
      patientPhone: customers[3].phone,
      patientCnic: customers[3].cnic,
      doctorName: doctors[1].name,
      doctorPmdc: doctors[1].pmdcNo,
      clinicName: doctors[1].clinicName,
      rxDate: ymd(-1),
      validUntil: ymd(7),
      diagnosis: 'Post-operative pain management',
      notes: 'Patient CNIC verified on counter',
      refillsAllowed: 0,
      refillsUsed: 0,
      status: 'dispensed',
      lastDispensedAt: isoAt(-1, 16, 20),
      saleIds: [],
      userId: pharmacist._id,
      demo: false
    },
    {
      rxNo: 'RX-5003',
      customerId: customers[1]._id,
      doctorId: doctors[2]._id,
      patientName: customers[1].name,
      patientAge: '58 yrs',
      patientGender: 'Male',
      patientPhone: customers[1].phone,
      patientCnic: customers[1].cnic,
      doctorName: doctors[2].name,
      doctorPmdc: doctors[2].pmdcNo,
      clinicName: doctors[2].clinicName,
      rxDate: ymd(0),
      validUntil: ymd(20),
      diagnosis: 'Generalized anxiety & insomnia',
      notes: 'Dispense 1 strip only per visit',
      refillsAllowed: 2,
      refillsUsed: 0,
      status: 'partial',
      lastDispensedAt: isoAt(0, 11, 15),
      saleIds: [],
      userId: pharmacist._id,
      demo: false
    }
  ]);

  await PrescriptionItem.create([
    { prescriptionId: rx1._id, medicineId: medByName['Augmentin 625mg']._id, medicineName: 'Augmentin 625mg', dosage: '1 tab', frequency: 'BD (Twice daily)', duration: '5 days', soldAs: 'pack', qty: 2, qtyUnits: 12, dispensedUnits: 0, instructions: 'After meals', demo: false },
    { prescriptionId: rx1._id, medicineId: medByName['Panadol 500mg']._id, medicineName: 'Panadol 500mg', dosage: '1-2 tabs', frequency: 'SOS (As needed)', duration: '5 days', soldAs: 'pack', qty: 1, qtyUnits: 10, dispensedUnits: 0, instructions: 'For fever or headache', demo: false },

    { prescriptionId: rx2._id, medicineId: medByName['Tramal 50mg']._id, medicineName: 'Tramal 50mg', dosage: '1 cap', frequency: 'BD (Twice daily)', duration: '5 days', soldAs: 'pack', qty: 1, qtyUnits: 10, dispensedUnits: 10, instructions: 'After meals', demo: false },
    { prescriptionId: rx2._id, medicineId: medByName['Risek 20mg']._id, medicineName: 'Risek 20mg', dosage: '1 cap', frequency: 'OD (Once daily)', duration: '14 days', soldAs: 'pack', qty: 1, qtyUnits: 14, dispensedUnits: 14, instructions: '30 mins before breakfast', demo: false },

    { prescriptionId: rx3._id, medicineId: medByName['Lexotanil 3mg']._id, medicineName: 'Lexotanil 3mg', dosage: '1 tab', frequency: 'HS (At bedtime)', duration: '10 days', soldAs: 'pack', qty: 1, qtyUnits: 10, dispensedUnits: 10, instructions: 'At night before sleep', demo: false },
    { prescriptionId: rx3._id, medicineId: medByName['Nexum 40mg']._id, medicineName: 'Nexum 40mg', dosage: '1 cap', frequency: 'OD (Once daily)', duration: '14 days', soldAs: 'pack', qty: 1, qtyUnits: 14, dispensedUnits: 0, instructions: 'Patient will pick up tomorrow', demo: false }
  ]);

  // 11. Sales, SaleItems, SalePayments, CustomerLedger, ControlledDrugLogs, SaleReturn, ReturnItem
  async function createSaleRecord({ invoice, date, customer, payMethod, discount = 0, register, rx = null, user, lines }) {
    let subtotal = 0;
    let costTotal = 0;
    const prepared = lines.map((l) => {
      const m = medByName[l.med];
      const b = batchByNo[l.batch];
      const units = l.soldAs === 'pack' ? l.qty * m.unitsPerPack : l.qty;
      const unitPrice = l.soldAs === 'pack' ? m.salePrice : m.loosePrice;
      const lineTotal = r2(unitPrice * l.qty);
      const costPrice = r2((b.purchasePrice / m.unitsPerPack) * units);
      subtotal = r2(subtotal + lineTotal);
      costTotal = r2(costTotal + costPrice);
      return { m, b, units, soldAs: l.soldAs, qty: l.qty, unitPrice, lineTotal, costPrice };
    });

    const total = r2(subtotal - discount);
    const profit = r2(total - costTotal);
    const sale = await Sale.create({
      invoice,
      date,
      customerId: customer ? customer._id : null,
      subtotal,
      discount,
      total,
      profit,
      status: 'completed',
      userId: user._id,
      cashRegisterId: register ? register._id : null,
      prescriptionId: rx ? rx._id : null,
      rxNo: rx ? rx.rxNo : '',
      cashTendered: payMethod === 'cash' ? total : null,
      changeGiven: 0,
      demo: false
    });

    const createdItems = await SaleItem.create(
      prepared.map((p) => ({
        saleId: sale._id,
        medicineId: p.m._id,
        batchId: p.b._id,
        qtyUnits: p.units,
        soldAs: p.soldAs,
        unitPrice: p.unitPrice,
        lineDiscount: 0,
        lineTotal: p.lineTotal,
        costPrice: p.costPrice,
        demo: false
      }))
    );

    await SalePayment.create({
      saleId: sale._id,
      method: payMethod,
      amount: total,
      demo: false
    });

    for (const p of prepared) {
      await Batch.findByIdAndUpdate(p.b._id, { $inc: { qty: -p.units } });
      stockMovesToCreate.push({
        batchId: p.b._id,
        medicineId: p.m._id,
        movementType: 'sale',
        qtyChangeUnits: -p.units,
        referenceTable: 'sales',
        referenceId: String(sale._id),
        userId: user._id,
        demo: false,
        createdAt: date
      });
    }

    if (rx) {
      await Prescription.findByIdAndUpdate(rx._id, { $addToSet: { saleIds: sale._id } });
    }

    return { sale, items: createdItems, prepared };
  }

  // Sale 1 (Yesterday - Cash walk-in + 1 item returned later)
  const s1 = await createSaleRecord({
    invoice: 'INV-1001',
    date: isoAt(-1, 13, 40),
    customer: null,
    payMethod: 'cash',
    discount: 0,
    register: regClosed,
    user: cashier,
    lines: [
      { med: 'Panadol Extra', batch: 'PE-2602', soldAs: 'pack', qty: 2 },
      { med: 'Calpol Syrup 120mg', batch: 'CP-2601', soldAs: 'pack', qty: 1 },
      { med: 'ORS Sachet', batch: 'OR-2604', soldAs: 'pack', qty: 4 }
    ]
  });

  // Sale 2 (Yesterday - Dispensed Rx-5002 with Controlled Tramal 50mg)
  const s2 = await createSaleRecord({
    invoice: 'INV-1002',
    date: isoAt(-1, 16, 20),
    customer: customers[3],
    payMethod: 'cash',
    discount: 0,
    register: regClosed,
    rx: rx2,
    user: pharmacist,
    lines: [
      { med: 'Tramal 50mg', batch: 'TR-2601', soldAs: 'pack', qty: 1 },
      { med: 'Risek 20mg', batch: 'RK-2602', soldAs: 'pack', qty: 1 }
    ]
  });

  // Sale 3 (Yesterday - Credit sale to Sanaullah Clinic Account)
  const s3 = await createSaleRecord({
    invoice: 'INV-1003',
    date: isoAt(-1, 18, 10),
    customer: customers[2],
    payMethod: 'credit',
    discount: 100,
    register: regClosed,
    user: cashier,
    lines: [
      { med: 'Augmentin 625mg', batch: 'AG-2603', soldAs: 'pack', qty: 4 },
      { med: 'Voltral Injection 75mg', batch: 'VI-2602', soldAs: 'pack', qty: 3 },
      { med: 'Betadine Ointment 20g', batch: 'BT-2601', soldAs: 'pack', qty: 2 }
    ]
  });

  // Sale 4 (Today - Dispensed Rx-5003 controlled Lexotanil 3mg on Udhaar to Haji Abdul Ghafoor)
  const s4 = await createSaleRecord({
    invoice: 'INV-1004',
    date: isoAt(0, 11, 15),
    customer: customers[1],
    payMethod: 'credit',
    discount: 0,
    register: regOpen,
    rx: rx3,
    user: pharmacist,
    lines: [
      { med: 'Lexotanil 3mg', batch: 'LX-2602', soldAs: 'pack', qty: 1 }
    ]
  });

  // Sale 5 (Today - Cash + loose tablets walk-in)
  await createSaleRecord({
    invoice: 'INV-1005',
    date: isoAt(0, 14, 30),
    customer: null,
    payMethod: 'cash',
    discount: 10,
    register: regOpen,
    user: pharmacist,
    lines: [
      { med: 'Brufen 400mg', batch: 'BR-2601', soldAs: 'loose', qty: 6 },
      { med: 'Zyrtec 10mg', batch: 'ZY-2601', soldAs: 'pack', qty: 1 },
      { med: 'Gaviscon Syrup 150ml', batch: 'GV-2602', soldAs: 'pack', qty: 1 }
    ]
  });

  // Customer Ledger & Balances (Sanaullah Clinic credit + partial payment; Haji Abdul Ghafoor credit)
  const sanaBal1 = s3.sale.total;
  const sanaPay = 1000;
  const sanaBal2 = r2(sanaBal1 - sanaPay);
  await CustomerLedger.create([
    {
      customerId: customers[2]._id,
      entryType: 'credit_sale',
      amount: sanaBal1,
      method: 'udhaar',
      saleId: s3.sale._id,
      balanceAfter: sanaBal1,
      note: 'Credit sale INV-1003',
      entryDate: isoAt(-1, 18, 10),
      userId: cashier._id,
      demo: false
    },
    {
      customerId: customers[2]._id,
      entryType: 'payment',
      amount: sanaPay,
      method: 'cash',
      saleId: null,
      balanceAfter: sanaBal2,
      note: 'Partial Udhaar payment received',
      entryDate: isoAt(0, 10, 0),
      userId: owner._id,
      demo: false
    },
    {
      customerId: customers[1]._id,
      entryType: 'credit_sale',
      amount: s4.sale.total,
      method: 'udhaar',
      saleId: s4.sale._id,
      balanceAfter: s4.sale.total,
      note: 'Credit sale INV-1004 (RX-5003)',
      entryDate: isoAt(0, 11, 15),
      userId: pharmacist._id,
      demo: false
    }
  ]);
  await Customer.findByIdAndUpdate(customers[2]._id, { balance: sanaBal2 });
  await Customer.findByIdAndUpdate(customers[1]._id, { balance: s4.sale.total });

  // Controlled Drug Register Logs (matching INV-1002 & INV-1004)
  await ControlledDrugLog.create([
    {
      entryDate: ymd(-1),
      medicineId: medByName['Tramal 50mg']._id,
      medicineName: 'Tramal 50mg',
      batchId: batchByNo['TR-2601']._id,
      batchNo: 'TR-2601',
      soldAs: 'pack',
      qty: 1,
      qtyUnits: 10,
      prescriptionId: rx2._id,
      rxNo: 'RX-5002',
      saleId: s2.sale._id,
      invoice: 'INV-1002',
      patientName: customers[3].name,
      patientCnic: customers[3].cnic,
      patientPhone: customers[3].phone,
      patientAddress: customers[3].address,
      doctorName: doctors[1].name,
      doctorPmdc: doctors[1].pmdcNo,
      entryType: 'dispense',
      notes: 'Dispensed via INV-1002',
      userId: pharmacist._id,
      demo: false
    },
    {
      entryDate: ymd(0),
      medicineId: medByName['Lexotanil 3mg']._id,
      medicineName: 'Lexotanil 3mg',
      batchId: batchByNo['LX-2602']._id,
      batchNo: 'LX-2602',
      soldAs: 'pack',
      qty: 1,
      qtyUnits: 10,
      prescriptionId: rx3._id,
      rxNo: 'RX-5003',
      saleId: s4.sale._id,
      invoice: 'INV-1004',
      patientName: customers[1].name,
      patientCnic: customers[1].cnic,
      patientPhone: customers[1].phone,
      patientAddress: customers[1].address,
      doctorName: doctors[2].name,
      doctorPmdc: doctors[2].pmdcNo,
      entryType: 'dispense',
      notes: 'Dispensed via INV-1004',
      userId: pharmacist._id,
      demo: false
    }
  ]);

  // Sale Return (1 strip of Panadol Extra from INV-1001)
  const retItemSrc = s1.items[0];
  const retUnits = 10;
  const retAmt = medByName['Panadol Extra'].salePrice;
  const retCost = r2((batchByNo['PE-2602'].purchasePrice / 10) * retUnits);
  const ret1 = await SaleReturn.create({
    returnNumber: 'RET-3001',
    saleId: s1.sale._id,
    date: isoAt(-1, 15, 0),
    amount: retAmt,
    profit: r2(retAmt - retCost),
    refundMethod: 'cash',
    reason: 'Customer bought extra strip by mistake',
    restock: true,
    userId: cashier._id,
    demo: false
  });
  await ReturnItem.create({
    returnId: ret1._id,
    saleItemId: retItemSrc._id,
    qtyUnits: retUnits,
    amount: retAmt,
    restocked: true,
    demo: false
  });
  await Sale.findByIdAndUpdate(s1.sale._id, { status: 'partly_returned' });
  await Batch.findByIdAndUpdate(batchByNo['PE-2602']._id, { $inc: { qty: retUnits } });
  stockMovesToCreate.push({
    batchId: batchByNo['PE-2602']._id,
    medicineId: medByName['Panadol Extra']._id,
    movementType: 'sale_return',
    qtyChangeUnits: retUnits,
    referenceTable: 'returns',
    referenceId: String(ret1._id),
    userId: cashier._id,
    demo: false,
    createdAt: isoAt(-1, 15, 0)
  });

  // 12. Held Bill (Customer went to bring Rx / cash)
  const held1 = await HeldBill.create({
    holdNumber: 'HOLD-1',
    customerId: customers[0]._id,
    prescriptionId: rx1._id,
    note: 'Waiting for customer to return from ATM',
    userId: pharmacist._id,
    demo: false
  });
  await HeldBillItem.create([
    { heldBillId: held1._id, medicineId: medByName['Augmentin 625mg']._id, qtyUnits: 12, soldAs: 'pack', unitPrice: medByName['Augmentin 625mg'].salePrice, demo: false },
    { heldBillId: held1._id, medicineId: medByName['Panadol 500mg']._id, qtyUnits: 10, soldAs: 'pack', unitPrice: medByName['Panadol 500mg'].salePrice, demo: false }
  ]);

  // 13. Stock Adjustment (1 damaged syrup bottle)
  const calpolBatch = await Batch.findById(batchByNo['CP-2601']._id);
  const adjBefore = calpolBatch.qty;
  const adjAfter = adjBefore - 1;
  const adj1 = await StockAdjustment.create({
    batchId: calpolBatch._id,
    medicineId: medByName['Calpol Syrup 120mg']._id,
    adjustmentType: 'damage',
    qtyChangeUnits: -1,
    qtyBefore: adjBefore,
    qtyAfter: adjAfter,
    reason: 'Bottle cracked while arranging shelf',
    userId: pharmacist._id,
    demo: false
  });
  await Batch.findByIdAndUpdate(calpolBatch._id, { qty: adjAfter });
  stockMovesToCreate.push({
    batchId: calpolBatch._id,
    medicineId: medByName['Calpol Syrup 120mg']._id,
    movementType: 'adjustment',
    qtyChangeUnits: -1,
    referenceTable: 'stockAdjustments',
    referenceId: String(adj1._id),
    userId: pharmacist._id,
    demo: false,
    createdAt: isoAt(-2, 10, 30)
  });

  // 14. Stock Audit + Items (Closed shelf audit on Inhalers & Drops)
  const audit1 = await StockAudit.create({
    auditNumber: 'AUD-1001',
    auditDate: ymd(-3),
    status: 'closed',
    scope: 'Controlled & Respiratory Rack',
    note: 'Weekly physical verification',
    closedAt: isoAt(-3, 19, 0),
    applied: false,
    appliedCount: 0,
    userId: owner._id
  });
  const lxBatch = await Batch.findById(batchByNo['LX-2602']._id);
  const vnBatch = await Batch.findById(batchByNo['VN-2601']._id);
  await StockAuditItem.create([
    { auditId: audit1._id, batchId: lxBatch._id, medicineId: medByName['Lexotanil 3mg']._id, systemQtyUnits: lxBatch.qty, countedQtyUnits: lxBatch.qty, differenceUnits: 0 },
    { auditId: audit1._id, batchId: vnBatch._id, medicineId: medByName['Ventolin Inhaler 100mcg']._id, systemQtyUnits: vnBatch.qty, countedQtyUnits: vnBatch.qty, differenceUnits: 0 }
  ]);

  // Save all accumulated StockMovement ledger entries
  await StockMovement.insertMany(stockMovesToCreate);

  // 15. Counters (set next sequence values cleanly after inserted documents)
  const seqState = {
    invoice: 1006,
    po: 2003,
    saleReturn: 3002,
    purchaseReturn: 4002,
    held: 2,
    rx: 5004,
    grn: 6002,
    expense: 4,
    register: 103,
    audit: 1002,
    barcode: 100121
  };
  await Counter.create(
    Object.entries(NUMBER_DEFAULTS).map(([type, [prefix, start]]) => ({
      type,
      prefix,
      seq: seqState[type] || start
    }))
  );

  // 16. Notifications & Activity Logs
  await Notification.create([
    {
      type: 'low_stock',
      title: 'Ventolin Inhaler 100mcg is low in stock',
      detail: '4 Packs in stock | minimum 6 Packs (PO-2002 ordered)',
      severity: 'warning',
      referenceModel: 'Medicine',
      referenceId: String(medByName['Ventolin Inhaler 100mcg']._id),
      isRead: false,
      userId: owner._id
    },
    {
      type: 'near_expiry',
      title: 'Amoxil 500mg batch AX-2509 expiring soon',
      detail: '6 Strips remaining | expires in 18 days',
      severity: 'warning',
      referenceModel: 'Batch',
      referenceId: String(batchByNo['AX-2509']._id),
      isRead: false,
      userId: owner._id
    },
    {
      type: 'expired',
      title: 'Flagyl 400mg batch FL-2411 expired',
      detail: '2 Strips remaining | dispose or return to supplier',
      severity: 'danger',
      referenceModel: 'Batch',
      referenceId: String(flExpBatch._id),
      isRead: false,
      userId: owner._id
    }
  ]);

  await ActivityLog.create([
    { userId: owner._id, action: 'CREATE_GRN', collectionName: 'goodsReceived', documentId: String(grn1._id), summary: 'Received GRN-6001 from Al-Noor Pharma Distributors', ip: '127.0.0.1' },
    { userId: pharmacist._id, action: 'DISPENSE_CONTROLLED', collectionName: 'controlledDrugLogs', documentId: String(s4.sale._id), summary: 'Dispensed Lexotanil 3mg against RX-5003 (INV-1004)', ip: '127.0.0.1' },
    { userId: owner._id, action: 'CLOSE_AUDIT', collectionName: 'stockAudits', documentId: String(audit1._id), summary: 'Closed weekly shelf audit AUD-1001 with 0 variance', ip: '127.0.0.1' }
  ]);

  // Verify final counts across ALL 36 collections
  console.log('\n===================================================================');
  console.log('Real Data Seeded into MongoDB Atlas:', conn.name);
  console.log('===================================================================');
  let nonEmpty = 0;
  for (const [colName, Model] of Object.entries(byCollection).sort((a, b) => a[0].localeCompare(b[0]))) {
    const count = await Model.countDocuments();
    if (count > 0) nonEmpty++;
    console.log(`[${count > 0 ? 'OK' : 'EMPTY'}] ${colName.padEnd(22)} | Model: ${Model.modelName.padEnd(20)} | Docs: ${count}`);
  }
  console.log('===================================================================');
  console.log(`Populated ${nonEmpty}/${Object.keys(byCollection).length} collections with real documents!\n`);

  await mongoose.disconnect();
}

seedReal().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
