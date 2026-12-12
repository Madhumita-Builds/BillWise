# System Architecture

BillWise is a full-stack Subscription & Billing Management Platform composed of a React SPA frontend, an asynchronous FastAPI backend, a PostgreSQL relational database, a Redis broker, and Celery background workers with Celery Beat scheduling.

## High-Level Architecture

```mermaid
flowchart LR
    User["User Browser\n(Admin / Staff / Customer)"] -->|"HTTP :5173"| Nginx["Frontend Container\n(React 19 + Vite + Nginx)"]
    Nginx -->|"/api/* reverse proxy"| API["FastAPI Backend\n(Uvicorn :8000)"]
    API -->|"Async SQLAlchemy + asyncpg"| DB[("PostgreSQL 16\n(:5433 -> :5432)")]
    API -->|"Enqueue async tasks"| Redis[("Redis 7\n(:6379)")]
    Beat["Celery Beat\n(Cron Scheduler)"] -->|"Daily renewal / dunning / overdue"| Redis
    Redis -->|"Consume tasks"| Worker["Celery Worker\n(app.jobs.tasks)"]
    Worker -->|"Update billing & ledger"| DB
    Worker -->|"SMTP email delivery"| Mailpit["Mailpit / SMTP\n(:1025 / UI :8025)"]
    API -->|"Simulated or Razorpay adapter"| Gateway["Payment Gateway\n(Fake / Razorpay)"]
```

## Runtime Services (`docker-compose.yml`)

| Service | Image / Build | Port(s) | Responsibility |
|---|---|---|---|
| `frontend` | `frontend/Dockerfile` (Node 22 build + Nginx 1.27) | `5173:80` | Serves compiled React SPA and proxies `/api/*` to `api:8000` |
| `api` | `backend/Dockerfile` (`python:3.12-slim`) | `8000:8000` | Runs `alembic upgrade head`, `scripts.seed`, and Uvicorn FastAPI server |
| `db` | `postgres:16-alpine` | `5433:5432` | Primary ACID relational database storing users, plans, subscriptions, invoices, payments, ledger |
| `redis` | `redis:7-alpine` | `6379:6379` | Celery message broker and result backend |
| `worker` | `backend/Dockerfile` | — | Executes asynchronous Celery tasks (renewals, dunning retries, overdue marking, SMTP emails) |
| `beat` | `backend/Dockerfile` | — | Schedules periodic Celery Beat cron jobs |
| `mailpit` | `axllent/mailpit:latest` | `1025`, `8025` | Local SMTP capture server and web inbox UI (`http://localhost:8025`) |

## Key Architectural Principles

1. **Layered Backend Separation:** Route handlers in `backend/app/api/` handle HTTP validation and RBAC dependencies, delegating business workflows to `backend/app/services/` and `backend/app/core/billing_math.py`.
2. **Monetary Precision:** All monetary values are stored in PostgreSQL as integer minor units (**paise**, `1 INR = 100 paise`) and computed using Python `Decimal` (`ROUND_HALF_UP`).
3. **Concurrency & Idempotency:** Database partial unique indexes (e.g., one active subscription per customer/plan, unique billing cycle per subscription window) and `idempotency_keys` prevent duplicate renewals, duplicate invoices, and duplicate payments.
4. **Append-Only Financial Ledger:** Invoice creation, payment success/failure, refunds, and renewals record immutable `ledger_entries`.
5. **Development vs. Live Integrations:** Payments default to `fake_gateway_mode=True` (simulated checkout) and emails route to Mailpit in Docker unless real Razorpay and SMTP credentials are configured.
