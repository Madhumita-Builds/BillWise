# Reference Attribution

This document records architectural patterns and engineering concepts studied from the three reference repositories and how they were applied in BillWise.

## License Note
None of the three reference repositories (`subledger_backend`, `subscription-management-system`, `Invoxa`) contained a `LICENSE` file at the time of inspection. Accordingly, **no source files were copied verbatim**. All implementations in BillWise were independently written to be compatible with BillWise's existing async SQLAlchemy 2.0 + integer-paise architecture.

## Attributions

1. **`utkarsh-vats/subledger_backend`** (https://github.com/utkarsh-vats/subledger_backend)
   - **Patterns Referenced**: Append-only `LedgerEntry` design and caller-owned transaction boundary; subscription `PAUSED`/`EXPIRED` lifecycle and partial unique index on active subscriptions; `PaymentAttempt` idempotency + `IntegrityError` race-condition handling; `Invoice` partial payment tracking; Celery Beat `beat_schedule` configuration.

2. **`arthi6/subscription-management-system`** (https://github.com/arthi6/subscription-management-system)
   - **Patterns Referenced**: Three-role RBAC (`admin`, `staff`, `customer`); `Product` + `Tax` + `Discount` catalog organization; Customer Portal / Staff / Admin dashboard workflows and navigation structure.

3. **`sandstacks/Invoxa`** (https://github.com/sandstacks/Invoxa)
   - **Patterns Referenced**: Configurable tax and discount calculation rules; overdue invoice status detection; email/notification dispatch logging (`Notification`); revenue analytics breakdown (collections vs outstanding, top customers).
