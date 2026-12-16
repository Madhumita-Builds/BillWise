<div align="center">

<img src="frontend/public/favicon.svg" width="52" height="52" alt="BillWise logo" />

# BillWise

**Subscription Management & Automated Billing Platform**

Manage recurring plans, issue GST invoices and trace each payment or refund back to the customer's balance.

![React 19](https://img.shields.io/badge/React_19-123B2A)
![FastAPI](https://img.shields.io/badge/FastAPI-12644B)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL_16-123B2A)

[Live demo](https://bill-wise-taupe-alpha.vercel.app/) · [Hosted API docs](https://billwise-api-h8p6.onrender.com/docs) · [Visual walkthrough](docs/SHOWCASE.md) · [Quick start](#quick-start) · [Architecture](#architecture)

</div>

> The hosted links point to the earlier deployment. The screenshots and engineering notes below cover `feat/billwise-stabilization`, which has not yet been deployed. All figures are fictional. [Capture notes](docs/SHOWCASE.md#capture-notes) explain changes since these screenshots.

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
| Web portals | React 19, Vite, React Router, Tailwind CSS, Axios and Chart.js |
| API and access | Python 3.12 in Docker, FastAPI, Pydantic, bcrypt and PyJWT access and refresh tokens |
| Persistence | PostgreSQL 16, async SQLAlchemy, asyncpg and Alembic |
| Jobs and documents | Celery, Redis 7, ReportLab and Mailpit for local SMTP capture |
| Delivery and checks | Docker Compose, Nginx, Pytest, HTTPX, Oxlint and GitHub Actions |

[Role checks](backend/app/api/deps.py) protect staff and admin operations. Customers can verify their email and reset a password with one-time tokens. The API checks invoice ownership before allowing customer downloads.

A customer owns subscriptions and invoices. A subscription links to a plan and its billing cycles. One-time invoices can stand alone. Payments reference invoices, and refunds reference both the payment and invoice. [Explore the data model, state transitions and job schedule](docs/architecture/system-architecture.md).

## Quick start

> **[Quick Start & Product Walkthrough](docs/QUICKSTART_AND_PRODUCT_WALKTHROUGH.md)** — Step-by-step instructions for launching BillWise locally and exploring its end-to-end subscription, billing, resource management and role-based operational workflows.

Use Git and Docker Desktop with Compose v2 on a trusted local machine. These PowerShell instructions assume a fresh checkout and unused ports. For the published default branch, use `git clone https://github.com/Madhumita-DevCraft/BillWise.git`. The command below requires the stabilization branch to be published. If it exists only locally, skip cloning and use the existing stabilization checkout.

```powershell
git clone --branch feat/billwise-stabilization https://github.com/Madhumita-DevCraft/BillWise.git
Set-Location BillWise
git branch --show-current
```

In the stabilization checkout, start here from the repository root.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Edit the local `.env` before startup. The [template](.env.example) defaults to local development and Mailpit. Set [private local portal passwords](docs/setup/development-setup.md#local-portal-accounts) before the first seed.

- Set `APP_ENV=development`, `POSTGRES_DB=billwise` and a local `POSTGRES_USER`. Choose a random URL-safe `POSTGRES_PASSWORD` and independent strong `SECRET_KEY` and `JWT_SECRET_KEY` values. Keep this file private.
- Set `SMTP_HOST=mailpit`, `SMTP_PORT=1025` and `SMTP_USE_TLS=false`. Leave gateway and external mail credentials blank. Keep `FAKE_GATEWAY_MODE=true`.
- [Compose](docker-compose.yml) builds the database URL from the PostgreSQL settings and supplies Redis internally. It forwards `SECRET_KEY` as the JWT signing fallback. Only explicitly mapped settings reach containers.

```powershell
docker compose up -d --build
docker compose logs --tail 30 api
```

The development API runs `alembic upgrade head` and `python -m scripts.seed` before Uvicorn starts. Open the [web app](http://localhost:5173), [API health check](http://localhost:8000/health), [Swagger UI](http://localhost:8000/docs) or [Mailpit inbox](http://localhost:8025). Sign in with the private local credentials you configured.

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

The interactive local demo uses fake payments and Mailpit. The [shared production demo](docs/setup/deployment-guide.md) only allows sign-in, refresh and read-only exploration without CSV exports. It blocks live order creation, restricts external SMTP dispatch and protects shared demo accounts from admin edits. It still permits data changes. Cloud servers are database records with simulated quotas. No AWS, Azure or Google Cloud resources are provisioned.

Return to standard development in the same shell with the following commands.

```powershell
docker compose @demo down
docker compose up -d
```

## Testing

[Regression tests](backend/tests) cover concurrent payments, duplicate captures, late failures, PDF snapshots, price grandfathering, quota checks, role permissions and one-time email verification and password reset tokens. [GitHub Actions](.github/workflows/ci.yml) defines backend and frontend jobs. The release check passed 76 backend cases on isolated PostgreSQL, including trial conversion and public demo restrictions. Hosted CI status is unverified.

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

- **Earlier deployment** · [Vercel frontend](https://bill-wise-taupe-alpha.vercel.app/) and [Render API](https://billwise-api-h8p6.onrender.com/docs). The [Render blueprint](render.yaml) includes PostgreSQL and Redis but omits the worker and Beat. Continuous scheduling and queued email delivery are unverified there.
- **Stabilization branch** · Redeployment is pending. Account links now go directly to the email recipient. Review historical notification data and rotate old credentials before publication. The [deployment guide](docs/setup/deployment-guide.md) covers environment separation and release checks. Razorpay order creation and signed webhooks have an adapter and contract tests. End-to-end sandbox settlement remains unverified. Refunds record local accounting entries.
- **Reporting** · [Admin analytics](backend/app/api/admin.py) uses active contracts at their agreed prices for recurring revenue. The renewal calendar also includes past-due contracts. Net collections subtract successful refunds.
- **Historical balances** · The [reconciliation utility](backend/scripts/reconcile_invoices.py) defaults to inspection of paid invoices whose recorded payment falls short. This narrow check cannot certify the entire ledger. New demo seeds reopen the fully refunded invoice. Existing databases retain their previous records.

## Origins and further reading

BillWise began as a collaborative **Infosys Springboard Internship 7.0** project. Credit for the original application belongs to the internship team. After the internship, **Madhumita Saha** refined the Heritage Forest portals and contributed billing safeguards, authentication improvements, regression tests and demo isolation on this branch. These personal enhancements carry no implied Infosys endorsement.

[Repository](https://github.com/Madhumita-DevCraft/BillWise) · [Engineering decisions](DECISIONS.md) · [Manual walkthrough](docs/FINAL_MANUAL_TESTING_GUIDE.md) · [API overview](docs/api/api-overview.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Reference attribution](docs/REFERENCE_ATTRIBUTION.md)

No standalone project license was found in this checkout.
