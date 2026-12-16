# BillWise — Quick Start & Product Walkthrough

A practical, step-by-step guide to launching BillWise locally in under two minutes and demonstrating its complete subscription, billing, cloud quota, and role-based workflows.

---

## 1. Quick Start — Local Environment

### Prerequisites
- **Docker Desktop** (with Compose v2) running on Windows.
- Working directory: `C:\Users\HP\Desktop\BILLWISE`

### First-Time Setup Only (Skip on Everyday Startups)
```powershell
Set-Location C:\Users\HP\Desktop\BILLWISE
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```
Edit `.env` once before your first boot:
- Set `APP_ENV=development`, `POSTGRES_DB=billwise`, `POSTGRES_USER=billwise`, a local `POSTGRES_PASSWORD`, and 32+ character `SECRET_KEY` / `JWT_SECRET_KEY`.
- Set `SMTP_HOST=mailpit`, `SMTP_PORT=1025`, `SMTP_USE_TLS=false`, `FAKE_GATEWAY_MODE=true`.
- Set private 16+ character local passwords for `DEMO_ADMIN_PASSWORD`, `DEMO_STAFF_PASSWORD`, and `DEMO_CUSTOMER_PASSWORD`.

Build and start all 7 services (`db`, `redis`, `api`, `worker`, `beat`, `frontend`, `mailpit`):
```powershell
docker compose up -d --build
```

### Everyday Startup (~30–60 seconds)
Once images and `.env` are already set up, start everything with one command (no rebuild or reseed needed):
```powershell
Set-Location C:\Users\HP\Desktop\BILLWISE
docker compose up -d
```

### Service URLs & Readiness Check
| Service | URL | Ready Check |
|---|---|---|
| **Web Application (React SPA)** | `http://localhost:5173` | Landing page renders |
| **Backend API Health** | `http://localhost:8000/health` | Returns `{"status":"ok"}` |
| **Swagger API Docs (Dev)** | `http://localhost:8000/docs` | Interactive OpenAPI UI loads |
| **Mailpit (Local Email Inbox)** | `http://localhost:8025` | Captures all outbound dev emails |

Verify all containers are healthy:
```powershell
docker compose ps
Invoke-RestMethod http://localhost:8000/health
```

### Stop & Quick Recovery
- **Stop cleanly (preserves database data):**
  ```powershell
  docker compose down
  ```
- **Quick recovery if a service fails to start:**
  ```powershell
  docker compose logs --tail 40 api
  docker compose restart api worker beat
  ```

---

## 2. Local Demo Accounts & 1-Click Quick Access

On `http://localhost:5173/login` (with `APP_ENV=development` and `DEMO_MODE=false`), **Local Quick Access** provides one-click sign-in buttons for **Customer**, **Staff**, and **Admin** with **full role-based read/write access** (no password entry required):

| Button / Role | Seeded Account | Purpose | Portal Route |
|---|---|---|---|
| **Customer** | `customer@billwise.com` | View active plan, pay invoices, download PDFs, manage cloud quotas | `/dashboard` |
| **Staff** | `staff@billwise.com` | Search customers, issue one-time invoices, record payments & refunds | `/staff` |
| **Admin** | `admin@billwise.com` | View MRR/ARR analytics, create/edit plans, inspect ledger, trigger jobs | `/admin` |

**Switching roles:** Click **Logout** at the bottom of the left sidebar, then click **Customer**, **Staff**, or **Admin** under **Local Quick Access** on `/login`.

**Fallback — Retrieve local `.env` passwords via PowerShell (if configured):**
```powershell
Get-Content C:\Users\HP\Desktop\BILLWISE\.env | Select-String '^DEMO_.*_PASSWORD='
```
*(In the current local `.env`, `DEMO_*_PASSWORD` variables are absent and the database uses random seed-time hashes — **Local Quick Access** on `/login` is the primary authentication method for local demonstrations.)*

---

## 3. Complete Product Walkthrough

Follow Steps **1–16** sequentially using one continuous scenario: fictional customer **Priya Deshmukh** subscribing to a newly created **Scale Growth** plan.

### Sample Inputs Used Throughout
| Field | Sample Value |
|---|---|
| **Admin Custom Plan** | Code: `scale-growth` *(append `-02`, `-03` on repeat runs)* · Name: `Scale Growth` · Price: `799` INR · Interval: `Monthly` · Trial: `0` · Max Servers: `3` · Total vCPUs: `6` · Total RAM: `12` GB · Load Balancers: `Unchecked` |
| **New Customer** | Name: `Priya Deshmukh` · Email: `priya.walkthrough@example.com` *(append a number like `02` on repeat runs)* · Password: `WalkthroughPass123!` |
| **Cloud Server** | Name: `priya-api-01` · Region: `ap-south-1 (Mumbai)` · vCPUs: `2` · RAM: `4` GB |

---

