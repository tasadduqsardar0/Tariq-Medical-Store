# Tariq Medical Store

Full-stack Pharmacy POS, Inventory, Prescription & Financial Management System built for **Tariq Medical Store** (Main Bazaar, Hujra Shah Muqeem).

## Modules Included (29 Pages)
- **Billing & POS:** New Sale (barcode, FEFO batch allocation, pack/loose units, split payments, 80mm thermal receipt), Held Bills, Sales History, Sales Return
- **Inventory:** Medicines, Categories, Batches, Low Stock, Expiry Monitor, Same-Salt Substitutes, Stock Adjustment, Stock Audit, Barcode Labels
- **Prescriptions & Controlled Drugs:** Patient Rx management, refills, direct POS dispensing, and DRAP Controlled Drugs Register
- **Purchasing & Suppliers:** Suppliers, Purchase Orders (PO), Goods Received (GRN), Purchase Returns
- **Customers & Udhaar:** Customer accounts, credit limits, payments, and printable Udhaar statements
- **Finance & Reports:** Cash Register shifts, Operating Expenses, COGS Profit & Loss, 6-tab Reports Hub (CSV export & print)
- **Administration:** Staff accounts (RBAC), Store Settings, JSON Backup/Restore, Demo Data tools

## Backend (`backend/`)
- **Stack:** Node.js, Express.js, Mongoose (MongoDB Atlas — 36 collections), JWT auth
- **Setup:**
  ```bash
  cd backend
  copy .env.example .env   # add your MONGODB_URI and JWT_SECRET
  npm install
  npm run check
  npm run verify-db
  npm run dev
  ```
