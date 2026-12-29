const mongoose = require('mongoose');
const { buildSchema, refField } = require('./_helpers');

const supplierSchema = buildSchema(
  {
    name: { type: String, required: true, trim: true, index: true },
    company: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true }
  },
  'suppliers'
);

const supplierPaymentSchema = buildSchema(
  {
    supplierId: { ...refField('Supplier', true), index: true },
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, enum: ['cash', 'bank', 'cheque', 'card'], default: 'cash' },
    paidOn: { type: String, required: true, trim: true, index: true },
    note: { type: String, trim: true, default: '' },
    userId: refField('User')
  },
  'supplierPayments'
);

const purchaseOrderSchema = buildSchema(
  {
    poNo: { type: String, required: true, unique: true, trim: true },
    supplierId: { ...refField('Supplier', true), index: true },
    orderDate: { type: String, required: true, trim: true, index: true },
    expectedDate: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['draft', 'ordered', 'partial', 'received', 'cancelled'], default: 'draft', index: true },
    note: { type: String, trim: true, default: '' },
    total: { type: Number, min: 0, default: 0 },
    userId: refField('User')
  },
  'purchaseOrders'
);

const purchaseOrderItemSchema = buildSchema(
  {
    poId: { ...refField('PurchaseOrder', true), index: true },
    medicineId: { ...refField('Medicine', true), index: true },
    packs: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, required: true, min: 0 },
    receivedPacks: { type: Number, min: 0, default: 0 }
  },
  'purchaseOrderItems'
);

const goodsReceivedSchema = buildSchema(
  {
    grnNo: { type: String, required: true, unique: true, trim: true },
    supplierId: { ...refField('Supplier', true), index: true },
    poId: refField('PurchaseOrder'),
    billNo: { type: String, trim: true, default: '' },
    receivedOn: { type: String, required: true, trim: true, index: true },
    total: { type: Number, min: 0, default: 0 },
    note: { type: String, trim: true, default: '' },
    userId: refField('User')
  },
  'goodsReceived'
);

const goodsReceivedItemSchema = buildSchema(
  {
    grnId: { ...refField('GoodsReceived', true), index: true },
    poItemId: refField('PurchaseOrderItem'),
    medicineId: { ...refField('Medicine', true), index: true },
    batchId: refField('Batch'),
    batchNo: { type: String, trim: true, default: '' },
    expiry: { type: String, required: true, trim: true },
    packs: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 }
  },
  'goodsReceivedItems'
);

const purchaseReturnSchema = buildSchema(
  {
    returnNo: { type: String, required: true, unique: true, trim: true },
    supplierId: { ...refField('Supplier', true), index: true },
    grnId: refField('GoodsReceived'),
    returnDate: { type: String, required: true, trim: true, index: true },
    reason: { type: String, required: true, trim: true },
    note: { type: String, trim: true, default: '' },
    total: { type: Number, min: 0, default: 0 },
    userId: refField('User')
  },
  'purchaseReturns'
);

const purchaseReturnItemSchema = buildSchema(
  {
    purchaseReturnId: { ...refField('PurchaseReturn', true), index: true },
    medicineId: { ...refField('Medicine', true), index: true },
    batchId: { ...refField('Batch', true), index: true },
    qtyUnits: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 }
  },
  'purchaseReturnItems'
);

module.exports = {
  Supplier: mongoose.model('Supplier', supplierSchema),
  SupplierPayment: mongoose.model('SupplierPayment', supplierPaymentSchema),
  PurchaseOrder: mongoose.model('PurchaseOrder', purchaseOrderSchema),
  PurchaseOrderItem: mongoose.model('PurchaseOrderItem', purchaseOrderItemSchema),
  GoodsReceived: mongoose.model('GoodsReceived', goodsReceivedSchema),
  GoodsReceivedItem: mongoose.model('GoodsReceivedItem', goodsReceivedItemSchema),
  PurchaseReturn: mongoose.model('PurchaseReturn', purchaseReturnSchema),
  PurchaseReturnItem: mongoose.model('PurchaseReturnItem', purchaseReturnItemSchema)
};
