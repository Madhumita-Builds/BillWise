# Subscription Lifecycle

BillWise enforces subscription state transitions through `backend/app/services/subscription_state_machine.py` (`SubscriptionStatus` in `backend/app/models/enums.py`).

## States & Transitions

```mermaid
stateDiagram-v2
    [*] --> trialing : First eligible trial
    [*] --> active : Subscribe without trial
    trialing --> active : Uncancelled trial reaches expiry
    trialing --> cancelled : Customer/Admin cancels
    active --> paused : Pause subscription
    paused --> active : Resume subscription
    active --> past_due : Renewal payment fails
    past_due --> active : Dunning retry or manual payment succeeds
    past_due --> suspended : Max dunning retries exceeded
    suspended --> active : Outstanding balance paid
    active --> cancelled : Cancel subscription
    paused --> cancelled : Cancel subscription
    past_due --> cancelled : Cancel subscription
    active --> expired : Term ends without renewal
```

## Key Lifecycle Rules

Each customer may use one trial across plans. The first eligible signup starts a trial without an invoice or paid cycle. Trial signup with a coupon is rejected. A switch during the trial retains the expiry date and produces no proration. At expiry, the scheduled scan starts the first calendar period and invoices the agreed price. Immediate or end-of-trial cancellation prevents billing. Later signups use normal billing.

1. **Plan Snapshot Integrity:** Existing subscriptions link to `plan_id`, and issued invoices store line-item amounts and `tax_rate_percent` so later catalog edits do not alter historical invoices.
2. **Calendar-Safe Renewal Windows:** Monthly and yearly periods use `python-dateutil` (`relativedelta`) rather than fixed 30-day approximations.
3. **Mid-Cycle Plan Changes (`POST /api/subscriptions/{id}/change-plan`):**
   - Computes unused time credit (`PRORATION_CREDIT`, negative amount) on the old plan and remaining time charge (`PRORATION_CHARGE`, positive amount) on the new plan.
   - Applies configurable GST consistently on the net taxable adjustment via `app/core/billing_math.py`.
4. **Dunning & Feature Gating:** When a subscription enters `past_due` or `suspended`, `cloud_servers` and premium features (such as load balancers) are automatically locked in `/api/cloud/resources`.
