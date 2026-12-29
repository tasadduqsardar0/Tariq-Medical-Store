const mongoose = require('mongoose');
const { buildSchema, refField } = require('./_helpers');

const categorySchema = buildSchema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    description: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
    demo: { type: Boolean, default: false }
  },
  'categories'
);

const medicineSchema = buildSchema(
  {
    name: { type: String, required: true, trim: true, index: true },
    generic: { type: String, trim: true, default: '', index: true },
    strength: { type: String, trim: true, default: '' },
    categoryId: refField('Category'),
    manufacturer: { type: String, trim: true, default: '' },
    form: {
      type: String,
      enum: ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Ointment', 'Cream', 'Drops', 'Powder', 'Other'],
      default: 'Tablet'
    },
    packLabel: { type: String, trim: true, default: 'Strip' },
    unitsPerPack: { type: Number, required: true, min: 1, default: 1 },
    looseLabel: { type: String, trim: true, default: '' },
    allowLoose: { type: Boolean, default: false },
    salePrice: { type: Number, required: true, min: 0 },
    loosePrice: { type: Number, min: 0, default: null },
    minStock: { type: Number, min: 0, default: 10 },
    barcode: { type: String, trim: true, default: undefined },
    requiresPrescription: { type: Boolean, default: false, index: true },
    isControlled: { type: Boolean, default: false, index: true },
    rackLocation: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
    demo: { type: Boolean, default: false }
  },
  'medicines'
);
medicineSchema.index({ barcode: 1 }, { unique: true, sparse: true });
medicineSchema.index({ name: 1, manufacturer: 1 });

const batchSchema = buildSchema(
  {
    medicineId: { ...refField('Medicine', true), index: true },
    batchNo: { type: String, trim: true, default: '' },
    expiry: { type: String, required: true, trim: true, index: true }, // YYYY-MM-DD or YYYY-MM
    qty: { type: Number, required: true, min: 0, default: 0 }, // stored in smallest unit
    purchasePrice: { type: Number, min: 0, default: null }, // per pack
    supplierId: refField('Supplier'),
    demo: { type: Boolean, default: false }
  },
  'batches'
);
batchSchema.index({ medicineId: 1, expiry: 1 });

const stockMovementSchema = buildSchema(
  {
    batchId: { ...refField('Batch', true), index: true },
    medicineId: { ...refField('Medicine', true), index: true },
    movementType: {
      type: String,
      required: true,
      enum: ['opening', 'purchase', 'sale', 'sale_return', 'purchase_return', 'adjustment', 'disposal', 'audit'],
      index: true
    },
    qtyChangeUnits: { type: Number, required: true },
    referenceTable: { type: String, trim: true, default: '' },
    referenceId: { type: String, trim: true, default: '' },
    userId: refField('User'),
    demo: { type: Boolean, default: false }
  },
  'stockMovements'
);

const stockAdjustmentSchema = buildSchema(
  {
    batchId: { ...refField('Batch', true), index: true },
    medicineId: { ...refField('Medicine', true), index: true },
    adjustmentType: { type: String, required: true, enum: ['correction', 'damage', 'disposal', 'audit'] },
    qtyChangeUnits: { type: Number, required: true },
    qtyBefore: { type: Number, required: true, min: 0 },
    qtyAfter: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, trim: true },
    userId: refField('User'),
    demo: { type: Boolean, default: false }
  },
  'stockAdjustments'
);

const stockAuditSchema = buildSchema(
  {
    auditNumber: { type: String, required: true, unique: true, trim: true },
    auditDate: { type: String, required: true, trim: true },
    status: { type: String, enum: ['open', 'closed', 'cancelled'], default: 'open', index: true },
    scope: { type: String, trim: true, default: 'All stock' },
    note: { type: String, trim: true, default: '' },
    closedAt: { type: Date, default: null },
    applied: { type: Boolean, default: false },
    appliedCount: { type: Number, min: 0, default: 0 },
    userId: refField('User')
  },
  'stockAudits'
);

const stockAuditItemSchema = buildSchema(
  {
    auditId: { ...refField('StockAudit', true), index: true },
    batchId: { ...refField('Batch', true), index: true },
    medicineId: { ...refField('Medicine', true), index: true },
    systemQtyUnits: { type: Number, required: true, min: 0 },
    countedQtyUnits: { type: Number, min: 0, default: null },
    differenceUnits: { type: Number, default: null }
  },
  'stockAuditItems'
);

module.exports = {
  Category: mongoose.model('Category', categorySchema),
  Medicine: mongoose.model('Medicine', medicineSchema),
  Batch: mongoose.model('Batch', batchSchema),
  StockMovement: mongoose.model('StockMovement', stockMovementSchema),
  StockAdjustment: mongoose.model('StockAdjustment', stockAdjustmentSchema),
  StockAudit: mongoose.model('StockAudit', stockAuditSchema),
  StockAuditItem: mongoose.model('StockAuditItem', stockAuditItemSchema)
};
