# BillWise Feature Matrix

| Module / Feature | Prior State | Target State | Source / Approach |
| :--- | :--- | :--- | :--- |
| **Auth & JWT + Refresh** | Working | Working + Profile, Password Change, Staff Mgmt | Existing BillWise + `subscription-management-system` pattern |
| **RBAC (`admin`, `staff`, `customer`)** | Partial (`admin`, `customer` only) | Full 3-role RBAC + customer isolation | `subscription-management-system` pattern |
| **Products & Plans** | Plans only | `Product` + `Plan` + features + archive | `subscription-management-system` pattern |
| **Customer Management** | Basic profile on register | Full CRUD, search, filter, history, ledger | New + `subledger_backend` pattern |
| **Subscription Lifecycle** | `TRIALING`, `ACTIVE`, `PAST_DUE`, `SUSPENDED`, `CANCELLED` | + `PAUSED`, `EXPIRED`, pause/resume/cancel/expire, partial unique index, calendar-safe renewal | `subledger_backend` pattern |
| **Recurring Billing & Celery Beat** | Worker tasks only, no Beat | Celery Beat schedule + idempotent renewal & retry + `BillingEvent` | `subledger_backend` pattern |
| **Invoices & Line Items** | Subscription invoices only | + One-time invoices, `paid_minor`, `PARTIAL`, `OVERDUE`, search/filter | `Invoxa` + `subledger_backend` pattern |
| **Tax & Coupons/Discounts** | Hardcoded 18% GST | Configurable `TaxConfiguration` + `Coupon` (fixed/percent, expiry, usage limit) | `Invoxa` + `subscription-management-system` pattern |
| **PDF Invoices & Email Log** | Working ReportLab PDF | + Tax/discount breakdown, `Notification` email dispatch log | Existing BillWise + `Invoxa` pattern |
| **Payments & Refunds** | Order + Razorpay webhook + simulator | + Partial/full payments, `Refund` model & workflow, idempotency | `subledger_backend` + Existing BillWise |
| **Financial Ledger** | Missing (`AuditLog` only) | Append-only `LedgerEntry` (`invoice_created`, `payment_success`, `payment_failure`, `refund`, `credit_adjustment`, `subscription_renewal`) | `subledger_backend` pattern |
| **Analytics & Reporting** | Basic MRR + 6-mo trend | + ARR, renewal rate, failed payments, overdue/outstanding, top customers, plan popularity | `Invoxa` + `subscription-management-system` pattern |
| **Frontend Website** | 5 pages | Public (Landing, Pricing, Login, Register) + Admin Portal + Staff Portal + Customer Portal | Existing BillWise + `subscription-management-system` UX |
| **Docker & DevOps** | `db`, `redis`, `api`, `worker` | + `beat` (Celery Beat) + `frontend` (Nginx/Vite) | `subledger_backend` + Existing BillWise |
