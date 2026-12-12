# Database Design

BillWise uses **PostgreSQL 16** managed via **SQLAlchemy 2.0** async models (`backend/app/models/`) and **Alembic** migrations (`backend/alembic/versions/`).

## Implemented Tables (18 Tables)

| Table | Model File | Purpose |
|---|---|---|
| `users` | `user.py` | Authentication accounts (`email`, `password_hash`, `role`: `admin`/`staff`/`customer`, `is_active`) |
| `customers` | `customer.py` | Customer billing profiles (`user_id`, `name`, `email`, `phone`, `company_name`, `billing_address`, `gstin`) |
| `products` | `product.py` | Product catalog groupings (`name`, `code`, `description`, `is_active`) |
| `plans` | `plan.py` | Subscription plans (`product_id`, `code`, `name`, `price_minor`, `billing_interval`, `trial_days`, `features`, `is_active`, `is_archived`) |
| `subscriptions` | `subscription.py` | Customer subscriptions (`customer_id`, `plan_id`, `status`, `current_period_start`, `current_period_end`, `trial_end`, `paused_at`, `cancelled_at`) |
| `billing_cycles` | `subscription.py` | Individual subscription billing windows (`subscription_id`, `period_start`, `period_end`, `status`) |
| `invoices` | `invoice.py` | Tax invoices (`number`, `customer_id`, `subscription_id`, `billing_cycle_id`, `status`, `subtotal_minor`, `discount_minor`, `tax_rate_percent`, `tax_minor`, `total_minor`, `paid_minor`, `due_date`, `paid_at`) |
| `invoice_line_items` | `invoice.py` | Itemized invoice lines (`invoice_id`, `kind`, `description`, `quantity`, `unit_amount_minor`, `amount_minor`) |
| `payments` | `payment.py` | Payment attempts & settlements (`invoice_id`, `amount_minor`, `status`, `provider`, `provider_reference`) |
| `refunds` | `payment.py` | Refund records linked to payments/invoices (`payment_id`, `invoice_id`, `amount_minor`, `reason`, `status`) |
| `tax_configurations` | `billing_config.py` | Configurable GST / tax rates (`name`, `rate_percent`, `is_default`, `is_active`) |
| `coupons` | `billing_config.py` | Promo coupons (`code`, `discount_kind`, `discount_value`, `max_redemptions`, `redemption_count`, `expires_at`, `is_active`) |
| `ledger_entries` | `ledger.py` | Append-only financial ledger (`customer_id`, `invoice_id`, `payment_id`, `entry_type`, `amount_minor`, `balance_after_minor`, `description`) |
| `cloud_servers` | `cloud.py` | Decoupled cloud compute demo instances gated by plan tier (`customer_id`, `name`, `region`, `vcpus`, `ram_gb`, `has_load_balancer`, `status`) |
| `idempotency_keys` | `system.py` | Deduplication keys for safe retries on payments/operations |
| `audit_logs` | `system.py` | Non-financial business & administrative activity trail |
| `billing_events` | `system.py` | Domain billing event log (renewals, failures, state changes) |
| `notifications` | `system.py` | Email notification records (`recipient_email`, `subject`, `status`, `error_message`) |

## Alembic Migrations

1. `76a2986cfdf6_create_initial_billing_tables.py` — Core billing schema
2. `c4d8e2f1a903_create_cloud_servers_table.py` — Cloud infrastructure demo table
3. `d8f1a2b3c4e5_upgrade_platform_schema.py` — Products, tax configs, coupons, refunds, ledger, notifications, and partial unique indexes
4. `e1a2b3c4d5f6_add_invoice_tax_rate_and_notification_fields.py` — Invoice `tax_rate_percent` snapshot and notification delivery fields
