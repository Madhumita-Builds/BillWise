# BillWise Implementation Roadmap

1. **Phase 1: Audit & Documentation** (Complete)
   - Audit existing BillWise codebase and uncommitted changes.
   - Analyze `subledger_backend`, `subscription-management-system`, and `Invoxa`.
   - Produce audit, reference analysis, feature matrix, roadmap, architecture, and attribution docs.

2. **Phase 2: Database & Core Architecture**
   - Add `STAFF` role, `PAUSED`/`EXPIRED` subscription statuses, `PARTIAL`/`OVERDUE` invoice statuses, `REFUNDED` payment status.
   - Add new tables via Alembic migration: `products`, `tax_configurations`, `coupons`, `refunds`, `ledger_entries`, `billing_events`, `notifications`.
   - Enhance `plans`, `customers`, `subscriptions`, `invoices` with foreign keys, partial unique indexes, and constraints.
   - Add `CORSMiddleware`, request-ID middleware, and enhanced `/health` check (DB + Redis).

3. **Phase 3: Backend Services & APIs**
   - Auth & User/Staff management (`/api/auth/me`, `/api/auth/change-password`, `/api/admin/staff`).
   - Products, Plans, Taxes, Coupons CRUD (`/api/catalog/*`, `/api/admin/taxes`, `/api/admin/coupons`).
   - Customer management & history (`/api/customers/*`).
   - Subscription pause, resume, cancel, expire, calendar-safe renewal (`/api/subscriptions/*`).
   - One-time & subscription invoices, partial payments, refunds (`/api/invoices/*`, `/api/payments/*`).
   - Append-only financial ledger (`/api/ledger/*`) and analytics (`/api/admin/analytics`).
   - Celery Beat schedule (`app/core/celery_app.py`).

4. **Phase 4: Frontend SaaS Application**
   - Coherent sidebar/topnav SaaS layout for Admin, Staff, and Customer portals.
   - Public `/pricing` page.
   - Admin views: Overview, Customers, Staff, Products & Plans, Subscriptions, Invoices, Payments & Refunds, Coupons & Taxes, Financial Ledger, Audit Logs, Settings.
   - Staff views: Overview, Customers, Subscriptions, Invoices, Payments.
   - Customer views: Overview & Cloud Console, Subscriptions, Plans, Invoices & PDF/Pay, Payment History, Profile & Settings.

5. **Phase 5: QA, Testing & Docker**
   - Expand Pytest suite to cover all 20+ edge cases (RBAC, IDOR, state machine, proration, partial payments, refunds, coupons, taxes, ledger, idempotency, webhooks, renewals, dunning).
   - Verify frontend build (`npm run build`) and Docker Compose (`db`, `redis`, `api`, `worker`, `beat`, `frontend`).
