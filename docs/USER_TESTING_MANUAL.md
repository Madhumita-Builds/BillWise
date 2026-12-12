# BillWise — Manual Testing User Book

This is your personal, beginner-friendly handbook for testing every feature on the live BillWise website. You do not need to read any code—just follow the steps, check the **Expected Result**, and read **Why This Happens** to understand what BillWise is doing behind the scenes.

---

## Before You Start

1. Make sure Docker Desktop is running, then start BillWise from `C:\Users\HP\Desktop\BILLWISE`:
   ```powershell
   docker compose up -d --build
   ```
2. Open these two browser tabs:
   - **BillWise Website:** `http://localhost:5173`
   - **Mailpit Email Inbox:** `http://localhost:8025` *(captures every email sent by BillWise locally)*

### Demo Login Accounts (`/login`)
| Role | Email | Password | Portal |
| :--- | :--- | :--- | :--- |
| **Customer** | `customer@billwise.com` | `customer123` | `/dashboard` |
| **Staff** | `staff@billwise.com` | `staff123` | `/staff` |
| **Admin** | `admin@billwise.com` | `admin123` | `/admin` |

---

## Section 1 — Public Pages (No Login Needed)

### Test 1: Landing Page
- **Steps:**
  1. Open `http://localhost:5173/`.
  2. Move your mouse over the 3D preview card on the right.
  3. Click **Pricing**, **Sign In**, or **Get Started**.
- **Expected Result:** The card tilts smoothly and the buttons open `/pricing`, `/login`, and `/register`.
- **Why This Happens:** The landing page introduces BillWise to new visitors and guides them to sign up or view live plans.

### Test 2: Live Pricing Page & Filters
- **Steps:**
  1. Open `http://localhost:5173/pricing`.
  2. Click **Monthly**, then **Yearly**, then **All Plans**.
- **Expected Result:** Only active, non-archived plans matching that billing interval appear.
- **Why This Happens:** The Pricing page reads directly from the PostgreSQL `plans` table and hides archived or inactive plans so new customers cannot subscribe to retired tiers.

### Test 3: New Customer Registration & Welcome Email
- **Steps:**
  1. Open `http://localhost:5173/register`.
  2. Enter Full Name `Rahul`, Email `rahul@test.com`, Password `password123` → click **Sign Up**.
  3. Open Mailpit (`http://localhost:8025`).
- **Expected Result:**
  - You land on `/dashboard` seeing **"No Active Subscription"** and a **Choose a Plan & Subscribe** button.
  - Mailpit shows a **"Welcome to BillWise!"** email sent to `rahul@test.com`.
- **Why This Happens:** Registration creates a User account and a Customer profile in PostgreSQL, logs you in with JWT tokens, and asks the Celery background worker to send a welcome email via SMTP to Mailpit.

---

## Section 2 — Customer Portal (`/dashboard`)

### Test 4: Subscribe with a Coupon + Download PDF Invoice
- **Steps:**
  1. Logged in as `rahul@test.com`, click **Choose a Plan & Subscribe**.
  2. Select **Pro (`₹1,499/mo`)**, type Coupon `WELCOME20`, and click **Subscribe Now**.
  3. Open Mailpit (`http://localhost:8025`) to check for the invoice email.
  4. On `/dashboard`, click **PDF** on the new invoice.
- **Expected Result:**
  - Subscription becomes **Pro (`ACTIVE`)**.
  - An `OPEN` invoice appears with 20% discount and 18% GST applied.
  - Mailpit receives **"New Invoice INV-..."**.
  - The downloaded PDF shows **BILLWISE CLOUD TECHNOLOGIES**, GSTIN, Support Email, Rahul's name & email, Issue Date, Due Date, `Coupon Applied: WELCOME20`, Subtotal, Discount, `Tax (18.00%)`, Total Amount, Amount Paid (`Rs. 0.00`), and Outstanding Balance.
- **Why This Happens:** Subscribing creates a `Subscription`, `BillingCycle #1`, an `Invoice` (with exact integer-paisa `Decimal` math), a `LedgerEntry`, and generates the PDF in memory using ReportLab.

### Test 5: Simulated Payment Failure & Recovery (Dunning + Cloud Throttling)
- **Steps:**
  1. On Rahul's `OPEN` invoice, click **Simulate Pay** → click **Simulate Payment Failure**.
  2. Click the **Cloud Infrastructure (Decoupled SaaS)** tab.
  3. Check Mailpit (`http://localhost:8025`).
  4. Return to **Billing & Invoices** → click **Simulate Pay** → click **Simulate Payment Success**.
  5. Click the **Payments & Ledger** tab.
- **Expected Result:**
  - After failure: Subscription turns **`PAST_DUE`**, Cloud Infrastructure shows a warning banner (*resources throttled*), and Mailpit receives **"Payment Failed"**.
  - After success: Invoice turns **`PAID`**, Subscription returns to **`ACTIVE`**, Cloud resources unlock, Mailpit receives **"Payment Confirmed"**, and **Payments & Ledger** shows the payment and ledger entries.
