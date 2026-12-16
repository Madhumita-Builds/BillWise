# BillWise architecture

[README](../../README.md#architecture) · [Billing flow](../../README.md#billing-lifecycle) · [Engineering decisions](../../DECISIONS.md)

## Request and task boundaries

[React Router](../../frontend/src/App.jsx) selects the portal. [Nginx](../../frontend/nginx.conf) serves the compiled frontend on port 5173 and proxies API calls to FastAPI on port 8000. Local Vite uses its own [development proxy](../../frontend/vite.config.js).

[FastAPI dependencies](../../backend/app/api/deps.py) resolve the signed-in user and check roles. Resource handlers also check ownership, for example before returning an invoice PDF. The [auth routes](../../backend/app/api/auth.py) use a refresh token to issue a new access token. Verification and password reset have separate one-time token flows. See the [release cautions](../setup/deployment-guide.md) before sharing a demo.

[Services](../../backend/app/services) coordinate SQLAlchemy sessions, repositories and billing calculations. The API and Celery worker run the same backend image with different commands. Both use PostgreSQL. Redis transports jobs and stores task results.

## Data model

Selected foreign keys from the [SQLAlchemy models](../../backend/app/models) are shown below. The diagram omits audit, configuration and authentication tables. [Alembic revisions](../../backend/alembic/versions) include nullable additions for invoice snapshots and agreed prices.

```mermaid
erDiagram
    CUSTOMER ||--o{ SUBSCRIPTION : holds
    PLAN ||--o{ SUBSCRIPTION : prices
    SUBSCRIPTION ||--o{ BILLING_CYCLE : spans
    PLAN ||--o{ BILLING_CYCLE : identifies
    CUSTOMER ||--o{ INVOICE : receives
    SUBSCRIPTION |o--o{ INVOICE : generates
    BILLING_CYCLE |o--o{ INVOICE : groups
    INVOICE ||--o{ INVOICE_LINE_ITEM : contains
    INVOICE ||--o{ PAYMENT : tracks
    PAYMENT ||--o{ REFUND : funds
    INVOICE ||--o{ REFUND : references
    CUSTOMER ||--o{ LEDGER_ENTRY : owns
    INVOICE |o--o{ LEDGER_ENTRY : explains
    CUSTOMER ||--o{ CLOUD_SERVER : allocates
```

A plan's current entitlements can change independently of its agreed subscription price. A stored invoice captures issued amounts and identity details. Later settlement changes the balance and status. The [PDF generator](../../backend/app/services/pdf_service.py) renders the document in memory when requested.

## Subscription rules

The [transition table](../../backend/app/services/subscription_state_machine.py) specifies legal changes. A legal transition still needs a caller. Both [subscription creation handlers](../../backend/app/api/subscriptions.py) call `subscribe_customer`, which starts active. A separate service method supports trial creation.

```mermaid
stateDiagram-v2
    [*] --> active
    [*] --> trialing : Trial service path
    trialing --> active
    active --> paused
    paused --> active
    active --> past_due
    past_due --> active
    past_due --> suspended
    suspended --> active
```

For clarity the diagram omits exits. Each of the five states above can transition to `cancelled` or `expired`. Both are terminal.

## Settlement and recovery

1. For a manual payment, [PaymentService](../../backend/app/services/payment_service.py) first checks a supplied idempotency key. Use a fresh key for each distinct payment and reuse it only for a retry of that operation.
2. The service locks the invoice with `SELECT FOR UPDATE` and rejects a manual amount above the outstanding balance. The payment, invoice changes and ledger entry commit together. A subsequent notification failure does not undo settlement.
3. The Razorpay handler verifies HMAC-SHA256 against the raw request body. It checks a payload event ID when present and generates a fresh ID otherwise. Payment-state and gateway-payment checks provide additional protection against repeated captures.
4. Refunds lock the invoice and payment and subtract successful earlier refunds from the refundable amount. A runtime refund can return the invoice to open or partially paid. The demo seed writes its own fixture directly.
5. [Reconciliation](../../backend/scripts/reconcile_invoices.py) targets historical paid rows with `paid_minor < total_minor`. Its default dry run reports candidate corrections. No repair is part of startup.

## Scheduled processing

The [Beat configuration](../../backend/app/core/celery_app.py) supplies these UTC defaults. [Worker tasks](../../backend/app/jobs/tasks.py) execute the scans.

| UTC | Job | Behavior |
| --- | --- | --- |
| 00:30 | Overdue invoices | Mark qualifying open or partially paid invoices overdue. |
| 01:00 | Dunning | Process due retries with `simulate_success=False`. Exhaustion can suspend the subscription. |
| 20:30 | Renewals | Scan due active subscriptions. Check for an existing cycle at the next period start and isolate failures with per-subscription rollback. |

The [notification service](../../backend/app/services/notification_service.py) records a notification and attempts to queue allowed SMTP deliveries. A mocked record does not mean a message was delivered. Local Compose exposes Mailpit on 8025 and SMTP on 1025.

## Runtime references

- [Compose](../../docker-compose.yml) publishes PostgreSQL on host port 5433 and Redis on 6379. The [demo override](../../docker-compose.demo.yml) changes the target database for all three backend processes. The [demo instructions](../../README.md#isolated-demo) also isolate the queue and volume with a separate project name.
- [Backend overview](backend-architecture.md), [frontend overview](frontend-architecture.md), [database notes](database-design.md) and [lifecycle notes](subscription-lifecycle.md) provide earlier design context. Use the models, migrations and route handlers above for current behavior.
