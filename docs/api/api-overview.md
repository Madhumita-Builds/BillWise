# API Overview

Outside production, FastAPI exposes interactive OpenAPI / Swagger documentation at `http://localhost:8000/docs` (and ReDoc at `http://localhost:8000/redoc`).

In Docker, the frontend Nginx container proxies `/api/*` directly to `http://api:8000/api/*`.

Public demonstration mode blocks writes except login and refresh, and blocks CSV downloads. The normal role rules below still apply. Notification responses never return stored payloads. Account recovery and verification links are sent by email.

## Endpoint Summary

### Health
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Liveness check |
| `GET` | `/health/ready` | Public | Database & Redis readiness check |

### Authentication & Profile (`/api/auth`)
| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register a new customer account |
| `POST` | `/api/auth/login` | Public | Authenticate and receive access + refresh JWTs |
| `POST` | `/api/auth/refresh` | Public | Issue an access token using a refresh token |
| `GET` | `/api/auth/me` | Authenticated | Current user info |
| `GET` | `/api/auth/profile` | Authenticated | Customer billing profile |
| `PATCH` | `/api/auth/profile` | Authenticated | Update name, phone, company, address, GSTIN |
| `POST` | `/api/auth/change-password` | Authenticated | Update account password |
| `POST` | `/api/auth/forgot-password`, `/api/auth/reset-password` | Public | Request or redeem a reset token |
| `POST` | `/api/auth/verify-email` | Public | Redeem a verification token |

### Catalog, Taxes & Coupons (`/api/catalog`)
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/catalog/products` | Public | List products |
| `POST` / `PATCH` | `/api/catalog/products` | Admin | Create products or patch `/api/catalog/products/{product_id}` |
| `GET` | `/api/catalog/plans` | Public | List active, non-archived plans (`?interval=monthly\|yearly`) |
| `POST` / `PATCH` | `/api/catalog/plans` | Admin | Create plans or patch `/api/catalog/plans/{plan_id}` |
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
| `POST` | `/api/subscriptions` | Customer | Start an eligible trial or subscribe immediately. Coupons require immediate billing. |
| `POST` | `/api/subscriptions/admin/create` | Staff/Admin | Assign a subscription to a customer |
| `GET` | `/api/subscriptions/me` | Customer | Active/latest subscription |
| `GET` | `/api/subscriptions/me/all` | Customer | Subscription history |
| `POST` | `/api/subscriptions/{id}/change-plan` | Owner/Staff/Admin | Mid-cycle prorated upgrade/downgrade |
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
| `POST` | `/api/invoices/{id}/simulate-payment` | Owner/Staff/Admin | Simulate `succeeded` or `failed` payment in fake gateway mode |
| `POST` | `/api/invoices/{id}/record-payment` | Staff/Admin | Record full or partial offline/manual payment |
| `POST` | `/api/invoices/{id}/send-email` | Owner/Staff/Admin | Queue invoice email notification |
| `GET` | `/api/invoices/{id}/pdf` | Owner/Staff/Admin | Download ReportLab PDF tax invoice |
| `GET` | `/api/payments/me` | Customer | Customer payment history |
| `GET` | `/api/payments` | Staff/Admin | Global payment history |
| `POST` | `/api/payments/{id}/refund` | Staff/Admin | Record a full or partial refund |

### Ledger, Admin, Cloud & Webhooks
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/ledger/me` | Customer | Customer's own append-only ledger |
| `GET` | `/api/ledger` | Staff/Admin | Global ledger entries |
| `GET` | `/api/admin/metrics` | Admin | Operational KPI summary |
| `GET` | `/api/admin/analytics` | Admin | MRR, ARR, collection ratio, renewal rate, trends, top customers |
| `GET` / `POST` / `PATCH` | `/api/admin/staff` | Admin | List or create users and patch `/api/admin/staff/{user_id}` |
| `GET` | `/api/admin/audit-logs`, `/api/admin/billing-events`, `/api/admin/notifications` | Admin | Audit & event telemetry |
| `POST` | `/api/admin/trigger-renewals`, `/api/admin/trigger-dunning`, `/api/admin/trigger-overdue` | Admin | Manual background scanner triggers |
| `GET` / `POST` / `DELETE` | `/api/cloud/resources`, `/api/cloud/servers`, `/api/cloud/servers/{server_id}` | Customer | Plan-gated cloud infrastructure demo |
| `POST` | `/api/webhooks/razorpay` | HMAC Verified | Razorpay webhook reconciliation |

### CSV downloads

| GET route | Access | Filters |
| --- | --- | --- |
| `/api/invoices/export.csv` | Staff or Admin | `customer_id`, `status`, `q`, `limit` |
| `/api/ledger/export.csv` | Staff or Admin | `customer_id`, `invoice_id`, `entry_type`, `limit` |
| `/api/ledger/me/export.csv` | Signed-in customer scope | `limit` |

The analytics trend uses `collected_minor` for monthly net collections. Top-level `mrr_minor` and `arr_minor` represent active contracts. Deploy the matching frontend and API together.
