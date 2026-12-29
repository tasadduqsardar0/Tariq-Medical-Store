const mongoose = require('mongoose');
const { Schema, buildSchema, refField } = require('./_helpers');

const userSchema = buildSchema(
  {
    name: { type: String, required: true, trim: true },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9_]{3,20}$/
    },
    role: { type: String, enum: ['owner', 'staff'], default: 'staff', index: true },
    salt: { type: String, required: true, select: false },
    hash: { type: String, required: true, select: false },
    active: { type: Boolean, default: true, index: true },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    salary: { type: Number, min: 0, default: 0 },
    joinedAt: { type: Date, default: Date.now },
    lastLoginAt: { type: Date, default: null },
    demo: { type: Boolean, default: false }
  },
  'users'
);

const settingSchema = buildSchema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: Schema.Types.Mixed, default: null }
  },
  'settings'
);

const counterSchema = buildSchema(
  {
    type: {
      type: String,
      required: true,
      unique: true,
      enum: [
        'invoice',
        'po',
        'saleReturn',
        'purchaseReturn',
        'held',
        'rx',
        'grn',
        'expense',
        'register',
        'audit',
        'barcode'
      ]
    },
    prefix: { type: String, required: true },
    seq: { type: Number, required: true, min: 1 }
  },
  'counters'
);

// Planned module: staff & system audit trail
const activityLogSchema = buildSchema(
  {
    userId: refField('User'),
    action: { type: String, required: true, trim: true },
    collectionName: { type: String, required: true, trim: true, index: true },
    documentId: { type: String, default: '' },
    summary: { type: String, default: '' },
    meta: { type: Schema.Types.Mixed, default: null },
    ip: { type: String, default: '' }
  },
  'activityLogs'
);
activityLogSchema.index({ createdAt: -1 });

// Planned module: persistent notification inbox
const notificationSchema = buildSchema(
  {
    type: {
      type: String,
      enum: ['low_stock', 'near_expiry', 'expired', 'credit_due', 'rx_expiring', 'system'],
      required: true,
      index: true
    },
    title: { type: String, required: true, trim: true },
    detail: { type: String, default: '' },
    severity: { type: String, enum: ['info', 'warning', 'danger'], default: 'info' },
    referenceModel: { type: String, default: '' },
    referenceId: { type: String, default: '' },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
    userId: refField('User')
  },
  'notifications'
);

module.exports = {
  User: mongoose.model('User', userSchema),
  Setting: mongoose.model('Setting', settingSchema),
  Counter: mongoose.model('Counter', counterSchema),
  ActivityLog: mongoose.model('ActivityLog', activityLogSchema),
  Notification: mongoose.model('Notification', notificationSchema)
};
