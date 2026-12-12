from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP


@dataclass(frozen=True)
class ProrationItem:
    description: str
    amount_minor: int  # positive = charge, negative = credit


@dataclass(frozen=True)
class ProrationCalculation:
    unused_credit_minor: int       # positive number representing credit owed to customer
    remaining_charge_minor: int    # positive number representing charge for new plan
    net_amount_due_minor: int      # net amount customer pays right now (can be <= 0 on downgrade)
    line_items: list[ProrationItem]


def _round_minor(value: Decimal) -> int:
    return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def calculate_proration(
    old_plan_name: str,
    old_plan_price_minor: int,
    new_plan_name: str,
    new_plan_price_minor: int,
    period_start: datetime,
    period_end: datetime,
    change_at: datetime,
) -> ProrationCalculation:
    """
    Calculate proration credit for unused time on old plan
    and charge for remaining time on new plan using exact Decimal arithmetic.
    All monetary values are integer minor units (paise) with second-level precision.
    """
    if period_start.tzinfo is None or period_end.tzinfo is None or change_at.tzinfo is None:
        raise ValueError("All datetimes must be timezone-aware (UTC)")

    total_seconds = Decimal(str((period_end - period_start).total_seconds()))
    if total_seconds <= 0:
        raise ValueError("period_end must be strictly after period_start")

    effective_change = max(period_start, min(change_at, period_end))
    remaining_seconds = Decimal(str((period_end - effective_change).total_seconds()))
    fraction_remaining = remaining_seconds / total_seconds

    unused_credit = _round_minor(Decimal(old_plan_price_minor) * fraction_remaining)
    remaining_charge = _round_minor(Decimal(new_plan_price_minor) * fraction_remaining)
    net_amount = remaining_charge - unused_credit

    line_items: list[ProrationItem] = []

    if remaining_charge > 0:
        line_items.append(
            ProrationItem(
                description=f"Prorated charge for {new_plan_name} (remaining cycle)",
                amount_minor=remaining_charge,
            )
        )

    if unused_credit > 0:
        line_items.append(
            ProrationItem(
                description=f"Unused time credit for {old_plan_name}",
                amount_minor=-unused_credit,
            )
        )

    return ProrationCalculation(
        unused_credit_minor=unused_credit,
        remaining_charge_minor=remaining_charge,
        net_amount_due_minor=net_amount,
        line_items=line_items,
    )
