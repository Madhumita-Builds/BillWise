from datetime import datetime
from uuid import UUID
from pydantic import BaseModel, ConfigDict
from app.models.enums import BillingInterval, SubscriptionStatus
from app.schemas.invoice import InvoiceResponse


class PlanSummaryResponse(BaseModel):
    id: UUID
    code: str
    name: str
    price_minor: int
    billing_interval: BillingInterval
    description: str | None = None
    features: list[str] | dict | None = None

    model_config = ConfigDict(from_attributes=True)


class SubscriptionResponse(BaseModel):
    id: UUID
    customer_id: UUID
    plan_id: UUID
    status: SubscriptionStatus
    trial_ends_at: datetime | None
    current_period_start: datetime
    current_period_end: datetime
    cancel_at_period_end: bool
    paused_at: datetime | None = None
    resumed_at: datetime | None = None
    cancelled_at: datetime | None = None
    expired_at: datetime | None = None
    plan: PlanSummaryResponse

    model_config = ConfigDict(from_attributes=True)


class CreateSubscriptionRequest(BaseModel):
    plan_code: str
    coupon_code: str | None = None


class AdminCreateSubscriptionRequest(BaseModel):
    customer_id: UUID
    plan_code: str
    coupon_code: str | None = None


class CancelSubscriptionRequest(BaseModel):
    immediate: bool = True


class ChangePlanRequest(BaseModel):
    new_plan_code: str


class ChangePlanResponse(BaseModel):
    subscription: SubscriptionResponse
    invoice: InvoiceResponse | None = None
