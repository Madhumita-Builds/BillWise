# Backend Architecture

The BillWise backend is built with **Python 3.12+** (Docker runtime `python:3.12-slim`), **FastAPI**, **SQLAlchemy 2.0 (async)**, **Alembic**, **Pydantic v2**, and **Celery 5**.

## Directory Layout (`backend/`)

```text
backend/
├── alembic/
│   ├── env.py
│   └── versions/                 # 4 schema migrations
├── app/
│   ├── api/                      # FastAPI routers & RBAC dependencies
│   │   ├── admin.py              # Admin metrics, analytics, staff, job triggers
│   │   ├── auth.py               # Register, login, refresh, profile, password
│   │   ├── catalog.py            # Products, plans, taxes, coupons
│   │   ├── cloud.py              # Decoupled cloud server quota demo
│   │   ├── customers.py          # Staff/Admin customer CRUD & financial history
│   │   ├── deps.py               # JWT auth & role dependencies
│   │   ├── health.py             # /api/health & /api/health/ready
│   │   ├── ledger.py             # Customer & Admin/Staff ledger endpoints
│   │   ├── payments.py           # Invoices, one-time invoices, pay, PDF, simulate
│   │   ├── subscriptions.py      # Subscription CRUD, change-plan, pause/resume/cancel
│   │   └── webhooks.py           # Razorpay HMAC webhook receiver
│   ├── core/
│   │   ├── billing_math.py       # Decimal-exact tax, discount, and proration math
│   │   ├── celery_app.py         # Celery & Beat schedule configuration
│   │   ├── config.py             # Pydantic Settings (.env)
│   │   ├── database.py           # AsyncEngine & AsyncSession factory
│   │   └── security.py           # bcrypt hashing & PyJWT encode/decode
│   ├── jobs/
│   │   ├── renewals.py           # Idempotent renewal, dunning, overdue scanners
│   │   └── tasks.py              # Celery tasks & async email dispatch
│   ├── models/                   # SQLAlchemy ORM models & StrEnum types
│   ├── schemas/                  # Pydantic request/response schemas
│   ├── services/                 # Business logic services
│   │   ├── auth_service.py
│   │   ├── catalog_service.py
│   │   ├── dunning_service.py
│   │   ├── email_templates.py
│   │   ├── ledger_service.py
│   │   ├── notification_service.py
│   │   ├── payment_service.py
│   │   ├── pdf_service.py        # ReportLab in-memory PDF tax invoices
│   │   ├── subscription_service.py
│   │   └── subscription_state_machine.py
│   └── main.py                   # FastAPI app, CORS, X-Request-ID middleware
├── scripts/
│   ├── seed.py                   # Idempotent demo users, plans, taxes, coupons
│   ├── setup_db.py
│   └── verify_e2e.py
└── tests/                        # Pytest integration & unit test suite
```

## Request Lifecycle & Middleware

- `request_id_and_logging_middleware` in `backend/app/main.py` attaches an `X-Request-ID` response header and logs method, path, status code, and latency in milliseconds.
- `app/api/deps.py` validates JWT bearer tokens (`get_current_user`) and enforces role guards (`require_admin`, `require_staff_or_admin`, etc.).
- Customers are strictly scoped to their own `Customer` record (`user_id == current_user.id`) across subscriptions, invoices, PDF downloads, payments, and ledger entries.

## Background Workers (`app/core/celery_app.py` & `app/jobs/tasks.py`)

Celery Beat schedules three periodic jobs (configurable via `BEAT_SCHEDULE_TYPE`, `BEAT_CRON_HOUR`, `BEAT_CRON_MINUTE`, `BEAT_INTERVAL_MINUTES`):
1. `tasks.process_billing_renewals` — Scans active subscriptions whose `current_period_end` is due, creates a `BillingCycle`, advances the period, and generates a renewal invoice idempotently.
2. `tasks.process_dunning_retries` — Retries past-due invoices/subscriptions and advances dunning state.
3. `tasks.mark_overdue_invoices` — Marks past-due open invoices as `overdue`.

Email notifications are queued via Celery (`NotificationService`) and sent over SMTP (`SMTP_HOST`/`SMTP_PORT`, defaulting to Mailpit in Docker, or logged with `MOCKED` status when `SMTP_HOST` is blank).
