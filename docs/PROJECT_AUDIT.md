# BillWise Project Audit

## 1. Repository & Git State
- **Branch**: `build` (cleanly tracking `origin/build`).
- **Uncommitted Local Changes** (13 files): Modified `payments.py`, `subscriptions.py`, `subscription.py` schema, `payment_service.py`, `subscription_service.py`, `seed.py`, `test_proration.py`, `test_renewals.py`, `client.js`, `ChangePlanModal.jsx`, `CustomerDashboard.jsx`, `Login.jsx`, `Register.jsx`. All preserved intact.
- **Tech Stack**:
  - Backend: Python 3.11+ / FastAPI (async), SQLAlchemy 2.0 (asyncpg), PostgreSQL 16 (Docker), Alembic, Pydantic v2, PyJWT, bcrypt, ReportLab, Celery 5.3, Redis 7, Pytest + HTTPX.
  - Frontend: React 19, Vite 8, Tailwind CSS v4, Axios, Chart.js (`react-chartjs-2`), Lucide React, React Router DOM v7.

## 2. Existing Strengths
1. **Integer-Paise Precision**: Monetary values stored in minor units (`price_minor`, `subtotal_minor`, `tax_minor`, `total_minor`, `amount_minor`), eliminating floating-point drift.
2. **Async SQLAlchemy + Repository Pattern**: Clean separation of `api/` -> `services/` -> `repositories/` -> `models/`.
3. **Second-Level Proration**: Mid-cycle plan changes calculate unused credit and remaining charge to the second.
4. **Dunning & Renewals**: Automated renewal scanner (`app/jobs/renewals.py`) and dunning retry engine (`app/jobs/dunning.py`) with `AuditLog` entries.
5. **In-Memory PDF Generation**: ReportLab compiles GST-itemized PDF invoices in `io.BytesIO` with IDOR checks.
6. **Decoupled Cloud Console**: Simulated SaaS feature gating (`/api/cloud/*`) demonstrating billing-driven quotas and throttling.

## 3. Identified Gaps & Bugs
1. **Missing Roles & Staff Workflow**: `UserRole` only has `admin` and `customer`; `staff` role and staff management/dashboard are missing.
2. **Incomplete Subscription State Machine**: Missing `PAUSED` and `EXPIRED` states and pause/resume/cancel/expire operations. Missing DB-level partial unique index preventing duplicate active subscriptions per customer/plan.
3. **Missing Financial Ledger & Refunds**: `AuditLog` exists, but an append-only `LedgerEntry` financial ledger (`invoice_created`, `payment_success`, `payment_failure`, `refund`, `credit_adjustment`, `subscription_renewal`) and `Refund` model/workflow are missing.
4. **Missing Products, Coupons & Tax Config**: No `Product` catalog grouping plans, no `Coupon` (fixed/percentage, expiry, usage limits), and no configurable `TaxConfiguration` (18% GST is hardcoded).
5. **Partial Payments & Overdue Tracking**: `Invoice` lacks `paid_minor`, `outstanding_minor`, `PARTIAL`/`OVERDUE` statuses, and partial payment recording.
6. **One-Time Invoices**: Invoices currently require `subscription_id`; standalone/one-time invoices are not supported.
7. **Celery Beat Scheduling**: `celery_app.py` defines tasks but has no `beat_schedule` and `docker-compose.yml` has no `beat` service.
8. **CORS, Request IDs & Rate Limiting**: `main.py` lacks `CORSMiddleware`, structured request-ID logging middleware, and Redis-aware health checks.
9. **Frontend Completeness**: Currently only 5 routes (`/`, `/login`, `/register`, `/dashboard`, `/admin`). Missing public `/pricing` page, `/staff` portal, dedicated Admin sub-pages (Customers, Staff/Users, Products & Plans, Coupons & Taxes, Invoices, Payments, Financial Ledger, Audit Logs, Settings), Customer sub-pages (My Subscriptions, Available Plans, My Invoices & Details, Payment History, Profile & Settings), and Docker `frontend` service.
