const mongoose = require('mongoose');
const { buildSchema, refField } = require('./_helpers');

const customerSchema = buildSchema(
  {
    name: { type: String, required: true, trim: true, index: true },
    phone: { type: String, trim: true, default: '', index: true },
    cnic: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    creditLimit: { type: Number, min: 0, default: 0 },
    balance: { type: Number, default: 0 },
    notes: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
    demo: { type: Boolean, default: false }
  },
  'customers'
);

const customerLedgerSchema = buildSchema(
  {
    customerId: { ...refField('Customer', true), index: true },
    entryType: { type: String, required: true, enum: ['credit_sale', 'payment', 'return', 'adjustment'], index: true },
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, enum: ['cash', 'card', 'bank', 'udhaar', ''], default: '' },
    saleId: refField('Sale'),
    balanceAfter: { type: Number, required: true },
    note: { type: String, trim: true, default: '' },
    entryDate: { type: Date, default: Date.now, index: true },
    userId: refField('User'),
    demo: { type: Boolean, default: false }
  },
  'customerLedger'
);

module.exports = {
  Customer: mongoose.model('Customer', customerSchema),
  CustomerLedger: mongoose.model('CustomerLedger', customerLedgerSchema)
};
