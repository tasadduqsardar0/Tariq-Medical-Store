const mongoose = require('mongoose');
const { buildSchema, refField } = require('./_helpers');

const cashRegisterSchema = buildSchema(
  {
    regNo: { type: String, required: true, unique: true, trim: true },
    openedBy: refField('User'),
    openedAt: { type: Date, default: Date.now },
    openingCash: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
    closedBy: refField('User'),
    closedAt: { type: Date, default: null },
    expectedCash: { type: Number, default: null },
    countedCash: { type: Number, default: null },
    difference: { type: Number, default: null },
    note: { type: String, trim: true, default: '' },
    closingNote: { type: String, trim: true, default: '' }
  },
  'cashRegisters'
);

const cashEntrySchema = buildSchema(
  {
    registerId: { ...refField('CashRegister', true), index: true },
    type: { type: String, required: true, enum: ['in', 'out'] },
    amount: { type: Number, required: true, min: 0.01 },
    reason: { type: String, required: true, trim: true },
    userId: refField('User')
  },
  'cashEntries'
);

const expenseSchema = buildSchema(
  {
    expNo: { type: String, required: true, unique: true, trim: true },
    category: {
      type: String,
      required: true,
      enum: [
        'Rent',
        'Electricity & Gas',
        'Staff Salary',
        'Maintenance',
        'Transport & Delivery',
        'Supplies & Stationery',
        'Taxes & Fees',
        'Other'
      ],
      index: true
    },
    description: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    method: { type: String, enum: ['cash', 'card', 'bank'], default: 'cash' },
    expenseDate: { type: String, required: true, trim: true, index: true },
    note: { type: String, trim: true, default: '' },
    userId: refField('User')
  },
  'expenses'
);

module.exports = {
  CashRegister: mongoose.model('CashRegister', cashRegisterSchema),
  CashEntry: mongoose.model('CashEntry', cashEntrySchema),
  Expense: mongoose.model('Expense', expenseSchema)
};
