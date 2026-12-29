# Tariq Medical Store — MongoDB / Mongoose & Express Backend

This `backend/` folder provides the complete **Mongoose schema layer** (36 MongoDB collections) and an **Express REST API** matching the existing `DB` contract in `js/core/storage.js` without modifying the existing HTML/JS frontend.

## Setup & Run

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Verify all Mongoose models load cleanly without needing a live DB connection:

```bash
npm run check
```

## Collections Covered (36 Models)

### Auth, Settings & System (`models/auth.models.js`)
- `users` (`User`) — owner/staff accounts, salted SHA-256 credentials, salary & contact info
- `settings` (`Setting`) — key/value store (`nearExpiryDays`, `storePhone`, `receiptFooter`, `recovery`, `demoSeeded`)
- `counters` (`Counter`) — atomic auto-numbering (`INV-`, `PO-`, `RET-`, `PRET-`, `HOLD-`, `RX-`, `GRN-`, `EXP-`, `REG-`, `AUD-`, `TMS`)
- `activityLogs` (`ActivityLog`) — *planned* staff/system audit trail
- `notifications` (`Notification`) — *planned* persistent alerts inbox

### Inventory (`models/inventory.models.js`)
- `categories` (`Category`)
- `medicines` (`Medicine`) — packs, loose units, pricing, sparse unique barcode, `requiresPrescription`, `isControlled`
- `batches` (`Batch`) — FEFO expiry tracking, quantity in smallest units, pack purchase price
- `stockMovements` (`StockMovement`) — immutable stock ledger (`opening`, `purchase`, `sale`, `sale_return`, `purchase_return`, `adjustment`, `disposal`, `audit`)
- `stockAdjustments` (`StockAdjustment`) — damage, correction, disposal records
- `stockAudits` (`StockAudit`)
- `stockAuditItems` (`StockAuditItem`)

### Customers & Udhaar (`models/customer.models.js`)
- `customers` (`Customer`)
- `customerLedger` (`CustomerLedger`)

### Billing & POS (`models/billing.models.js`)
- `sales` (`Sale`) — linked to `Customer`, `CashRegister`, and optional `Prescription`
- `saleItems` (`SaleItem`)
- `salePayments` (`SalePayment`)
- `heldBills` (`HeldBill`)
- `heldBillItems` (`HeldBillItem`)
- `returns` (`SaleReturn`)
- `returnItems` (`ReturnItem`)

### Prescriptions & Controlled Drugs (`models/prescription.models.js`)
- `doctors` (`Doctor`) — *planned* prescriber directory
- `prescriptions` (`Prescription`) — patient, doctor/PMDC, validity, refills, status (`pending`, `partial`, `dispensed`, `cancelled`)
- `prescriptionItems` (`PrescriptionItem`) — inventory or custom medicine, dosage, frequency, duration, dispensed units
- `controlledDrugLogs` (`ControlledDrugLog`) — DRAP/schedule drug register with patient CNIC, batch, Rx #, and invoice

### Purchasing & Suppliers (`models/purchasing.models.js`)
- `suppliers` (`Supplier`)
- `supplierPayments` (`SupplierPayment`)
- `purchaseOrders` (`PurchaseOrder`)
- `purchaseOrderItems` (`PurchaseOrderItem`)
- `goodsReceived` (`GoodsReceived`)
- `goodsReceivedItems` (`GoodsReceivedItem`)
- `purchaseReturns` (`PurchaseReturn`)
- `purchaseReturnItems` (`PurchaseReturnItem`)

### Finance (`models/finance.models.js`)
- `cashRegisters` (`CashRegister`)
- `cashEntries` (`CashEntry`)
- `expenses` (`Expense`)

## API Endpoints

- `GET /api/health` — service status + registered collection list
- `POST /api/auth/setup-owner`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/reset-owner`, `GET|POST /api/auth/users`
- `GET|POST /api/domain/prescriptions`, `POST /api/domain/prescriptions/:id/refill`
- `GET|POST /api/domain/controlled-drugs`
- `GET /api/domain/dashboard`, `GET /api/domain/reports/profit-loss`
- `GET|POST /api/collections/:name`, `POST /api/collections/:name/many`, `GET|PATCH|DELETE /api/collections/:name/:id`
- `POST /api/collections/counters/:type/next`, `GET|PUT /api/collections/settings/:key`, `GET /api/collections/backup/export`
