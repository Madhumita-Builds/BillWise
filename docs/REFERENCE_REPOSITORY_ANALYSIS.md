# Reference Repository Analysis

## 1. Licensing & Reuse Policy
All three reference repositories were inspected directly from source. None of the three repositories include a `LICENSE` file in their repository root. Per engineering best practices, BillWise adopts their **architectural patterns, database constraint designs, state machine concepts, and UI/UX workflows** through **independently written, compatible implementations** tailored to BillWise's async SQLAlchemy + integer-paise architecture.

---

## 2. Repository 1: `subledger_backend` (Primary Backend Reference)
- **Architecture**: Clean 4-layer FastAPI (`api/v1` -> `services` -> `repositories` -> `models`) with centralized `app/exceptions.py`.
- **Key Patterns Adopted**:
  - **Append-Only Financial Ledger** (`LedgerEntry` + `LedgerService`): Writes `invoice_created`, `payment_success`, `payment_failure`, etc. inside the caller's transaction boundary without committing separately.
  - **Subscription Lifecycle & Partial Unique Index**: `ACTIVE`, `PAUSED`, `CANCELLED`, `EXPIRED` states with `paused_at`, `resumed_at`, `cancelled_at`, `expired_at` and PostgreSQL partial unique index `ix_subscriptions_unique_active_per_customer_plan`.
  - **Calendar-Safe Period Calculation**: `relativedelta` for monthly/yearly renewals.
  - **Partial Payment & Idempotency**: Checking `idempotency_key` + catching `IntegrityError` on race conditions; `InvoiceStatus.PARTIALLY_PAID` / `OVERDUE`.
  - **Celery Beat**: `beat_schedule` in `celery_app.py` with `task_acks_late=True` and `worker_prefetch_multiplier=1`.
- **What Was Not Copied**: Synchronous SQLAlchemy session style (BillWise uses async SQLAlchemy 2.0) and `Decimal` column storage (BillWise uses integer paise for zero drift).

---

## 3. Repository 2: `subscription-management-system` (Full Application & UX Reference)
- **Architecture**: FastAPI + React + Vite full-stack SaaS with `admin`, `staff`, and `customer` roles.
- **Key Patterns Adopted**:
  - **Three-Role RBAC**: `admin`, `staff`, and `customer` roles with role-guarded routes and tailored dashboards.
  - **Product & Plan Catalog**: `Product` entity + `Tax` + `Discount` (fixed/percent) models.
  - **Customer Portal & Admin/Staff Navigation**: Dedicated views for Products/Plans, Customers, Subscriptions, Invoices, Payments, Reports, and Profile.
  - **Reporting**: Clear separation of MRR, collected revenue in period, and outstanding balance.

---

## 4. Repository 3: `Invoxa` (Specialized Invoice Reference)
- **Architecture**: FastAPI invoice & analytics engine with ReportLab PDF generation and email logging.
- **Key Patterns Adopted**:
  - **Tax & Discount Calculation**: Configurable tax rates, fixed/percentage discounts, and validation that discount cannot exceed total.
  - **Overdue Detection & Outstanding Balances**: Tracking `paid_minor` vs `total_minor` and transitioning overdue invoices.
  - **Notification / Email Delivery Logging**: `EmailLog` / `Notification` record for dispatched invoice & dunning emails.
  - **Revenue Analytics**: Top customers, monthly collection trends, pending/overdue invoice counts.
