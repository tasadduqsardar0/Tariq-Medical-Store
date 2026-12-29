const mongoose = require('mongoose');
const { ObjectId, buildSchema, refField } = require('./_helpers');

// Planned prescriber directory
const doctorSchema = buildSchema(
  {
    name: { type: String, required: true, trim: true, index: true },
    pmdcNo: { type: String, trim: true, default: '' },
    specialization: { type: String, trim: true, default: '' },
    clinicName: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true }
  },
  'doctors'
);

const prescriptionSchema = buildSchema(
  {
    rxNo: { type: String, required: true, unique: true, trim: true },
    customerId: refField('Customer'),
    doctorId: refField('Doctor'),
    patientName: { type: String, required: true, trim: true, index: true },
    patientAge: { type: String, trim: true, default: '' },
    patientGender: { type: String, enum: ['Male', 'Female', 'Other', ''], default: '' },
    patientPhone: { type: String, trim: true, default: '' },
    patientCnic: { type: String, trim: true, default: '', index: true },
    doctorName: { type: String, required: true, trim: true },
    doctorPmdc: { type: String, trim: true, default: '' },
    clinicName: { type: String, trim: true, default: '' },
    rxDate: { type: String, required: true, trim: true, index: true }, // YYYY-MM-DD
    validUntil: { type: String, trim: true, default: '' },
    diagnosis: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    refillsAllowed: { type: Number, min: 0, default: 0 },
    refillsUsed: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: ['pending', 'partial', 'dispensed', 'cancelled'], default: 'pending', index: true },
    lastDispensedAt: { type: Date, default: null },
    saleIds: [{ type: ObjectId, ref: 'Sale' }],
    userId: refField('User'),
    demo: { type: Boolean, default: false }
  },
  'prescriptions'
);

const prescriptionItemSchema = buildSchema(
  {
    prescriptionId: { ...refField('Prescription', true), index: true },
    medicineId: refField('Medicine'),
    medicineName: { type: String, required: true, trim: true },
    dosage: { type: String, trim: true, default: '' },
    frequency: { type: String, trim: true, default: '' },
    duration: { type: String, trim: true, default: '' },
    soldAs: { type: String, enum: ['pack', 'loose'], default: 'pack' },
    qty: { type: Number, required: true, min: 1 },
    qtyUnits: { type: Number, required: true, min: 1 },
    dispensedUnits: { type: Number, min: 0, default: 0 },
    instructions: { type: String, trim: true, default: '' },
    demo: { type: Boolean, default: false }
  },
  'prescriptionItems'
);

const controlledDrugLogSchema = buildSchema(
  {
    entryDate: { type: String, required: true, trim: true, index: true }, // YYYY-MM-DD
    medicineId: { ...refField('Medicine', true), index: true },
    medicineName: { type: String, required: true, trim: true },
    batchId: refField('Batch'),
    batchNo: { type: String, trim: true, default: '' },
    soldAs: { type: String, enum: ['pack', 'loose'], default: 'pack' },
    qty: { type: Number, required: true, min: 1 },
    qtyUnits: { type: Number, required: true, min: 1 },
    prescriptionId: refField('Prescription'),
    rxNo: { type: String, trim: true, default: '' },
    saleId: refField('Sale'),
    invoice: { type: String, trim: true, default: '' },
    patientName: { type: String, required: true, trim: true, index: true },
    patientCnic: { type: String, trim: true, default: '', index: true },
    patientPhone: { type: String, trim: true, default: '' },
    patientAddress: { type: String, trim: true, default: '' },
    doctorName: { type: String, trim: true, default: '' },
    doctorPmdc: { type: String, trim: true, default: '' },
    entryType: { type: String, enum: ['dispense', 'manual'], default: 'dispense' },
    notes: { type: String, trim: true, default: '' },
    userId: refField('User'),
    demo: { type: Boolean, default: false }
  },
  'controlledDrugLogs'
);

module.exports = {
  Doctor: mongoose.model('Doctor', doctorSchema),
  Prescription: mongoose.model('Prescription', prescriptionSchema),
  PrescriptionItem: mongoose.model('PrescriptionItem', prescriptionItemSchema),
  ControlledDrugLog: mongoose.model('ControlledDrugLog', controlledDrugLogSchema)
};
