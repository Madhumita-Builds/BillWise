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
- **Decision**: Production with `DEMO_MODE=true` permits sign-in, refresh and read-only exploration of an isolated fictional database. The API blocks exports and mutations. Login shortcuts only fill email addresses. Normal production rejects reserved identities.
- **Rationale**: Preserve hands-on workflows locally without granting shared visitors control of the dataset. Broker keys, results, queues and scheduler files are scoped by database, environment and mode.

## 6. Dynamic Plan Entitlements via Structured Features
- **Decision**: Resolve cloud compute quotas dynamically from `Plan.features` (`_resolve_plan_limits`) with fallback to `TIER_LIMITS`, and enforce non-destructive downgrade behavior (block new resource creation rather than deleting existing simulated servers).
- **Rationale**: Allows Admin-created plans to control quotas immediately without requiring schema changes or code deployments.


## Plan Entitlements & Subscription Price Grandfathering (2026-12-16)

- **Structured Plan Entitlements (`Plan.features` JSON)**:
  - Newly created/edited plans store `{"entitlements": {"max_servers": int, "max_vcpus": int, "max_ram_gb": int, "load_balancer_allowed": bool}, "highlights": [str, ...]}`.
  - `load_balancer_allowed` is a boolean feature gate (not a separate numeric quantity limit); servers with `has_load_balancer=True` count toward `max_servers`.
  - Unknown legacy `list[str]` plans without explicit quota strings fall back conservatively to Free-tier limits (`1 server, 1 vCPU, 2 GB RAM, load_balancer_allowed=false`) with `ambiguous_legacy=true`.
- **Subscription Price Grandfathering (`Subscription.agreed_price_minor`)**:
  - New subscriptions and voluntary plan changes snapshot `agreed_price_minor` from the catalog plan at the time of agreement.
  - Renewals and mid-cycle proration use `agreed_price_minor` (falling back to `plan.price_minor` only for legacy `NULL` rows where original agreed price cannot be assumed).
  - Resource entitlements update dynamically when an Admin edits a plan; if a quota reduction places an account over quota, existing servers are preserved (`over_quota=true`) while new provisioning is blocked.
- **JWT Session Invalidation**:
  - Password changes and resets set `User.password_changed_at = now`. `get_current_user` rejects any JWT whose `iat` precedes `password_changed_at`.
