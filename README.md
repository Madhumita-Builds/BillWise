<div align="center">

<img src="frontend/public/favicon.svg" alt="BillWise Logo" width="56" height="56" />

# BillWise

### Subscription & Billing Management Platform

Turn recurring subscriptions, invoicing, and payment tracking into an organised financial workflow.

![React 19](https://img.shields.io/badge/React_19-123B2A?style=for-the-badge&logo=react&logoColor=9BE7B5)
![FastAPI](https://img.shields.io/badge/FastAPI-0D281C?style=for-the-badge&logo=fastapi&logoColor=35B875)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL_16-153D2B?style=for-the-badge&logo=postgresql&logoColor=9BE7B5)
![Celery & Redis](https://img.shields.io/badge/Celery_%2B_Redis-071A13?style=for-the-badge&logo=redis&logoColor=35B875)
![Docker](https://img.shields.io/badge/Docker_Compose-123B2A?style=for-the-badge&logo=docker&logoColor=9BE7B5)

**Every subscription, tax invoice, and ledger entry — accounted for in paise.**

BillWise gives **Administrators**, **Staff**, and **Customers** dedicated role-isolated portals backed by FastAPI, PostgreSQL, Decimal-exact GST & proration math, ReportLab PDF invoices, and automated Celery Beat billing jobs.

<h3><a href="https://bill-wise-taupe-alpha.vercel.app/">Try BillWise Live</a> — explore Customer, Staff &amp; Admin portals</h3>

[Live Demo](https://bill-wise-taupe-alpha.vercel.app/) · [API Docs](https://billwise-api-h8p6.onrender.com/docs) · [Architecture](docs/architecture/system-architecture.md)

<!-- Add your captured screenshot at docs/screenshots/landing-page.png and uncomment below:
<img src="docs/screenshots/landing-page.png" alt="BillWise Landing Page" width="900" />
-->

</div>

---

## Table of Contents

- [Key Features](#key-features)
- [User Roles & Permissions](#user-roles--permissions)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Subscription Lifecycle](#subscription-lifecycle)
- [Billing & Payment Workflow](#billing--payment-workflow)
- [Database & API Overview](#database--api-overview)
- [Project Directory Structure](#project-directory-structure)
- [Getting Started (Docker Recommended)](#getting-started-docker-recommended)
- [Manual Local Setup](#manual-local-setup)
- [Environment Configuration](#environment-configuration)
- [Testing](#testing)
- [Security & Authentication](#security--authentication)
- [Current Limitations & Future Improvements](#current-limitations--future-improvements)
- [Documentation Index](#documentation-index)
- [Contributing](#contributing)

---

## Key Features

- **Role-Based Portals:** Dedicated dashboards for **Admin**, **Staff**, and **Customer** with strict JWT role enforcement and customer data isolation.
- **Dynamic Plan Catalog:** Admin-managed products and monthly/yearly subscription plans with archive/restore support and live visibility on `/pricing` and in the customer subscription modal.
- **Subscription Lifecycle & Proration:** Validated state machine (`trialing`, `active`, `paused`, `past_due`, `suspended`, `cancelled`, `expired`) with calendar-safe renewal dates and second-level mid-cycle upgrade/downgrade proration.
- **Invoicing & ReportLab PDF Statements:** Itemized subscription and one-time invoices with configurable GST rates, percentage/fixed coupons, partial/full payment tracking, and downloadable PDF tax invoices.
- **Append-Only Financial Ledger:** Immutable ledger entries recording invoice creation, payment success/failure, refunds, credit adjustments, and renewals.
- **Automated Background Jobs:** Celery Beat + Redis workers for due subscription renewals, dunning retries, overdue invoice marking, and asynchronous SMTP email delivery (captured in Mailpit during local development).
- **Simulated Payment Checkout & Razorpay Adapter:** Built-in simulated payment mode (`fake_gateway_mode=True`) for safe testing alongside a Razorpay adapter and HMAC webhook handler (`/api/webhooks/razorpay`).
- **Decoupled Cloud Quota Demo:** Plan-gated cloud server provisioning console (`cloud_servers`) demonstrating automatic feature locking when a subscription is `past_due` or `suspended`.

---

## User Roles & Permissions

| Capability | Customer | Staff | Admin |
|---|:---:|:---:|:---:|
| Browse public catalog (`/pricing`) | Yes | Yes | Yes |
| Subscribe, pause, resume, cancel, switch own plan | Yes | Yes | Yes |
| View own invoices, download PDFs, simulate test payment | Yes | Yes | Yes |
| View own payment history & personal ledger | Yes | Yes | Yes |
| Manage cloud server demo quotas | Yes | — | — |
| Search/create customers & assign subscriptions | — | Yes | Yes |
| Create one-time invoices & record partial/full payments | — | Yes | Yes |
| Issue full/partial refunds & send invoice emails | — | Yes | Yes |
| Manage products, plans, taxes & coupons | — | Read (tax/coupon) | Full CRUD |
| View global analytics (MRR, ARR, collection ratio, top customers) | — | Overview | Full Analytics |
| Manage staff/admin accounts & trigger background jobs | — | — | Yes |
| View global audit logs, billing events & notifications | — | — | Yes |

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Backend API** | Python 3.12+ (Docker `python:3.12-slim`), FastAPI (`>=0.115`), Uvicorn, Pydantic v2 |
| **Database & ORM** | PostgreSQL 16 (`postgres:16-alpine`), SQLAlchemy 2.0 (`asyncio` + `asyncpg`), Alembic |
| **Background Jobs** | Celery (`>=5.3`), Celery Beat, Redis 7 (`redis:7-alpine`) |
| **Authentication** | PyJWT (`HS256` access + refresh tokens), `bcrypt` password hashing |
| **PDF & Email** | ReportLab (`>=4.0`) in-memory PDFs, `smtplib` async Celery tasks + Mailpit (`1025`/`8025`) |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router 7, Axios, Chart.js (`react-chartjs-2`), Lucide Icons |
| **Testing & Lint** | Pytest, HTTPX (`AsyncClient`), `oxlint` |
| **Containers** | Docker & Docker Compose (`db`, `redis`, `mailpit`, `api`, `worker`, `beat`, `frontend`) |

---

## System Architecture

```mermaid
flowchart LR
    User["User Browser\n(Admin / Staff / Customer)"] -->|"HTTP :5173"| Nginx["Frontend Container\n(React 19 + Vite + Nginx)"]
    Nginx -->|"/api/* proxy"| API["FastAPI Backend\n(Uvicorn :8000)"]
    API -->|"Async SQLAlchemy"| DB[("PostgreSQL 16\n(:5433 -> :5432)")]
    API -->|"Enqueue tasks"| Redis[("Redis 7\n(:6379)")]
    Beat["Celery Beat"] -->|"Scheduled scans"| Redis
    Redis -->|"Execute tasks"| Worker["Celery Worker"]
    Worker --> DB
    Worker -->|"SMTP"| Mailpit["Mailpit / SMTP\n(:1025 / :8025)"]
```

For detailed module breakdowns, see [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md), [docs/architecture/backend-architecture.md](docs/architecture/backend-architecture.md), and [docs/architecture/frontend-architecture.md](docs/architecture/frontend-architecture.md).

---

## Subscription Lifecycle

```mermaid
stateDiagram-v2
    [*] --> trialing : trial_days > 0
    [*] --> active : trial_days == 0
    trialing --> active : Trial converts
    active --> paused : Customer pauses
    paused --> active : Customer resumes
    active --> past_due : Payment fails
    past_due --> active : Dunning retry / payment succeeds
    past_due --> suspended : Max retries exceeded
    suspended --> active : Balance settled
    active --> cancelled : Cancelled
    paused --> cancelled : Cancelled
    past_due --> cancelled : Cancelled
    active --> expired : Period ends
```

See [docs/architecture/subscription-lifecycle.md](docs/architecture/subscription-lifecycle.md) for transition validation and proration rules.

---

## Billing & Payment Workflow

1. **Plan Subscription or One-Time Invoice:** A customer subscribes to an active plan (optionally applying a coupon) or staff generates a one-time invoice.
2. **Decimal Monetary Calculation (`billing_math.py`):** All prices are stored as integer **paise** (`1 INR = 100 paise`). Coupon discounts apply before configurable GST (`tax_configurations`), and mid-cycle plan switches generate `proration_credit` and `proration_charge` line items with consistent tax handling.
3. **Payment Settlement / Simulation:**
   - In development (`fake_gateway_mode=True`), customers can test both `succeeded` and `failed` outcomes via `POST /api/invoices/{id}/simulate-payment`.
   - Staff can record partial or full manual payments (`POST /api/invoices/{id}/record-payment`) and process refunds (`POST /api/payments/{id}/refund`).
4. **Ledger & Notifications:** Every invoice, payment, and refund appends an entry to `ledger_entries`, emits a `billing_events` record, and queues an email notification via Celery.

---

## Database & API Overview

- **Database Schema:** 18 PostgreSQL tables managed across 4 Alembic migrations ([docs/architecture/database-design.md](docs/architecture/database-design.md)).
- **API Reference:** Interactive Swagger UI is served at `http://localhost:8000/docs` when running, and all endpoints are summarized in [docs/api/api-overview.md](docs/api/api-overview.md).

---

## Project Directory Structure

```text
BILLWISE/
├── backend/
│   ├── alembic/                  # Alembic env & 4 schema migrations
│   ├── app/
│   │   ├── api/                  # FastAPI routers & RBAC dependencies
│   │   ├── core/                 # Config, DB, security, billing_math, celery_app
│   │   ├── jobs/                 # Renewal/dunning scanners & Celery tasks
│   │   ├── models/               # SQLAlchemy models & enums
│   │   ├── schemas/              # Pydantic schemas
│   │   └── services/             # Business services & ReportLab PDF generator
│   ├── scripts/                  # Seed & verification scripts
│   ├── tests/                    # Pytest test suite
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── public/                   # favicon.svg
│   ├── src/
│   │   ├── api/                  # Axios client with refresh-token interceptor
│   │   ├── components/           # BillWiseLogo, DashboardShell, Navbar, modals
│   │   ├── context/              # AuthContext
│   │   └── pages/                # Landing, Pricing, Login, Register, Dashboards
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── docs/
│   ├── api/                      # API overview
│   ├── architecture/             # System, backend, frontend, DB, lifecycle docs
│   ├── screenshots/              # Application screenshot directory
│   └── setup/                    # Development setup guide
├── .env.example
├── CHANGELOG.md
├── CONTRIBUTING.md
└── docker-compose.yml
```

---

## Getting Started (Docker Recommended)

### Prerequisites
- Docker Desktop (or Docker Engine + Docker Compose v2)

### Run the Complete Stack

1. Copy the environment template:
   ```bash
   cp .env.example .env
   ```
2. Build and start all 7 services (`db`, `redis`, `mailpit`, `api`, `worker`, `beat`, `frontend`):
   ```bash
   docker compose up -d --build
   ```
3. Open the application:
   - **Web Application:** `http://localhost:5173`
   - **API Swagger Docs:** `http://localhost:8000/docs`
   - **Mailpit Email Inbox:** `http://localhost:8025`

### Seeded Demo Accounts (Development Only)
The `api` container runs `alembic upgrade head && python -m scripts.seed` on startup. The `/login` page includes quick-access buttons for local testing:
- **Customer:** `customer@billwise.com` / `customer123`
- **Staff:** `staff@billwise.com` / `staff123`
- **Admin:** `admin@billwise.com` / `admin123`

---

## Manual Local Setup

See [docs/setup/development-setup.md](docs/setup/development-setup.md) for running Python/FastAPI, Celery Worker/Beat, and Vite locally outside Docker.

---

## Environment Configuration

All settings are loaded from `.env` via `backend/app/core/config.py`. See [`.env.example`](.env.example) for required and optional variables (`DATABASE_URL`, `REDIS_URL`, `SECRET_KEY` / `JWT_SECRET_KEY`, `RAZORPAY_*`, `COMPANY_*`, `SMTP_*`). Never commit `.env` or real secrets.

---

## Testing

### Backend Test Suite (inside Docker API container)
```bash
docker compose exec api pytest -v
```

### Frontend Lint & Production Build
```bash
cd frontend
npm run lint
npm run build
```

---

## Security & Authentication

- Passwords are hashed with `bcrypt`.
- Authentication uses short-lived JWT access tokens (`30` minutes default) and `7`-day refresh tokens with automatic Axios refresh rotation.
- Role-based guards (`require_admin`, `require_staff_or_admin`) protect administrative and staff endpoints, while customer endpoints enforce `customer.user_id == current_user.id`.
- Webhook verification checks Razorpay HMAC signatures when gateway secrets are configured.

---

## Current Limitations & Future Improvements

- **Simulated Payments by Default:** `fake_gateway_mode` defaults to `True` for safe local testing; live Razorpay checkout requires valid merchant credentials and production webhook URLs.
- **Email Delivery in Development:** Docker Compose routes emails to Mailpit (`http://localhost:8025`). Production deployment requires external SMTP credentials (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`).
- **CORS Origins:** `backend/app/main.py` currently whitelists `localhost:5173` and `localhost:3000`; production origins should be configured via environment settings before public deployment.
- **Frontend Code Splitting:** Vite reports a chunk-size advisory (`>500 kB` single JS bundle) due to `chart.js` and portal bundles; route-level `React.lazy` splitting can reduce initial bundle size.

---

## Documentation Index

- [System Architecture](docs/architecture/system-architecture.md)
- [Backend Architecture](docs/architecture/backend-architecture.md)
- [Frontend Architecture](docs/architecture/frontend-architecture.md)
- [Database Design](docs/architecture/database-design.md)
- [Subscription Lifecycle](docs/architecture/subscription-lifecycle.md)
- [API Overview](docs/api/api-overview.md)
- [Development Setup](docs/setup/development-setup.md)
- [User Testing Manual](docs/USER_TESTING_MANUAL.md)

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md).