- **Why This Happens:** BillWise separates billing from the product (Cloud Console). When payment fails, BillWise puts the customer in a grace period (`PAST_DUE`) and throttles access until an invoice is paid.

### Test 6: Mid-Cycle Plan Upgrade (Proration + 18% GST)
- **Steps:**
  1. On `/dashboard`, click **Change / Upgrade Plan**.
  2. Select **Business (`₹4,999/mo`)** → click **Confirm & Switch Tier**.
  3. Click **PDF** on the newly created proration invoice.
- **Expected Result:** Plan switches to **Business**, and the PDF shows a `Proration Charge` (remaining days on Business), `Proration Credit` (unused days on Pro), and `Tax (18.00%)` on the net amount due.
- **Why This Happens:** Instead of charging the full ₹4,999 immediately, BillWise calculates unused seconds on the old plan, subtracts them from the remaining seconds on the new plan, and applies GST to the net balance.

### Test 7: Cloud Server Quotas & Load Balancer Gating
- **Steps:**
  1. Log in as **Demo Customer** (`customer@billwise.com` / `customer123`, on **Starter** plan).
  2. Open **Cloud Infrastructure (Decoupled SaaS)** tab.
  3. Click **Deploy Server** → notice **Attach Cloud Load Balancer** is locked.
  4. Deploy 2 servers, then try deploying a 3rd server.
  5. Delete 1 server with the **Trash/Delete** button.
  6. Upgrade to **Pro** in Tab 1, then return to **Cloud Infrastructure**.
- **Expected Result:** Starter allows max 2 servers and locks Load Balancers; the 3rd deploy is rejected; deleting frees quota; upgrading to Pro unlocks Load Balancers.
- **Why This Happens:** The Cloud API reads your live subscription tier from BillWise (`Free: 1`, `Starter: 2`, `Pro: 5 + Load Balancer`) before allowing deployments.

### Test 8: Pause, Resume & Cancel Subscription
- **Steps:**
  1. On `/dashboard`, click **Pause** → confirm.
  2. Click **Resume**.
  3. Click **Cancel Plan** → confirm, then check Mailpit.
- **Expected Result:** Status transitions `ACTIVE → PAUSED → ACTIVE → CANCELLED`. On Resume, the cycle end date shifts forward by the paused duration. On Cancel, Mailpit receives **"Subscription Cancelled"**.
- **Why This Happens:** BillWise enforces a strict finite state machine so subscriptions can only move through valid states, and `CANCELLED` is permanent (terminal).

### Test 9: Customer Profile & Password Change
- **Steps:**
  1. Open `/dashboard` → **Profile & Security** tab.
  2. Fill in Phone, Company Name, Billing Address, and GSTIN → click **Save Profile**.
  3. Download any invoice **PDF** to verify the new company/address/GSTIN appear under **BILLED TO**.
  4. Under **Change Password**, enter Current Password and a New Password (min 6 chars) → click **Update Password**.
- **Expected Result:** Profile saves and updates future PDFs immediately; password updates after verifying your current password.
- **Why This Happens:** PDFs fetch fresh customer billing details from PostgreSQL each time you download them, while keeping historical invoice prices and totals unchanged.

---

## Section 3 — Staff Operations Console (`/staff`)

Log in with **Staff** (`staff@billwise.com` / `staff123`).

### Test 10: Staff Creates & Searches Customers
- **Steps:**
  1. Open **Customers** tab.
  2. In **New Customer**, enter Name `Priya`, Email `priya@test.com`, Temporary Password `password123`, Company `Priya Corp` → click **Create Customer**.
  3. Type `priya` in the search box and click **Search**.
- **Expected Result:** Priya is created and appears in the filtered customer table.
- **Why This Happens:** Staff can onboard customers manually over the phone or support desk without needing Admin access.

### Test 11: Staff Assigns & Manages Subscriptions
- **Steps:**
  1. Open **Subscriptions** tab.
  2. Select `Priya (priya@test.com)`, select **Pro**, enter Coupon `WELCOME20` → click **Create Subscription**.
  3. Test **Pause**, **Resume**, and **Cancel** on Priya's row.
- **Expected Result:** Subscription is created as `ACTIVE` with an invoice generated, and status buttons update immediately.
- **Why This Happens:** Staff can manage customer contracts directly on behalf of customers.

### Test 12: One-Time Invoice, Partial Payment & Full Settlement
- **Steps:**
  1. Open **Invoices** tab.
  2. Under **Create One-Time Invoice**, select `Priya`, Description `Setup Fee`, Amount `1000` → click **Generate Invoice**.
  3. Click **Record Pay** on that `₹1,180.00` invoice → enter `500` → click **Record Payment**.
  4. Click **Record Pay** again → pay the remaining `680`.
