# API Overview

FastAPI exposes interactive OpenAPI / Swagger documentation at `http://localhost:8000/docs` (and ReDoc at `http://localhost:8000/redoc`).

In Docker, the frontend Nginx container proxies `/api/*` directly to `http://api:8000/api/*`.

## Endpoint Summary

### Health
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Liveness check |
| `GET` | `/api/health/ready` | Public | Database & Redis readiness check |

### Authentication & Profile (`/api/auth`)
| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register a new customer account |
| `POST` | `/api/auth/login` | Public | Authenticate and receive access + refresh JWTs |
| `POST` | `/api/auth/refresh` | Public | Rotate refresh token |
| `GET` | `/api/auth/me` | Authenticated | Current user info |
| `GET` | `/api/auth/profile` | Authenticated | Customer billing profile |
| `PATCH` | `/api/auth/profile` | Authenticated | Update name, phone, company, address, GSTIN |
| `POST` | `/api/auth/change-password` | Authenticated | Update account password |

### Catalog, Taxes & Coupons (`/api/catalog`)
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/catalog/products` | Public | List products |
| `POST` / `PATCH` | `/api/catalog/products` | Admin | Create or update products |
| `GET` | `/api/catalog/plans` | Public | List active, non-archived plans (`?interval=monthly\|yearly`) |
| `POST` / `PATCH` | `/api/catalog/plans` | Admin | Create, update, archive, or restore plans |
| `GET` / `POST` | `/api/catalog/taxes` | Staff/Admin (GET), Admin (POST) | Manage tax configurations |
| `GET` / `POST` | `/api/catalog/coupons` | Staff/Admin (GET), Admin (POST) | Manage coupon codes |
| `POST` | `/api/catalog/coupons/validate` | Authenticated | Validate a coupon code |

### Customers (`/api/customers`)
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/customers` | Staff/Admin | Search and list customers |
| `POST` | `/api/customers` | Staff/Admin | Create a customer account |
| `GET` | `/api/customers/{customer_id}` | Staff/Admin | Customer details, subscriptions, invoices, payments, ledger |
| `PATCH` | `/api/customers/{customer_id}` | Staff/Admin | Update customer billing details |

### Subscriptions (`/api/subscriptions`)
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/subscriptions` | Staff/Admin | List all subscriptions |
| `POST` | `/api/subscriptions` | Customer | Subscribe to a plan (optional `coupon_code`) |
| `POST` | `/api/subscriptions/admin/create` | Staff/Admin | Assign a subscription to a customer |
| `GET` | `/api/subscriptions/me` | Customer | Active/latest subscription |
| `GET` | `/api/subscriptions/me/all` | Customer | Subscription history |
| `POST` | `/api/subscriptions/{id}/change-plan` | Customer | Mid-cycle prorated upgrade/downgrade |
| `POST` | `/api/subscriptions/{id}/pause` | Customer/Staff/Admin | Pause subscription |
| `POST` | `/api/subscriptions/{id}/resume` | Customer/Staff/Admin | Resume subscription |
| `POST` | `/api/subscriptions/{id}/cancel` | Customer/Staff/Admin | Cancel subscription |

### Invoices, Payments & Refunds (`/api/invoices`, `/api/payments`)
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/invoices` | Staff/Admin | List all invoices |
| `GET` | `/api/invoices/me` | Customer | List customer's own invoices |
| `POST` | `/api/invoices/one-time` | Staff/Admin | Create a one-time invoice |
| `GET` | `/api/invoices/{id}` | Owner/Staff/Admin | Invoice details |
| `POST` | `/api/invoices/{id}/pay` | Owner/Staff/Admin | Initiate gateway payment order |
| `POST` | `/api/invoices/{id}/simulate-payment` | Owner/Staff/Admin | Simulate `succeeded` or `failed` payment in dev mode |
| `POST` | `/api/invoices/{id}/record-payment` | Staff/Admin | Record full or partial offline/manual payment |
| `POST` | `/api/invoices/{id}/send-email` | Staff/Admin | Queue invoice email notification |
| `GET` | `/api/invoices/{id}/pdf` | Owner/Staff/Admin | Download ReportLab PDF tax invoice |
| `GET` | `/api/payments/me` | Customer | Customer payment history |
| `GET` | `/api/payments` | Staff/Admin | Global payment history |
| `POST` | `/api/payments/{id}/refund` | Staff/Admin | Issue full or partial refund |

### Ledger, Admin, Cloud & Webhooks
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/ledger/me` | Customer | Customer's own append-only ledger |
| `GET` | `/api/ledger` | Staff/Admin | Global ledger entries |
| `GET` | `/api/admin/metrics` | Admin | Operational KPI summary |
| `GET` | `/api/admin/analytics` | Admin | MRR, ARR, collection ratio, renewal rate, trends, top customers |
| `GET` / `POST` / `PATCH` | `/api/admin/staff` | Admin | Manage staff & admin users |
| `GET` | `/api/admin/audit-logs`, `/billing-events`, `/notifications` | Admin | Audit & event telemetry |
| `POST` | `/api/admin/trigger-renewals`, `/trigger-dunning`, `/trigger-overdue` | Admin | Manual background scanner triggers |
| `GET` / `POST` / `DELETE` | `/api/cloud/resources`, `/servers` | Customer | Plan-gated cloud infrastructure demo |
| `POST` | `/api/webhooks/razorpay` | HMAC Verified | Razorpay webhook reconciliation |
