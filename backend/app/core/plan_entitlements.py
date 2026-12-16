import re
from typing import Any

# Conservative defaults for unknown/legacy plans without structured entitlements
CONSERVATIVE_DEFAULT_ENTITLEMENTS = {
    "max_servers": 1,
    "max_vcpus": 1,
    "max_ram_gb": 2,
    "load_balancer_allowed": False,
}

# Known seeded legacy tier defaults (used only for legacy list-based plans)
LEGACY_TIER_DEFAULTS: dict[str, dict[str, Any]] = {
    "free": {
        "max_servers": 1,
        "max_vcpus": 1,
        "max_ram_gb": 2,
        "load_balancer_allowed": False,
    },
    "starter": {
        "max_servers": 2,
        "max_vcpus": 4,
        "max_ram_gb": 8,
        "load_balancer_allowed": False,
    },
    "pro": {
        "max_servers": 5,
        "max_vcpus": 16,
        "max_ram_gb": 32,
        "load_balancer_allowed": True,
    },
    "business": {
        "max_servers": 20,
        "max_vcpus": 64,
        "max_ram_gb": 128,
        "load_balancer_allowed": True,
    },
    "enterprise": {
        "max_servers": 100,
        "max_vcpus": 256,
        "max_ram_gb": 512,
        "load_balancer_allowed": True,
    },
}


def resolve_plan_entitlements(plan: Any | None) -> dict[str, Any]:
    """Resolve validated cloud entitlements for a Plan (or None -> Free tier).

    Supports structured dict format:
        {"entitlements": {"max_servers": int, "max_vcpus": int, "max_ram_gb": int, "load_balancer_allowed": bool},
         "highlights": [str, ...]}
    as well as legacy list[str] plans for backward compatibility.
    """
    if plan is None:
        return {
            **CONSERVATIVE_DEFAULT_ENTITLEMENTS,
            "tier_name": "Free Tier",
            "source": "default",
            "ambiguous_legacy": False,
        }

    raw_features = getattr(plan, "features", None)
    plan_code = (getattr(plan, "code", "") or "").lower()
    tier_name = getattr(plan, "name", None) or "Custom Plan"

    if isinstance(raw_features, dict) and isinstance(raw_features.get("entitlements"), dict):
        ent = raw_features["entitlements"]
        return {
            "max_servers": max(0, int(ent.get("max_servers", 0))),
            "max_vcpus": max(0, int(ent.get("max_vcpus", 0))),
            "max_ram_gb": max(0, int(ent.get("max_ram_gb", 0))),
            "load_balancer_allowed": bool(ent.get("load_balancer_allowed", False)),
            "tier_name": tier_name,
            "source": "structured",
            "ambiguous_legacy": False,
        }

    # Legacy list[str] fallback
    is_known_legacy = plan_code in LEGACY_TIER_DEFAULTS
    base = dict(LEGACY_TIER_DEFAULTS.get(plan_code, CONSERVATIVE_DEFAULT_ENTITLEMENTS))
    parsed_any = False

    if isinstance(raw_features, list):
        for feat in raw_features:
            if not isinstance(feat, str):
                continue
            low = feat.lower()
            if "unlimited server" in low:
                base["max_servers"] = 100
                parsed_any = True
            else:
                m_srv = re.search(r"(\d+)\s+cloud\s+server", low)
                if m_srv:
                    base["max_servers"] = int(m_srv.group(1))
                    parsed_any = True
            m_cpu = re.search(r"(\d+)\s+(?:total\s+)?vcpu", low)
            if m_cpu:
                base["max_vcpus"] = int(m_cpu.group(1))
                parsed_any = True
            m_ram = re.search(r"(\d+)\s*gb\s*(?:total\s*)?ram", low)
            if m_ram:
                base["max_ram_gb"] = int(m_ram.group(1))
                parsed_any = True
            if "load balancer" in low:
                if "locked" in low and "unlocked" not in low:
                    base["load_balancer_allowed"] = False
                else:
                    base["load_balancer_allowed"] = True
                parsed_any = True

    return {
        **base,
        "tier_name": tier_name,
        "source": "legacy_list",
        "ambiguous_legacy": (not is_known_legacy and not parsed_any),
    }


def extract_plan_highlights(plan: Any | None) -> list[str]:
    """Return optional descriptive marketing/support bullets separate from enforceable quotas."""
    if plan is None:
        return []
    raw_features = getattr(plan, "features", None)
    if isinstance(raw_features, dict):
        hl = raw_features.get("highlights")
        if isinstance(hl, list):
            return [str(x).strip() for x in hl if str(x).strip()]
        return []
    if isinstance(raw_features, list):
        # Filter out quota lines that are regenerated from entitlements
        out = []
        for feat in raw_features:
            if not isinstance(feat, str):
                continue
            low = feat.lower()
            if (
                "cloud server" in low
                or "unlimited server" in low
                or "vcpu" in low
                or "gb ram" in low
                or "gb total ram" in low
                or "load balancer" in low
            ):
                continue
            if feat.strip():
                out.append(feat.strip())
        return out
    return []


def build_entitlement_labels(entitlements: dict[str, Any]) -> list[str]:
    """Generate human-readable feature labels directly from validated backend entitlements."""
    max_servers = int(entitlements.get("max_servers", 0))
    max_vcpus = int(entitlements.get("max_vcpus", 0))
    max_ram_gb = int(entitlements.get("max_ram_gb", 0))
    lb = bool(entitlements.get("load_balancer_allowed", False))
    return [
        f"{max_servers} Cloud Server{'s' if max_servers != 1 else ''}",
        f"{max_vcpus} Total vCPU Quota",
        f"{max_ram_gb} GB Total RAM Quota",
        "Load Balancers Unlocked" if lb else "Load Balancers Locked",
    ]


def get_plan_display_features(plan: Any | None) -> list[str]:
    """Combine generated enforceable quota labels + optional descriptive highlights."""
    ent = resolve_plan_entitlements(plan)
    return build_entitlement_labels(ent) + extract_plan_highlights(plan)


def serialize_plan(plan: Any) -> dict[str, Any]:
    """Consistent plan serialization across Catalog, Subscriptions, and Admin APIs."""
    ent = resolve_plan_entitlements(plan)
    highlights = extract_plan_highlights(plan)
    return {
        "id": str(plan.id),
        "product_id": str(plan.product_id) if plan.product_id else None,
        "code": plan.code,
        "name": plan.name,
        "description": plan.description,
        "entitlements": {
            "max_servers": ent["max_servers"],
            "max_vcpus": ent["max_vcpus"],
            "max_ram_gb": ent["max_ram_gb"],
            "load_balancer_allowed": ent["load_balancer_allowed"],
        },
        "highlights": highlights,
        "features": build_entitlement_labels(ent) + highlights,
        "price_minor": plan.price_minor,
        "currency": plan.currency,
        "billing_interval": plan.billing_interval.value,
        "trial_days": plan.trial_days,
        "is_active": plan.is_active,
        "is_archived": plan.is_archived,
        "ambiguous_legacy": ent["ambiguous_legacy"],
    }
