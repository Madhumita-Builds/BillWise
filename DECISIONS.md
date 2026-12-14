# BillWise — Architecture & Engineering Decisions (ADR)

## 1. Integer Minor Units for All Financial Calculations
- **Decision**: Store and compute all monetary values in integer minor units (paise) using Python `Decimal` with `ROUND_HALF_UP` for proration and tax percentages.
- **Rationale**: Eliminates binary floating-point rounding drift in invoices, proration credits, taxes, and ledger balances.

## 2. Append-Only Financial Ledger & Downgrade Credit Policy
- **Decision**: Every invoice creation, payment success, payment failure, refund, and downgrade proration credit writes an immutable row to `ledger_entries` within the same database transaction.
- **Downgrade Credit Policy**: Mid-cycle downgrades (`net_amount_due_minor < 0`) generate a ₹0 `PAID` proration invoice and record a `PRORATION_CREDIT` ledger entry for audit and manual adjustment. Credits are **not** automatically deducted from future renewal invoices or refunded as cash.
- **Rationale**: Guarantees an auditable financial trail; historical ledger entries are never updated or deleted.

## 3. Centralized Row-Locked Payment Settlement
- **Decision**: Consolidate payment settlement (`apply_payment_settlement`) inside `PaymentService` using PostgreSQL `SELECT ... FOR UPDATE` row locking on `Invoice` and `Payment` rows.
- **Rationale**: Prevents divergent state updates (such as `DunningService` previously setting `status=PAID` without updating `paid_minor`) and serializes concurrent webhooks, staff payments, and dunning retries.

## 4. Simulated vs. Live Payment Gateway Separation
- **Decision**: Keep `FakePaymentGateway` (`FAKE_GATEWAY_MODE=true`) explicitly separated from `RazorpayGateway`. Automated dunning settlement and `/simulate-payment` reject settlement when `FAKE_GATEWAY_MODE=false`.
- **Rationale**: Enables safe local/portfolio demonstrations and automated testing without risking unconfirmed settlement in live mode.

## 5. Safe Public Demo Isolation
- **Decision**: Gate Quick Demo Access on the frontend via `VITE_ENABLE_DEMO_LOGIN`, block password mutations and shared-demo disabling on the backend (`DEMO_MODE` + `demo_email_set`), and provide `scripts/seed_demo_sanitized.py` with strictly fictional data.
- **Rationale**: Allows portfolio visitors to explore Customer, Staff, and Admin portals without exposing personal data or allowing account lockout.

## 6. Dynamic Plan Entitlements via Structured Features
- **Decision**: Resolve cloud compute quotas dynamically from `Plan.features` (`_resolve_plan_limits`) with fallback to `TIER_LIMITS`, and enforce non-destructive downgrade behavior (block new resource creation rather than deleting existing simulated servers).
- **Rationale**: Allows Admin-created plans to control quotas immediately without requiring schema changes or code deployments.
