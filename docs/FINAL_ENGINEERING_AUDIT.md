# BillWise — Final Engineering Audit (Phase 0 Baseline)

**Audit Date:** 2026-12-14
**Active Branch:** `main` (with uncommitted Heritage Forest UI refinement & Phase A financial integrity fixes)

---

## Feature Classification Matrix

| Feature Area | Status | Notes & Evidence |
|---|---|---|
| **Authentication & JWT RBAC** | Implemented & Verified | Register, login, refresh token rotation, `get_current_user`, `require_admin`, `require_staff_or_admin`, `is_active` check (`app/api/auth.py`, `app/api/deps.py`). Missing password-reset and email-verification workflows. |
| **Subscription Lifecycle & State Machine** | Implemented & Unverified (pytest blocked locally) | `SubscriptionService` + `subscription_state_machine.py` support `TRIALING`, `ACTIVE`, `PAST_DUE`, `PAUSED`, `SUSPENDED`, `CANCELLED`, `EXPIRED`, `relativedelta` calendar-safe dates, pause/resume delta shifting, and idempotent `BillingCycle` renewal. |
| **Proration Engine** | Implemented & Unverified (pytest blocked locally) | Exact `Decimal` arithmetic in integer minor units (paise) with second-level precision (`app/core/billing_math.py`), `ROUND_HALF_UP`, credit + charge line items, and tax recalculation. |
| **Invoice Generation & ReportLab PDF** | Implemented & Verified | Unique sequential `INV-YYYY-NNNNNN` numbers, line items, coupons, GST (`compute_tax_minor`), and in-memory ReportLab PDF streaming (`app/services/pdf_service.py`). Customer/plan/tax snapshots on invoices need immutability hardening if profiles/prices mutate. |
| **Financial Ledger (Append-Only)** | Implemented & Verified | `LedgerService.record()` flushes within caller transaction (`INVOICE_CREATED`, `PAYMENT_SUCCESS`, `PAYMENT_FAILURE`, `REFUND`, `PRORATION_CREDIT`). |
| **Payment Gateway (Razorpay + Simulator)** | Simulated Intentionally / Partial Live | `FakePaymentGateway` (`fake_gateway_mode=True`) + `RazorpayGateway` order creation & HMAC-SHA256 webhook verification (`app/core/payment_gateway.py`, `app/api/webhooks.py`). Live Razorpay credentials not configured. |
| **Payment Settlement & Concurrency** | Partially Implemented | Settlement logic duplicated across `PaymentService.record_payment`, `PaymentService.process_webhook_event`, `PaymentService.simulate_invoice_payment`, and `DunningService.execute_dunning_retry`; lacks `SELECT ... FOR UPDATE` row locking on `Invoice`. |
| **Dunning & Automated Renewals** | Fixed (Unverified via pytest) | `DunningService` and `jobs/dunning.py` updated to handle `OPEN`/`PARTIALLY_PAID`/`OVERDUE`, settle `outstanding_minor`, record ledger entries, and enforce idempotency. |
| **Refund Handling** | Implemented & Verified | Full & partial refunds (`PaymentService.refund_payment`), cumulative refund cap (`payment.amount_minor - already_refunded`), invoice `paid_minor` & status reversal, and negative `REFUND` ledger entry. |
| **Email & Notifications** | Simulated Intentionally / Implemented | `NotificationService` + Celery task `send_billing_notification_task` distinguish `MOCKED` (when `smtp_host` is blank), `PENDING`, `SENT`, and `FAILED` (`app/services/notification_service.py`, `app/jobs/tasks.py`). |
| **Plan Entitlements & Cloud Quotas** | Partially Implemented | `TIER_LIMITS` in `app/api/cloud.py` is hardcoded by `plan.code` (`free`, `starter`, `pro`, `business`, `enterprise`) rather than stored dynamically on `Plan`. |
| **Simulated Cloud Infrastructure** | Simulated Intentionally | `CloudServer` CRUD gated by subscription status (`PAST_DUE`/`SUSPENDED`/`CANCELLED` locked) and tier quotas. |
| **Admin Analytics & Staff Operations** | Implemented & Verified | `_compute_metrics` updated to compute `gross_collected_minor`, `refunded_minor`, `net_collected_minor`, and `non_cancelled_ratio_percent`. Large list endpoints (`/invoices`, `/customers`, `/ledger`) lack full pagination metadata. |
| **Safe Public Demo Isolation** | Missing | `Login.jsx` exposes shared `Customer`, `Staff`, and `Admin` demo buttons without `VITE_ENABLE_DEMO_LOGIN` gating or backend `DEMO_MODE` safeguards (shared demo users can call `/auth/change-password`). |
| **GitHub Actions CI** | Missing | `.github/workflows/` does not exist yet. |
| **Backend Pytest Suite** | Blocked by Environment | Windows Application Control blocks `asyncpg` `.pyd` DLL in local Python CLI and WSL returns `Wsl/E_ACCESSDENIED` in sandbox; however, live FastAPI backend is reachable at `http://localhost:8000` for API-level E2E verification. |