- **Expected Result:** After ₹500, status becomes **`PARTIALLY_PAID`** with `Outstanding: ₹680.00`. After ₹680, status becomes **`PAID`** with `Outstanding: ₹0.00`.
- **Why This Happens:** BillWise tracks `paid_minor` against `total_minor` and prevents overpayments or duplicate charges using an `Idempotency-Key`.

### Test 13: Staff Sends Invoice Email Manually
- **Steps:**
  1. On `/staff` → **Invoices** tab, click the **Mail (envelope)** icon on any invoice.
  2. Check Mailpit (`http://localhost:8025`).
- **Expected Result:** Banner confirms the email was queued, and Mailpit receives the invoice notification.
- **Why This Happens:** Triggers `NotificationService` to queue an asynchronous Celery email task.

### Test 14: Staff Issues a Refund
- **Steps:**
  1. Open **Payments & Refunds** tab.
  2. Click **Refund** on a `succeeded` payment → confirm.
  3. Check the **Invoices** tab and Admin's **Financial Ledger**.
- **Expected Result:** Refund succeeds, the invoice re-opens (`OPEN` or `PARTIALLY_PAID`), and a negative `refund` entry appears in the Financial Ledger.
- **Why This Happens:** Refunds never delete payment history—they add a new `Refund` record and a negative ledger entry so the financial trail stays auditable.

### Test 15: Staff Permission Boundary (RBAC)
- **Steps:**
  1. While logged in as **Staff**, type `http://localhost:5173/admin` in the browser address bar.
- **Expected Result:** You are automatically redirected back to `/staff`.
- **Why This Happens:** Role-Based Access Control (RBAC) blocks Staff from Admin-only settings like taxes, coupons, and staff user management.

---

## Section 4 — Admin Control Center (`/admin`)

Log in with **Admin** (`admin@billwise.com` / `admin123`).

### Test 16: Dynamic Plan Creation, Archive & Restore
- **Steps:**
  1. Open **Plans, Taxes & Coupons** tab.
  2. Create a plan: Code `growth`, Name `Growth`, Price `999`, Monthly → click **Add Plan**.
  3. Log out, log in as Customer, click **Change / Upgrade Plan** → verify **Growth (₹999/mo)** appears!
  4. Log back in as Admin → click **Archive** on `Growth` → check Customer modal again (it disappears). Click **Restore** to bring it back.
- **Expected Result:** Customer modal and `/pricing` always reflect active, non-archived plans from PostgreSQL without changing any code.
- **Why This Happens:** `ChangePlanModal` fetches live plans from `GET /api/catalog/plans`, which filters out archived/inactive plans while preserving existing subscribers on old plans.

### Test 17: Coupons & Configurable Tax Rates
- **Steps:**
  1. On **Plans, Taxes & Coupons**, create a Fixed coupon: Code `FLAT200`, Fixed Amount, Value `200` → click **Add Coupon**.
  2. Under **Add Tax Configuration**, enter Name `GST 12%`, Rate `12`, check **Set as default tax rate** → click **Add Tax Rate**.
- **Expected Result:** New invoices created afterward use `12.00%` tax, while older invoices keep `18.00%`. *(Set `GST 18%` back as default afterward if desired.)*
- **Why This Happens:** Each invoice stores its own `tax_rate_percent` snapshot so changing tax rules never alters historical bills.

### Test 18: Staff & User Management
- **Steps:**
  1. Open **Staff & Users** tab.
  2. Create a user: Email `clerk2@billwise.com`, Password `password123`, Role `Staff` → click **Create User**.
  3. Click **Disable** on `clerk2@billwise.com`, then try logging in with that account on `/login`.
  4. Click **Enable** to restore access.
- **Expected Result:** Disabled accounts cannot log in (`401`); enabled accounts can log in normally.
- **Why This Happens:** `get_current_user` and `authenticate` reject inactive (`is_active = False`) users.

### Test 19: Analytics, Background Jobs, Ledger & Events
- **Steps:**
  1. On **Overview & Analytics**, check **Collected Revenue**, **MRR**, **ARR**, the **Line & Doughnut Charts**, and **Global Billing Calendar**.
  2. Click **Run Renewal Scanner** and **Run Dunning Engine**.
  3. Check the **Audit Log** table at the bottom.
  4. Open **Financial Ledger** tab and **Events & Notifications** tab.
- **Expected Result:**
  - All numbers and charts match live PostgreSQL data.
  - Background job buttons run renewals/dunning immediately and show counts.
  - **Financial Ledger** shows every money event (read-only); **Events & Notifications** shows billing events and email delivery statuses (`SENT` / `MOCKED` / `FAILED`).
- **Why This Happens:** Admin has full visibility into recurring revenue health, automated background tasks, and immutable financial/audit trails.
