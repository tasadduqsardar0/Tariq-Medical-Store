const mongoose = require('mongoose');
const { buildSchema, refField } = require('./_helpers');

const saleSchema = buildSchema(
  {
    invoice: { type: String, required: true, unique: true, trim: true },
    date: { type: Date, default: Date.now, index: true },
    customerId: { ...refField('Customer'), index: true },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0 },
    profit: { type: Number, default: 0 },
    status: { type: String, enum: ['completed', 'partly_returned', 'returned', 'void'], default: 'completed' },
    userId: refField('User'),
    cashRegisterId: refField('CashRegister'),
    prescriptionId: refField('Prescription'),
    rxNo: { type: String, trim: true, default: '' },
    cashTendered: { type: Number, min: 0, default: null },
    changeGiven: { type: Number, min: 0, default: 0 },
    demo: { type: Boolean, default: false }
  },
  'sales'
);

const saleItemSchema = buildSchema(
  {
    saleId: { ...refField('Sale', true), index: true },
    medicineId: { ...refField('Medicine', true), index: true },
    batchId: { ...refField('Batch', true), index: true },
    qtyUnits: { type: Number, required: true, min: 1 },
    soldAs: { type: String, required: true, enum: ['pack', 'loose'] },
    unitPrice: { type: Number, required: true, min: 0 },
    lineDiscount: { type: Number, min: 0, default: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, min: 0, default: 0 },
    demo: { type: Boolean, default: false }
  },
  'saleItems'
);

const salePaymentSchema = buildSchema(
  {
    saleId: { ...refField('Sale', true), index: true },
    method: { type: String, required: true, enum: ['cash', 'card', 'credit'] },
    amount: { type: Number, required: true, min: 0 },
    demo: { type: Boolean, default: false }
  },
  'salePayments'
);

const heldBillSchema = buildSchema(
  {
    holdNumber: { type: String, required: true, unique: true, trim: true },
    customerId: refField('Customer'),
    prescriptionId: refField('Prescription'),
    note: { type: String, trim: true, default: '' },
    userId: refField('User'),
    demo: { type: Boolean, default: false }
  },
  'heldBills'
);

const heldBillItemSchema = buildSchema(
  {
    heldBillId: { ...refField('HeldBill', true), index: true },
    medicineId: { ...refField('Medicine', true), index: true },
    qtyUnits: { type: Number, required: true, min: 1 },
    soldAs: { type: String, required: true, enum: ['pack', 'loose'] },
    unitPrice: { type: Number, required: true, min: 0 },
    demo: { type: Boolean, default: false }
  },
  'heldBillItems'
);

const saleReturnSchema = buildSchema(
  {
    returnNumber: { type: String, required: true, unique: true, trim: true },
    saleId: { ...refField('Sale', true), index: true },
    date: { type: Date, default: Date.now, index: true },
    amount: { type: Number, required: true, min: 0 },
    profit: { type: Number, default: 0 },
    refundMethod: { type: String, required: true, enum: ['cash', 'card', 'udhaar'] },
    reason: { type: String, required: true, trim: true },
    restock: { type: Boolean, default: true },
    userId: refField('User'),
    demo: { type: Boolean, default: false }
  },
  'returns'
);

const returnItemSchema = buildSchema(
  {
    returnId: { ...refField('SaleReturn', true), index: true },
    saleItemId: { ...refField('SaleItem', true), index: true },
    qtyUnits: { type: Number, required: true, min: 1 },
    amount: { type: Number, required: true, min: 0 },
    restocked: { type: Boolean, default: true },
    demo: { type: Boolean, default: false }
  },
  'returnItems'
);

module.exports = {
  Sale: mongoose.model('Sale', saleSchema),
  SaleItem: mongoose.model('SaleItem', saleItemSchema),
  SalePayment: mongoose.model('SalePayment', salePaymentSchema),
  HeldBill: mongoose.model('HeldBill', heldBillSchema),
  HeldBillItem: mongoose.model('HeldBillItem', heldBillItemSchema),
  SaleReturn: mongoose.model('SaleReturn', saleReturnSchema),
  ReturnItem: mongoose.model('ReturnItem', returnItemSchema)
};
