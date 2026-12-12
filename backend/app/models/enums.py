from enum import StrEnum


class UserRole(StrEnum):
    ADMIN = "admin"
    STAFF = "staff"
    CUSTOMER = "customer"


class BillingInterval(StrEnum):
    MONTHLY = "monthly"
    YEARLY = "yearly"


class SubscriptionStatus(StrEnum):
    TRIALING = "trialing"
    ACTIVE = "active"
    PAUSED = "paused"
    PAST_DUE = "past_due"
    SUSPENDED = "suspended"
    CANCELLED = "cancelled"
    EXPIRED = "expired"


class CycleStatus(StrEnum):
    OPEN = "open"
    CLOSED = "closed"


class InvoiceStatus(StrEnum):
    DRAFT = "draft"
    OPEN = "open"
    PARTIALLY_PAID = "partially_paid"
    PAID = "paid"
    OVERDUE = "overdue"
    VOID = "void"


class LineItemKind(StrEnum):
    BASE_FEE = "base_fee"
    PRORATION_CREDIT = "proration_credit"  # negative amount: unused time on old plan
    PRORATION_CHARGE = "proration_charge"  # positive amount: remaining time on new plan
    DISCOUNT = "discount"  # negative amount: coupon or manual discount
    TAX = "tax"
    ONE_TIME = "one_time"


class PaymentStatus(StrEnum):
    PENDING = "pending"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    REFUNDED = "refunded"


class DiscountKind(StrEnum):
    FIXED = "fixed"
    PERCENT = "percent"


class LedgerEntryType(StrEnum):
    INVOICE_CREATED = "invoice_created"
    PAYMENT_SUCCESS = "payment_success"
    PAYMENT_FAILURE = "payment_failure"
    REFUND = "refund"
    CREDIT_ADJUSTMENT = "credit_adjustment"
    SUBSCRIPTION_RENEWAL = "subscription_renewal"


class RefundStatus(StrEnum):
    PENDING = "pending"
    SUCCEEDED = "succeeded"
    FAILED = "failed"


class NotificationStatus(StrEnum):
    PENDING = "pending"
    SENT = "sent"
    MOCKED = "mocked"
    FAILED = "failed"
