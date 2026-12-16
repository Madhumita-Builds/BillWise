[← BillWise README](../README.md)

# BillWise in use

These 19 captures come from the local stabilization build. Follow invoice **INV-2026-000001** from an open charge to a paid PDF. Other screens show the wider fictional customer portfolio at different points in the demo.

[Public website](#public-website) · [Registration](#authentication-experience) · [Customer](#customer-portal) · [Staff](#staff-portal) · [Admin](#admin-portal) · [Invoices](#billing-and-financial-documents) · [Before activity](#additional-states)

## Public website

### Landing page

The opening screen pairs the subscription summary with a sample list of invoices. Visitors can explore features or start registration.

![Forest green landing page with a Pro Cloud example and recent invoices](screenshots/landing-page.png)

### Compare plans

The pricing cards put server limits, compute capacity and load balancer access alongside the monthly price. Trial labels reflect catalog settings. The first eligible trial is shared across plans. Later subscriptions bill immediately.

![Free, Starter and Pro cards with monthly and yearly filters](screenshots/pricing-page.png)

## Authentication experience

### Customer registration

New customers enter a name, email and password. Existing users can switch to sign-in from the same screen.

![Split registration screen with an empty account creation form](screenshots/register-page.png)

## Customer portal

### Upcoming bill

The Starter customer has one open invoice. The overview places the next billing date beside the outstanding amount and available capacity.

![Starter subscription with a balance of ₹588.82 and two available server slots](screenshots/customer-overview.png)

### Invoice due

Billing & Invoices shows the cycle dates and remaining balance. The customer can download the PDF before paying or open the payment simulator.

![Invoice ending 000001 marked due with Simulate Pay and PDF actions](screenshots/customer-invoice-due.png)

### Simulated cloud infrastructure

One running instance consumes half of the plan's CPU and memory. The load balancer remains locked under Starter.

![One simulated Mumbai instance using two of four vCPUs and four of eight GB of RAM](screenshots/cloud-instances.png)

### Profile and security

The customer can maintain billing details and change a password. Updating a profile leaves previously stored invoice snapshots intact.

![Demo billing profile alongside empty current and new password fields](screenshots/customer-profile.png)

### Payment complete

After simulated settlement, the same invoice shows zero outstanding. The PDF action remains available.

![Paid ₹588.82 invoice with ₹0.00 outstanding](screenshots/customer-invoice-paid.png)

## Staff portal

### Operations queue

Staff can start with overdue invoices and past-due subscriptions, then move into customer or payment operations.

![Staff dashboard with quick actions, attention queue and recent customers and invoices](screenshots/staff-overview.png)

### Customer directory

Staff can search by name or email and create a customer without leaving the directory. The names and companies come from the demo seed.

![Customer creation form and searchable list of twenty fictional customer accounts](screenshots/staff-customers.png)

### Invoices and collections

The outstanding column distinguishes a partially collected balance from a fully settled one. Staff can record payments or create one-time charges.

![Staff table of invoices in several payment states with a one-time invoice form](screenshots/staff-invoices.png)

## Admin portal

### Revenue and collections

The overview separates collected money from recurring subscription value. The charts show recent activity and the plan mix across the sample accounts.

![Admin collection progress, monthly revenue trend and plan distribution chart](screenshots/admin-analytics.png)

### Catalog management

Administrators configure plans, discounts and tax rates in one workspace. The catalog below the forms lists prices and quotas.

![Plan, coupon and tax creation forms above five catalog entries](screenshots/admin-plans.png)

### Structured plan editor

The Starter editor keeps the plan code and billing interval locked. Administrators can edit price, trial duration, resource limits and marketing highlights separately.

![Starter editor showing two servers, four total vCPUs, eight GB RAM and load balancers disabled](screenshots/admin-plan-editor.png)

### Financial ledger

The ledger records invoice creation, successful payments and a refund as distinct entries. References help trace individual movements before exporting CSV.

![Admin ledger showing 27 entries with timestamps, amounts, references and descriptions](screenshots/admin-ledger.png)

## Billing and financial documents

### Open invoice

The PDF breaks down the ₹499.00 base fee and ₹89.82 GST. The full ₹588.82 remains due.

![Open invoice for Demo Customer showing zero paid and ₹588.82 outstanding](screenshots/invoice-open.png)

### Paid invoice

The invoice number, line item and tax stay the same. The payment date and amount paid now appear alongside a zero balance.

<img src="screenshots/invoice-paid.png" width="620" alt="Paid PDF of invoice INV-2026-000001 with ₹588.82 paid and no remaining balance" />

## Additional states

### Before the first deployment

The empty console establishes the full Starter quota. Compare it with the [running instance](#simulated-cloud-infrastructure) to see how the totals change.

![Empty server list with zero compute allocated and two slots free](screenshots/cloud-empty.png)

### Before the first payment

The invoice already has a ledger entry even though payment history is empty. The [admin ledger](#financial-ledger) shows successful payments across the portfolio.

![Empty customer payment history beside the initial invoice creation entry](screenshots/customer-payment-history-empty.png)

## Capture notes

The screenshots preserve the original fictional dataset. After the refund correction a fresh seed shows ₹19,167.92 outstanding instead of ₹17,399.10. The [staff overview](#operations-queue), [invoice list](#invoices-and-collections) and [admin overview](#revenue-and-collections) predate this change. The refunded invoice now reopens with its full balance due. Net collections remain ₹51,024.38. The [pricing view](#compare-plans) predates the one-trial eligibility wording.

[Back to BillWise](../README.md)
