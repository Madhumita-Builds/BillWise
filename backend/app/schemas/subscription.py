from datetime import datetime
from uuid import UUID
from pydantic import BaseModel, ConfigDict, model_validator
from app.core.plan_entitlements import get_plan_display_features, resolve_plan_entitlements
from app.models.enums import BillingInterval, SubscriptionStatus
from app.schemas.invoice import InvoiceResponse


class PlanSummaryResponse(BaseModel):
    id: UUID
    code: str
    name: str
    price_minor: int
    billing_interval: BillingInterval
    description: str | None = None
    features: list[str] | None = None
    entitlements: dict | None = None

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="before")
    @classmethod
    def _normalize_plan_entitlements(cls, data):
        if isinstance(data, dict):
            return data
        ent = resolve_plan_entitlements(data)
        return {
            "id": data.id,
            "code": data.code,
            "name": data.name,
            "price_minor": data.price_minor,
            "billing_interval": data.billing_interval,
            "description": data.description,
            "features": get_plan_display_features(data),
            "entitlements": {
                "max_servers": ent["max_servers"],
                "max_vcpus": ent["max_vcpus"],
                "max_ram_gb": ent["max_ram_gb"],
                "load_balancer_allowed": ent["load_balancer_allowed"],
            },
        }


class SubscriptionResponse(BaseModel):
    id: UUID
    customer_id: UUID
    plan_id: UUID
    agreed_price_minor: int | None = None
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
    skip_trial: bool = False


class AdminCreateSubscriptionRequest(BaseModel):
    customer_id: UUID
    plan_code: str
    coupon_code: str | None = None
    skip_trial: bool = False


class CancelSubscriptionRequest(BaseModel):
    immediate: bool = True


class ChangePlanRequest(BaseModel):
    new_plan_code: str


class ChangePlanResponse(BaseModel):
    subscription: SubscriptionResponse
    invoice: InvoiceResponse | None = None
