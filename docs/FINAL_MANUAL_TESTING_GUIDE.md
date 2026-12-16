# BillWise — Manual User Testing & Walkthrough Guide

This guide walks you through starting BillWise locally and testing every major workflow as a real user across the **Public Website**, **Customer Portal**, **Staff Portal**, and **Admin Portal**.

---

## 1. Starting BillWise Locally

Complete [local account setup](setup/development-setup.md#local-portal-accounts) before the first seed, then run these commands from the project root.

```powershell
# 1. Start PostgreSQL, Redis, FastAPI backend, Celery Worker, Celery Beat, and Mailpit
docker compose up -d db redis api worker beat mailpit

# 2. Start the React frontend dev server (in a separate terminal or background)
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

### Local URLs

- **Website / Frontend**: `http://127.0.0.1:5173`
- **Backend Health Check**: `http://localhost:8000/health`
- **Mailpit (Local Email Inbox)**: `http://localhost:8025`

---

## 2. Demo & Test Accounts

Use the fictional identifiers below with the private values you configured locally.

- Customer · `customer@billwise.com`
- Staff · `staff@billwise.com`
- Admin · `admin@billwise.com`

> Use a newly registered fictional customer for password tests. Shared accounts cannot change or reset passwords. The public demo blocks edits and exports. Use the local stack for the following walkthrough.

---

## 3. Public Website & Authentication Walkthrough

1. **Landing Page (`/`)**:
   - Check the Heritage Forest dark hero, *"Your subscriptions. Under control."*, live product preview, lifecycle section, and FAQ accordion.
   - **Screenshot 1**: Capture desktop Landing Page hero.
2. **Pricing Page (`/pricing`)**:
   - Verify the five seeded plans and confirm the trial duration on eligible plans.
   - **Screenshot 2**: Capture Pricing Page.
3. **Register & Email Verification (`/register`, `/verify-email`)**:
   - Register a new customer (e.g., `alice.test@example.com`).
   - Open Mailpit (`http://localhost:8025`) — you should see a **Verify your email** message. Click the verification link or copy the token into `/verify-email`.
   - Expect a success response and rejection on replay. Verification records an audit event. Sign-in does not require verification.
4. **Forgot & Reset Password (`/forgot-password`, `/reset-password`)**:
   - On `/login`, click **Forgot password?**, submit `alice.test@example.com`, and check Mailpit for the reset link.
   - Set a new password and verify the old password no longer works while the new one logs in.

---

## 4. Customer Portal Walkthrough (`/dashboard`)

With a new customer, try Starter with a coupon. Expect rejection without consuming a trial. Remove the coupon, start the trial and confirm there is no invoice. Change plans and check the end date stays fixed. Cancel, then resubscribe to a paid plan. Confirm immediate billing with no repeat trial.

Use the seeded active Starter account for the proration and invoice checks below.

1. **Overview Tab**:
   - Inspect your active subscription, billing cycle dates, current charges, and any outstanding balance.
   - **Screenshot 3**: Capture Customer Overview.
2. **Subscription Tab — Upgrade & Downgrade**:
   - Click **Change Plan** and preview an **Upgrade** (e.g., Starter → Pro). Verify the proration preview shows the exact net amount and GST. Confirm the upgrade.
   - Expected: A prorated invoice is generated immediately; your plan updates.
   - Try a **Downgrade** (e.g., Pro → Starter) and verify the proration credit behaviour.
3. **Billing & Invoices Tab**:
   - Click **Pay Now (Simulated)** on an open invoice.
   - Test **Simulate Payment Success**: Invoice status changes to `PAID`, outstanding balance becomes `₹0.00`, and a receipt email appears in Mailpit.
   - Click **Download PDF** on a paid invoice and open the PDF: confirm buyer name, company, GSTIN, itemized lines, tax, and `[PAID]` badge appear cleanly.
   - **Test Invoice Identity Immutability**: Update your customer profile address/company name, then re-download the *older* invoice PDF — the older invoice retains the original billing identity snapshot from when it was issued.
4. **Cloud Resources Tab**:
   - Try creating simulated cloud servers up to your plan's quota.
   - Expected: Exceeding the plan's server/vCPU/RAM limit returns a clear quota error rather than creating extra resources.

---

## 5. Staff Portal Walkthrough (`/staff`)

Log out and log in as `staff@billwise.com`:

1. **Overview & Customer Search**:
   - Search for a customer by name or email and inspect their subscription and invoice summary.
   - **Screenshot 4**: Capture Staff Dashboard.
2. **Create One-Time Invoice & Partial Payment**:
   - Create a one-time invoice for a customer (e.g. ₹1,000 + 18% GST = ₹1,180.00).
   - Click **Record Pay** and record a **partial payment** (e.g. ₹500.00).
   - Expected: Invoice status becomes `PARTIALLY_PAID` and remaining outstanding balance updates to `₹680.00`.
3. **Record Remaining Payment & Refund**:
   - Record the remaining ₹680.00 → status becomes `PAID`, outstanding `₹0.00`.
   - Issue a **Refund** (partial or full) and verify net collections and ledger entries update accordingly.
4. **Role Boundary Check**:
   - Verify Staff cannot access `/admin` routes (Admin-only plan/tax/user management).

---

## 6. Admin Portal Walkthrough (`/admin`)

Log out and log in as `admin@billwise.com`:

1. **Financial Overview & Charts**:
   - Review MRR, ARR, Gross Collections, Refunds, Net Collected Revenue, Outstanding Receivables, and the Heritage Forest charts.
   - **Screenshot 5**: Capture Admin Financial Overview.
2. **Plans, Taxes & Coupons**:
   - Create or edit a plan including its **Cloud Entitlements** (`max_servers`, `max_vcpu`, `max_ram_gb`).
   - Verify the new plan appears on `/pricing` and enforces its entitlements.
3. **Ledger, Audit Logs & CSV Exports**:
   - Export the global ledger as Admin, the invoice list as Staff and the personal ledger as Customer.
4. **Background Jobs & Notifications**:
   - Trigger **Run Renewals** or **Run Dunning** from the Background Jobs panel.
   - Check notification statuses. Auth emails go directly to Mailpit after commit. Their bodies and delivery errors are excluded from notification history.
   - Inspect Mailpit (`http://localhost:8025`) to verify delivered renewal/dunning/receipt emails.

---

## 7. Real vs. Simulated Functionality

- **Real**: PostgreSQL persistence, Alembic migrations, JWT auth & RBAC, password reset & email verification tokens, GST/discount/proration math, append-only financial ledger, PDF generation, CSV exports, Mailpit SMTP delivery, Celery worker/Beat execution.
- **Simulated**:
  - **Simulated Payment Gateway (`FAKE_GATEWAY_MODE=true`)**: Simulates Razorpay checkout orders and payment success/failure without charging real bank accounts. Switch to `FAKE_GATEWAY_MODE=false` with Razorpay Test Mode keys to use Razorpay's sandbox checkout.
  - **Cloud Infrastructure (`/api/cloud`)**: Simulated server provisioning used to demonstrate subscription-based quota enforcement (not connected to real AWS/GCP/Azure).


---

## 8. Plan Architecture, Grandfathering & Verification Notes

- **Agreed Price Grandfathering**: When you subscribe to a plan, your `agreed_price_minor` is locked in for future renewals even if an Admin later changes the public catalog price. Upgrading or downgrading establishes the new plan's price as your new agreed price.
- **Cloud Quotas & Load Balancers**: `Max Servers`, `Total vCPUs`, and `Total RAM (GB)` are enforced in aggregate across your deployed servers. **Load Balancers** are a boolean feature entitlement (unlocked/locked per plan). If a plan quota is reduced below your current usage, existing servers remain intact and new provisioning is blocked until usage is within limits.
- **Verification & Password Reset**: Registration automatically dispatches a 24-hour verification token to Mailpit (`http://localhost:8025`). Password reset dispatches a 30-minute one-time reset token and invalidates prior JWT sessions via `password_changed_at`.
