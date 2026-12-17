<div align="center">

<img src="frontend/public/favicon.svg" width="52" height="52" alt="BillWise logo" />

# BillWise

**Subscription Management & Automated Billing Platform**

Manage recurring plans, issue GST invoices and trace each payment or refund back to the customer's balance.

![React 19](https://img.shields.io/badge/React_19-172331?style=flat&logo=react&logoColor=61DAFB)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-172331?style=flat&logo=tailwindcss&logoColor=38BDF8)
![Python 3.12](https://img.shields.io/badge/Python_3.12-172331?style=flat&logo=python&logoColor=FFD343)
![FastAPI](https://img.shields.io/badge/FastAPI-172331?style=flat&logo=fastapi&logoColor=36D6BB)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL_16-172331?style=flat&logo=postgresql&logoColor=86BDEB)
![Redis 7](https://img.shields.io/badge/Redis_7-172331?style=flat&logo=redis&logoColor=FF655B)
![Celery](https://img.shields.io/badge/Celery-172331?style=flat&logo=celery&logoColor=B6E96E)
![Docker Compose](https://img.shields.io/badge/Docker_Compose-172331?style=flat&logo=docker&logoColor=57B6FF)

[Live demo](https://bill-wise-taupe-alpha.vercel.app/) · [Demo access](#demo-access) · [API overview](docs/api/api-overview.md) · [Visual walkthrough](docs/SHOWCASE.md) · [Quick start](#quick-start) · [Architecture](#architecture)

</div>

## Demo access

| How to explore | What you can do |
| --- | --- |
| **[Open a shared portal](https://bill-wise-taupe-alpha.vercel.app/login)** | Browse fictional records as Customer, Staff or Admin. All three portals are read-only. Changes, simulated payments, password updates and CSV exports are disabled. |
| **[Create a free customer account](https://bill-wise-taupe-alpha.vercel.app/register)** | Subscribe, switch plans, cancel, simulate payments on your own invoices, download PDFs and manage simulated servers within your quota. Staff and Admin access stays separate. |
| **[Run locally](#quick-start)** | Use each role’s full permissions to present the complete workflow, including staff collections, refunds and admin changes. Use the [isolated demo](#isolated-demo) for a separate set of sample records. |

**Try a simulated payment.** With a new customer account, choose a paid plan and skip the free trial if offered. Open the invoice, select **Simulate Pay**, choose a successful payment and compare the updated balance with the invoice PDF.

The hosted demo uses simulated payments and cloud resources. No money moves, no cloud infrastructure is provisioned and no external email is sent. Use fictional details. [Capture notes](docs/SHOWCASE.md#capture-notes) explain how the screenshots differ from the current interface.

![BillWise landing page with a subscription summary and recent invoices](docs/screenshots/landing-page.png)

## One invoice across three portals

A customer changes plans halfway through a month. What did they agree to pay? How much of the old plan remains unused? What should a downloaded invoice show after the customer edits their profile? BillWise keeps the subscription agreement, issued invoice and subsequent money movements separate so each question has a record to consult.

| Portal | Typical workflow |
| --- | --- |
| **Customer** · `/dashboard` | Switch, pause, resume or cancel a subscription, download invoices, simulate checkout and manage a cloud quota. |
| **Staff** · `/staff` | Find a customer, assign a plan, issue a one-time invoice, record a partial payment or process a refund. |
| **Admin** · `/admin` | Review collections and recurring revenue, edit plans, taxes and coupons, manage accounts and inspect the ledger. |

### Customer · From plan to balance

![Customer overview showing the Starter plan, next billing date, open invoice and available resources](docs/screenshots/customer-overview.png)

### Staff · Collect outstanding balances

![Staff invoice desk with overdue, partially paid and settled invoices alongside a one-time invoice form](docs/screenshots/staff-invoices.png)

### Admin · Review collections and plan mix

![Admin analytics with collection progress, recurring revenue, top customers and plan distribution](docs/screenshots/admin-analytics.png)

[Explore all 19 captures](docs/SHOWCASE.md), including the structured plan editor, simulated servers and payment records.

## Engineering decisions

| Problem | Implementation and effect |
| --- | --- |
| A catalog edit could reprice existing subscriptions | [SubscriptionService](backend/app/services/subscription_service.py) stores `agreed_price_minor` at signup and on a plan switch. Renewals and the old side of proration use that price. Legacy rows without it fall back to the current plan price. |
| A mid-cycle change can introduce rounding errors | [Proration](backend/app/core/billing_math.py) uses the remaining fraction of the period, Decimal arithmetic and half-up rounding to integer paise. A net downgrade credit gets a ledger adjustment. |
| Buyer or seller details change | New invoices store a billing snapshot alongside line items, tax and totals. [PDF downloads](backend/app/api/payments.py) prefer the snapshot. Older invoices may fall back to current details. |
| Two payments arrive together | [PaymentService](backend/app/services/payment_service.py) locks the invoice before validating a manual payment. It commits the payment, updated balance and ledger entry together, then attempts notification separately. |
| Clients retry requests or a gateway repeats a capture | Manual recording accepts a unique `Idempotency-Key`. The webhook handler checks the raw body signature, stored event IDs and payment state. These checks reduce duplicates without guaranteeing exactly-once delivery. |
| A payment is partially refunded | The service locks the invoice and payment, checks previous successful refunds, reduces the paid amount and appends a negative ledger entry. A balance can reopen. Ledger history is append-only by application convention. |
| Several servers fit individually but exceed the plan together | [Provisioning](backend/app/api/cloud.py) locks the customer row, totals existing server count, vCPUs and RAM, then checks the requested capacity and load balancer permission against [plan entitlements](backend/app/core/plan_entitlements.py). |

## Billing lifecycle

Customers get one trial across all plans, whether they subscribe directly or through Staff. Trial signup rejects coupons. Switching plans keeps the original trial end date. The renewal scan activates an uncancelled trial and issues its first bill at expiry. Paid plans without an eligible trial bill immediately. The diagram follows a nonzero balance.

```mermaid
flowchart TD
    A["Subscribe to a paid plan"] --> B["Apply eligible coupon, then calculate GST"]
    B --> C["Issue itemized invoice and record ledger entry"]
    R["Due active subscription"] --> S["Check for an existing renewal cycle"]
    S -->|New cycle| C
    C --> D["Staff records a payment"]
    D --> E["Lock invoice and validate amount"]
    E -->|Accepted| F["Commit payment, balance and ledger entry"]
    F --> G["Attempt notification"]
    F --> H{"Balance remaining?"}
    H -->|Yes| I["Partially paid"]
    I --> D
    H -->|No| J["Paid"]
    J -->|Refund approved| K["Reduce paid amount and append refund"]
```

**One settlement in the demo** · The Starter invoice shows ₹499.00 plus ₹89.82 GST. After a simulated ₹588.82 payment, the outstanding balance is ₹0.00.

<img src="docs/screenshots/invoice-paid.png" alt="Paid Starter PDF with GST, full payment and zero outstanding balance" width="440" />

[Compare the open and paid documents](docs/SHOWCASE.md#billing-and-financial-documents) · [Inspect the ledger](docs/SHOWCASE.md#financial-ledger)

## Architecture

The diagram shows the local Docker Compose stack. The [hosted demo](#deployment-and-boundaries) serves the frontend on Vercel and disables scheduled jobs.

```mermaid
flowchart TD
    Browser["Browser"] --> UI["React SPA served by Nginx"]
    UI -->|API proxy| API["FastAPI routes"]
    API --> Auth["JWT and role checks on protected routes"]
    Auth --> Services["Application services"]
    Services --> DB[("PostgreSQL")]
    Services --> PDF["ReportLab PDF"]
    Services --> Gateway["Fake gateway or Razorpay adapter"]
    Services --> Queue[("Redis")]
    Beat["Celery Beat"] --> Queue
    Queue --> Worker["Celery worker"]
    Worker --> Services
    Worker --> Mail["SMTP to local Mailpit"]
```

The API and worker share one Python codebase and database. Beat schedules scans for renewals, overdue invoices and payment retries. The worker runs them and delivers queued mail. Scheduled dunning models failed attempts and possible suspension. It does not automatically charge a saved card.

| Responsibility | Implementation |
| --- | --- |
| Web portals | JavaScript, React 19, Vite, React Router, Tailwind CSS, Lucide, Axios and Chart.js via react-chartjs-2 |
| API and access | Python 3.12 in Docker, FastAPI, Uvicorn, Pydantic Settings, email-validator, bcrypt and PyJWT |
| Persistence | PostgreSQL 16, async SQLAlchemy, asyncpg and Alembic |
| Jobs and documents | Celery, Redis 7, python-dateutil, ReportLab and Mailpit for local SMTP capture |
| Delivery and checks | Docker Compose, Nginx, Node.js, npm, Pytest, HTTPX, Oxlint and GitHub Actions |

[Role checks](backend/app/api/deps.py) protect staff and admin operations. Customers can verify their email and reset a password with one-time tokens. The API checks invoice ownership before allowing customer downloads.

A customer owns subscriptions and invoices. A subscription links to a plan and its billing cycles. One-time invoices can stand alone. Payments reference invoices, and refunds reference both the payment and invoice. [Explore the data model, state transitions and job schedule](docs/architecture/system-architecture.md).

## Quick start

Use Git and Docker Desktop with Compose v2. These PowerShell commands assume a fresh checkout and unused ports. For a guided tour, see the [product walkthrough](docs/QUICKSTART_AND_PRODUCT_WALKTHROUGH.md).

```powershell
git clone https://github.com/Madhumita-DevCraft/BillWise.git
Set-Location BillWise
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Edit the local `.env` before startup. The [template](.env.example) defaults to local development and Mailpit. Set [private local portal passwords](docs/setup/development-setup.md#local-portal-accounts) before the first seed.

- Set `APP_ENV=development`, `DEMO_MODE=false`, `POSTGRES_DB=billwise` and a local `POSTGRES_USER`. Choose a random URL-safe `POSTGRES_PASSWORD` and independent strong `SECRET_KEY` and `JWT_SECRET_KEY` values. Keep this file private.
- Set `SMTP_HOST=mailpit`, `SMTP_PORT=1025` and `SMTP_USE_TLS=false`. Leave gateway and external mail credentials blank. Keep `FAKE_GATEWAY_MODE=true`.
- [Compose](docker-compose.yml) builds the database URL from the PostgreSQL settings and supplies Redis internally. It forwards `SECRET_KEY` as the JWT signing fallback. Only explicitly mapped settings reach containers.

```powershell
docker compose up -d --build
docker compose logs --tail 30 api
```

The development API runs `alembic upgrade head` and `python -m scripts.seed` before Uvicorn starts. Open the [web app](http://localhost:5173), [API health check](http://localhost:8000/health), [Swagger UI](http://localhost:8000/docs) or [Mailpit inbox](http://localhost:8025). Choose a role with local quick login or sign in with your configured credentials.

Stop with `docker compose down` to retain PostgreSQL data. [Manual development setup](docs/setup/development-setup.md) covers running the app processes outside Docker.

## Isolated demo

The [demo override](docker-compose.demo.yml) points the API, worker and Beat at `billwise_demo`. Use a separate Compose project so its PostgreSQL volume and Redis queue stay separate from development. Stop the standard stack first to free the host ports. Keep the local settings above.

```powershell
docker compose down
$demo = @('-p','billwise-portfolio','-f','docker-compose.yml','-f','docker-compose.demo.yml')
docker compose @demo up -d --wait db redis mailpit
# First use only, on this new demo volume
docker compose @demo exec db sh -c 'createdb -U $POSTGRES_USER billwise_demo'
docker compose @demo up -d --build api frontend
docker compose @demo logs -f api
```

Wait for application startup, then press Ctrl+C to leave the log viewer. The API automatically migrates and runs the [fictional seed](backend/scripts/seed_demo_sanitized.py). On repeat starts skip `createdb`. If creation or migration fails, check the project and database before continuing.

```powershell
docker compose @demo up -d worker beat
```

| Fresh seed | Counts before user activity or scheduled jobs |
| --- | --- |
| Catalog and accounts | 5 plans, 20 customers, 20 subscriptions |
| Billing | 15 invoices, 11 payments, 1 refund, 27 ledger entries |
| Operations | 12 simulated servers, 19 mocked notifications |

The isolated stack uses simulated payments and captures outgoing mail in Mailpit. It runs in development mode with its own database. The [hosted access rules](#demo-access) apply only in public demo mode.

Return to standard development in the same shell with the following commands.

```powershell
docker compose @demo down
docker compose up -d
```

## Testing

[Regression tests](backend/tests) cover concurrent payments, duplicate captures, late failures, PDF snapshots, price grandfathering, quota checks, role permissions and one-time email verification and password reset tokens. [GitHub Actions](.github/workflows/ci.yml) defines backend and frontend jobs. The [demo access tests](backend/tests/test_public_demo_access.py) cover shared portal restrictions, customer checkout, PDF downloads and separation of customer records.

**Use a disposable database.** The [test fixture](backend/tests/conftest.py) changes subscription state. Stop any running stack to free ports, then run from the root with the local settings above. Each run creates a separate project and volume.

```powershell
$testProject = 'bwtest-' + [guid]::NewGuid().ToString('N')
$previousDb = $env:POSTGRES_DB
$env:POSTGRES_DB = 'billwise_test'
try {
    docker compose -p $testProject up -d --wait db redis
    if ($LASTEXITCODE -ne 0) { throw 'Test services failed to start' }
    docker compose -p $testProject run --build --rm -e APP_ENV=test api sh -c 'alembic upgrade head && python -m scripts.seed && pytest -v'
} finally {
    docker compose -p $testProject down
    $env:POSTGRES_DB = $previousDb
}
```

The test volume remains under the generated project name. For frontend checks use Node.js 22 with npm.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run lint
npm.cmd run build
Set-Location ..
```

## Deployment and boundaries

- **Hosted demo** · [Vercel](https://bill-wise-taupe-alpha.vercel.app/) serves the frontend and Render hosts the API. Check the [active demo settings](https://billwise-api-h8p6.onrender.com/api/auth/demo-status). The [Render blueprint](render.yaml) omits the Celery worker and Beat. Use the local stack to demonstrate scheduled renewals, retries and email delivery to Mailpit.
- **Payments** · The Razorpay adapter supports order creation and signed webhooks. End-to-end sandbox settlement remains unverified. Refunds record local accounting entries. See the [deployment guide](docs/setup/deployment-guide.md) for environment separation and release checks.
- **Reporting** · [Admin analytics](backend/app/api/admin.py) uses active contracts at their agreed prices for recurring revenue. The renewal calendar also includes past-due contracts. Net collections subtract successful refunds.
- **Historical balances** · The [reconciliation utility](backend/scripts/reconcile_invoices.py) defaults to inspection of paid invoices whose recorded payment falls short. This narrow check cannot certify the entire ledger. New demo seeds reopen the fully refunded invoice. Existing databases retain their previous records.

## Origins and further reading

BillWise began as a collaborative **Infosys Springboard Internship 7.0** project. Credit for the original application belongs to the internship team. After the internship, **Madhumita Saha** refined the Heritage Forest portals and contributed billing safeguards, authentication improvements, regression tests and demo isolation. These personal enhancements carry no implied Infosys endorsement.

[Repository](https://github.com/Madhumita-DevCraft/BillWise) · [Engineering decisions](DECISIONS.md) · [Manual walkthrough](docs/FINAL_MANUAL_TESTING_GUIDE.md) · [API overview](docs/api/api-overview.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Reference attribution](docs/REFERENCE_ATTRIBUTION.md)

No standalone project license was found in this checkout.
