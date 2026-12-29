const authModels = require('./auth.models');
const inventoryModels = require('./inventory.models');
const customerModels = require('./customer.models');
const billingModels = require('./billing.models');
const prescriptionModels = require('./prescription.models');
const purchasingModels = require('./purchasing.models');
const financeModels = require('./finance.models');

const models = {
  ...authModels,
  ...inventoryModels,
  ...customerModels,
  ...billingModels,
  ...prescriptionModels,
  ...purchasingModels,
  ...financeModels
};

// Map from collection name (matching storage.js & MongoDB collection names) -> Mongoose Model
const byCollection = {};
Object.values(models).forEach((Model) => {
  byCollection[Model.collection.collectionName] = Model;
});

const NUMBER_DEFAULTS = {
  invoice: ['INV-', 1001],
  po: ['PO-', 2001],
  saleReturn: ['RET-', 3001],
  purchaseReturn: ['PRET-', 4001],
  held: ['HOLD-', 1],
  rx: ['RX-', 5001],
  grn: ['GRN-', 6001],
  expense: ['EXP-', 1],
  register: ['REG-', 101],
  audit: ['AUD-', 1001],
  barcode: ['TMS', 100001]
};

module.exports = {
  ...models,
  models,
  byCollection,
  NUMBER_DEFAULTS
};
