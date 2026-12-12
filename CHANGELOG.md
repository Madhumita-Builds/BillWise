# Changelog

All notable changes to the BillWise platform on the `build` branch are documented in this file.

## Unreleased (Release Preparation on `build`)

### Backend & Core Billing
- Added product catalog (`products`), dynamic plan visibility (`is_active`, `is_archived`), configurable `tax_configurations`, and `coupons` (fixed/percent, expiry, usage limits).
- Added decimal-exact tax & proration calculations (`app/core/billing_math.py`) for mid-cycle upgrades/downgrades.
- Enhanced ReportLab PDF invoice generation (`app/services/pdf_service.py`) with configurable seller details/GSTIN, customer billing info, coupon discounts, tax breakdown, paid amount, and outstanding balance.
- Implemented append-only `ledger_entries`, Staff billing operations (customer creation, subscription assignment, one-time invoices, partial/full payments, refunds), and Admin analytics (`/api/admin/analytics`).
- Implemented Celery + Redis + Mailpit SMTP email delivery with notification status tracking (`PENDING`, `SENT`, `MOCKED`, `FAILED`).
- Added comprehensive pytest coverage (`test_platform_upgrade.py`, `test_proration.py`, `test_renewals.py`, `test_dunning.py`, `test_invoices_pdf.py`, `test_payments.py`, `test_auth.py`, `test_cloud_feature_gating.py`).

### Frontend Redesign (Forest Green, Emerald & Mint)
- Established the Forest Green, Emerald & Mint design system (`index.css`, `Plus Jakarta Sans`, `Caveat` accents, `JetBrains Mono` tabular figures).
- Created reusable `BillWiseLogo` SVG component and `/favicon.svg`.
- Redesigned `LandingPage.jsx` with 3D metallic falling coins, stepped emerald light bars, live `/catalog/plans` integration, and searchable FAQ accordion.
- Redesigned `DashboardShell.jsx`, `Navbar.jsx`, `Login.jsx`, `Register.jsx`, `PricingPage.jsx`, `CustomerDashboard.jsx`, `StaffDashboard.jsx`, `AdminDashboard.jsx`, `ChangePlanModal.jsx`, and `SimulatePaymentModal.jsx` with 3D floating cards and high-contrast status badges.

### Documentation & Tooling
- Added `docker-compose.yml` with `mailpit`, `worker`, `beat`, `api`, `db`, `redis`, and `frontend`.
- Added `docs/architecture/*`, `docs/api/api-overview.md`, `docs/setup/development-setup.md`, `CONTRIBUTING.md`, and updated `README.md` & `.env.example`.