### A. Landing Page and Pricing
1. **Landing Page (`http://localhost:5173/`)**: Show the Heritage Forest hero (*"Your subscriptions. Under control."*), live product preview, billing lifecycle overview, and FAQ accordion.
2. **Pricing Page (`http://localhost:5173/pricing`)**: Toggle **Monthly / Yearly** billing and show the 5 seeded plans (`Free`, `Starter`, `Pro`, `Business`, `Enterprise`) with live prices and resource quotas fetched from PostgreSQL.

### B. Admin Portal — Plan Creation
3. **Sign in as Admin (`/login`)**: Open `http://localhost:5173/login` and click **Admin** under **Local Quick Access** -> lands on `/admin` (**Overview & Analytics**). Show MRR, ARR, Net Collected Revenue, and the **Revenue & Invoicing Trend** / **Plan Distribution** charts.
4. **Create a Custom Plan**: Open **Plans, Taxes & Coupons** in the sidebar. In **Create Plan**, enter the `Scale Growth` values from the table above (`₹799/mo`, `3` servers, `6` vCPUs, `12` GB RAM, Load Balancers unchecked) and click **Add Plan**.
   - *Expected*: `Scale Growth` appears in the Plans table with `3 srv · 6 vCPU · 12 GB · No LB`, and immediately appears on `/pricing`.

### C. Customer Onboarding
5. **Register Fictional Customer (`/register`)**: Log out, open `/register`, enter **Priya Deshmukh** (`priya.walkthrough@example.com`, `WalkthroughPass123!`), and click **Create account**.
   - *Expected*: Account is created, you are signed in to `/dashboard` (**Overview**), and Mailpit (`http://localhost:8025`) captures both a **Welcome to BillWise!** email and a **Verify your BillWise email address** token email.

### D. Subscription, Billing, PDF & Proration
6. **Subscribe to `Scale Growth` (or Paid Plan Immediately)**: On `/dashboard`, click **Change / Upgrade Plan** (or **Choose a Subscription Plan**), select **Scale Growth (`₹799/mo`)**, and click **Subscribe Now**.
   - *Tip for trial-eligible plans (`Starter`, `Pro`, `Business`):* Check **Skip 14-day free trial & start paid billing immediately** before clicking **Subscribe Now** so you are not placed into a free trial and receive a payable invoice right away.
   - *Expected*: Subscription becomes `Active` (`₹799/mo` agreed price locked), dashboard summary refreshes immediately, and an open invoice is generated for **₹799.00 + 18% GST (₹143.82) = ₹942.82**.
7. **Complete Simulated Payment**: Open **Billing & Invoices**, click **Simulate Pay** on the open invoice, select **Simulate Payment Success**, and confirm.
   - *Expected*: Invoice status changes to `PAID`, outstanding balance drops to `₹0.00`, and a payment receipt appears in Mailpit.
8. **Download Invoice PDF**: Click **PDF** on the paid invoice.
   - *Expected*: Downloads `INV-2026-XXXXXX.pdf` showing BillWise seller info, Priya's snapshotted billing identity, line item (`₹799.00`), GST (`₹143.82`), total (`₹942.82`), and `[PAID]` badge.
9. **Demonstrate Mid-Cycle Upgrade & Proration**: Click **Change / Upgrade Plan**, switch from **Scale Growth (`₹799/mo`)** to **Pro (`₹1,499/mo`)**, and confirm.
   - *Expected*: BillWise calculates second-level unused-time credit on `Scale Growth` and prorated charge for `Pro` with 18% GST, generates a prorated invoice, updates `agreed_price_minor` to `₹1,499/mo`, and shows the updated billing cycle dates.

### E. Cloud Resource Management
10. **Provision Simulated Cloud Server**: Open **Cloud Infrastructure** in the sidebar, click **Deploy Instance**, enter `priya-api-01` (`2` vCPUs, `4` GB RAM), and deploy.
    - *Expected*: Server appears as `RUNNING`, and usage updates against the plan's total vCPU/RAM/server quotas.
11. **Demonstrate Quota & Feature Gating**: Try deploying a server exceeding your remaining vCPU/RAM quota (or toggle Load Balancer if on a non-LB plan).
    - *Expected*: Backend locks the customer row and rejects the request with a clear `403` quota/entitlement message.

### F. Staff Portal
12. **Find Customer & Inspect Billing (`/staff`)**: Click **Logout** in the sidebar, then on `/login` click **Staff** under **Local Quick Access**. Open **Customers**, search `Priya Deshmukh`, and inspect her active subscription and invoices.
13. **Record a Partial Payment**: Open **Invoices**, create a one-time invoice for Priya (e.g., `1000` INR + 18% GST = `₹1,180.00`), then click **Record Pay** on it and record `500` INR (`₹500.00`).
    - *Expected*: Invoice moves to `PARTIALLY_PAID` with `₹680.00` remaining; Staff can also monitor overdue/failed invoices on **Overview**.

