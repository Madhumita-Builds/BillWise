# BillWise Target Architecture

## 1. Layered Backend Architecture
```
API Routers (app/api/)        -> HTTP validation, RBAC deps, response serialization
       │
Services (app/services/)        -> Business rules, state machine, transaction boundaries
       │
Repositories (app/repositories/) -> Async SQLAlchemy 2.0 queries
       │
Models (app/models/)            -> PostgreSQL schema, constraints, partial unique indexes
```

## 2. Core Financial Principles
- **Integer Minor Units**: All monetary amounts (`price_minor`, `subtotal_minor`, `discount_minor`, `tax_minor`, `total_minor`, `paid_minor`, `amount_minor`) are stored as integers (paise for INR). Calculations use Python `Decimal` / exact integer rounding (`ROUND_HALF_UP`).
- **Append-Only Financial Ledger**: `ledger_entries` records every financial event (`invoice_created`, `payment_success`, `payment_failure`, `refund`, `credit_adjustment`, `subscription_renewal`) inside the same DB transaction as the triggering operation. No `PUT`/`PATCH`/`DELETE` endpoints exist for ledger entries.
- **Separate Audit Trail**: `audit_logs` records non-financial business actions (plan updates, pauses, cancellations, role changes, dunning transitions).

## 3. Subscription State Machine
```
TRIALING ──> ACTIVE <──> PAUSED
   │            │           │
   │            v           │
   │        PAST_DUE        │
   │            │           │
   │            v           │
   │        SUSPENDED       │
   │            │           │
   v            v           v
EXPIRED <── CANCELLED (terminal)
```

## 4. Background Processing
- **Redis 7** serves as the Celery broker and result backend.
- **Celery Worker** executes `process_billing_renewals_task`, `process_dunning_retries_task`, `mark_overdue_invoices_task`, and `send_billing_notification_task`.
- **Celery Beat** schedules daily renewal scans, dunning retries, and overdue invoice checks.