### G. Admin Financial Management
14. **Updated Metrics, Ledger & Refunds**: Click **Logout** in the sidebar, then on `/login` click **Admin** under **Local Quick Access**.
    - Check **Overview & Analytics**: Net Collected Revenue and Active Subscriptions reflect Priya's payments.
    - Open **Financial Ledger**: Inspect append-only `INVOICE_CREATED`, `PAYMENT_SUCCESS`, and proration entries.
    - *(Optional Refund)*: In **Customers, Invoices & Payments** (`/staff` → **Payments & Refunds**), issue a partial/full refund on a paid payment and confirm Admin **Net Collected Revenue** subtracts the refund while **Gross Collected** remains accurate.
15. **Audit Logs & Notifications**: Open **Events & Notifications** in `/admin` to show `plan.created`, `subscription.plan_changed`, `cloud.server_deployed`, and notification dispatch statuses (`SENT` via Mailpit / `MOCKED` if SMTP disabled).

### H. Additional Features (Optional Talking Points)
16. **Advanced Capabilities**:
    - **Automated Renewals & Dunning**: On `/admin`, use the **Background Jobs** panel to trigger renewal scans or dunning retries immediately without waiting for Celery Beat's daily schedule.
    - **Trial Lifecycle**: Creating a new customer subscription on `Starter` (without a coupon) starts a 14-day trial with no immediate invoice.
    - **Role-Based Access Control**: Navigating to `/admin` while signed in as `staff@billwise.com` redirects back to `/staff` (`403` on Admin APIs).
    - **Account Recovery & Cancellation**: `/forgot-password` issues a 30-minute one-time reset token to Mailpit and invalidates old JWT sessions; Customers can cancel subscriptions from `/dashboard`.

---

## 4. Three Walkthrough Durations

| Duration | Steps to Follow | Best For |
|---|---|---|
| **2-Minute Tour** | **Steps 1–3, 12, 14** (using pre-seeded `customer@billwise.com`, `staff@billwise.com`, `admin@billwise.com` — no new records created) | Quick recruiter screen-share or overview |
| **5-Minute Standard** | **Steps 1–2, 5–8, 12, 14** (register customer, subscribe to `Pro`, simulate payment, download PDF, view in Staff & Admin) | Standard portfolio demo |
| **10–15-Minute Comprehensive** | **Steps 1–16** (all sections including custom plan creation, proration upgrade, cloud quotas, partial payment, refund, ledger & audit) | Deep technical interview walkthrough |

---

## 5. Local vs. Hosted Environment

| Capability | Local Docker Stack | Hosted Portfolio Demo (`vercel.app` + `onrender.com`) |
|---|---|---|
| **Three Portals & Quick Demo Access** | 1-click **Local Quick Access** (`Customer`, `Staff`, `Admin`) with full read/write dev access (`APP_ENV=development`, `DEMO_MODE=false`) | Shared `Customer`, `Staff`, and `Admin` demo accounts are **read-only** via 1-click passwordless Quick Demo Access (`POST /api/auth/demo-login`); Staff/Admin demo sessions cannot view newly registered visitors' PII |
| **Customer Registration & Billing** | Full interactive lifecycle (`Skip free trial` option available for immediate payable invoices) | Self-registered visitors get isolated interactive subscriptions (with `Skip free trial` option for immediate billing), simulated payments, invoice PDFs, plan changes, and simulated cloud quotas (capped at 5 servers) |
| **Payments & Cloud** | Simulated (`FAKE_GATEWAY_MODE=true`) & simulated VPC | Simulated (`FAKE_GATEWAY_MODE=true`) & simulated VPC (no real charges or AWS/GCP provisioning) |
| **Email & Scheduled Jobs** | Mailpit (`:8025`) + Celery Worker & Beat | External SMTP suppressed (`SMTP_HOST` unset); Render free tier omits always-on Celery Worker/Beat |

---

## 6. Quick Troubleshooting & Repeatability

- **Backend not starting**: Run `docker compose logs --tail 40 api` and verify `.env` has valid `POSTGRES_*` and 32+ char `JWT_SECRET_KEY`.
- **Frontend not connecting**: Confirm `http://localhost:8000/health` returns `ok` and refresh `http://localhost:5173`.
- **PostgreSQL / Redis unavailable**: Run `docker compose up -d --wait db redis` then `docker compose restart api`.
- **Login failure**: Verify you are using the exact passwords from `.env` (or register a fresh customer on `/register`).
- **Missing plans**: Confirm `api` finished `alembic upgrade head && python -m scripts.seed` on first boot (`docker compose logs api`).
- **Invoice PDF failure**: Ensure `api` is running and you are logged in as the invoice's owner, Staff, or Admin.
- **Repeating the walkthrough cleanly**: Never delete or reset your `billwise` database; simply use a new email suffix (e.g. `priya.02@example.com`) and new plan code (e.g. `scale-growth-02`), or use the isolated `docker-compose.demo.yml` Compose project (`README.md#isolated-demo`).
