"""Safe, idempotent reconciliation utility for PAID invoices with inconsistent balances.

Dry-run is the default. To apply corrections, pass BOTH --apply and --confirm-db <db_name>:
    python -m scripts.reconcile_invoices
    python -m scripts.reconcile_invoices --apply --confirm-db billwise_reconcile_test
"""

import argparse
import asyncio
import json
from urllib.parse import urlparse

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import SessionLocal, engine
from app.models.enums import InvoiceStatus, LedgerEntryType, PaymentStatus, RefundStatus
from app.models.invoice import Invoice
from app.models.ledger import LedgerEntry
from app.models.payment import Payment, Refund
from app.models.system import AuditLog


def _configured_db_name() -> str:
    parsed = urlparse(settings.database_url)
    return parsed.path.lstrip("/").split("?")[0]


async def reconcile_paid_invoices(
    session: AsyncSession,
    *,
    apply: bool = False,
) -> dict:
    """Inspect (and optionally reconcile) PAID invoices where paid_minor < total_minor."""
    stmt = (
        select(Invoice)
        .where(
            Invoice.status == InvoiceStatus.PAID,
            Invoice.paid_minor < Invoice.total_minor,
        )
        .order_by(Invoice.created_at.asc())
    )
    if apply:
        stmt = stmt.with_for_update()

    invoices = (await session.execute(stmt)).scalars().all()
    records: list[dict] = []
    applied_count = 0

    for inv in invoices:
        payments = (
            await session.execute(select(Payment).where(Payment.invoice_id == inv.id))
        ).scalars().all()
        refunds = (
            await session.execute(select(Refund).where(Refund.invoice_id == inv.id))
        ).scalars().all()
        ledger_entries = (
            await session.execute(select(LedgerEntry).where(LedgerEntry.invoice_id == inv.id))
        ).scalars().all()

        currency_mismatch = any(
            p.currency.upper() != inv.currency.upper()
            for p in payments
            if p.status in (PaymentStatus.SUCCEEDED, PaymentStatus.REFUNDED)
        )
        succeeded_paid = sum(
            p.amount_minor
            for p in payments
            if p.status in (PaymentStatus.SUCCEEDED, PaymentStatus.REFUNDED)
        )
        refunded_total = sum(
            r.amount_minor for r in refunds if r.status == RefundStatus.SUCCEEDED
        )
        net_payment_minor = max(0, succeeded_paid - refunded_total)
        has_payment_ledger = any(
            le.entry_type == LedgerEntryType.PAYMENT_SUCCESS for le in ledger_entries
        )

        proposed_action = "MANUAL_REVIEW_REQUIRED"
        if currency_mismatch:
            proposed_action = "MANUAL_REVIEW_CURRENCY_MISMATCH"
        elif net_payment_minor >= inv.total_minor:
            proposed_action = (
                "SET_PAID_MINOR_TO_NET_AND_INSERT_MISSING_LEDGER"
                if not has_payment_ledger
                else "SET_PAID_MINOR_TO_NET"
            )
        elif net_payment_minor == 0 and len(payments) == 0:
            proposed_action = "REVERT_STATUS_TO_OPEN_OR_REVIEW_SOURCE"

        before_paid = inv.paid_minor
        after_paid = before_paid
        ledger_inserted = False
        was_applied = False

        if apply and proposed_action in (
            "SET_PAID_MINOR_TO_NET",
            "SET_PAID_MINOR_TO_NET_AND_INSERT_MISSING_LEDGER",
        ):
            target_paid_minor = min(inv.total_minor, net_payment_minor)
            if inv.paid_minor != target_paid_minor:
                inv.paid_minor = target_paid_minor
                after_paid = target_paid_minor
                was_applied = True

            if not has_payment_ledger:
                ref_id = f"reconcile:invoice:{inv.id}"
                existing_ref = (
                    await session.execute(
                        select(LedgerEntry).where(LedgerEntry.reference_id == ref_id)
                    )
                ).scalar_one_or_none()
                if existing_ref is None:
                    session.add(
                        LedgerEntry(
                            customer_id=inv.customer_id,
                            invoice_id=inv.id,
                            entry_type=LedgerEntryType.PAYMENT_SUCCESS,
                            amount_minor=target_paid_minor,
                            currency=inv.currency,
                            reference_id=ref_id,
                            description=f"Reconciled payment ledger entry for {inv.number}",
                        )
                    )
                    ledger_inserted = True
                    was_applied = True

            if was_applied:
                session.add(
                    AuditLog(
                        actor_user_id=None,
                        action="invoice.reconciled",
                        entity_type="invoice",
                        entity_id=str(inv.id),
                        details={
                            "invoice_number": inv.number,
                            "before_paid_minor": before_paid,
                            "after_paid_minor": after_paid,
                            "net_payment_minor": net_payment_minor,
                            "ledger_inserted": ledger_inserted,
                        },
                    )
                )
                applied_count += 1

        records.append(
            {
                "invoice_id": str(inv.id),
                "invoice_number": inv.number,
                "status": inv.status.value,
                "currency": inv.currency,
                "total_minor": inv.total_minor,
                "before_paid_minor": before_paid,
                "after_paid_minor": after_paid,
                "outstanding_minor": max(0, inv.total_minor - after_paid),
                "succeeded_payment_minor": succeeded_paid,
                "refunded_minor": refunded_total,
                "net_payment_minor": net_payment_minor,
                "payment_count": len(payments),
                "has_payment_success_ledger": has_payment_ledger,
                "ledger_inserted": ledger_inserted,
                "proposed_action": proposed_action,
                "applied": was_applied,
            }
        )

    if apply:
        await session.commit()

    return {
        "dry_run": not apply,
        "database": _configured_db_name(),
        "affected_count": len(records),
        "applied_count": applied_count,
        "records": records,
    }


async def _run(apply: bool) -> dict:
    async with SessionLocal() as session:
        return await reconcile_paid_invoices(session, apply=apply)


def main() -> None:
    parser = argparse.ArgumentParser(description="BillWise PAID invoice reconciliation")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply safe deterministic corrections inside a single transaction.",
    )
    parser.add_argument(
        "--confirm-db",
        type=str,
        default="",
        help="Must match the configured DATABASE_URL database name when --apply is used.",
    )
    args = parser.parse_args()

    db_name = _configured_db_name()
    if args.apply and args.confirm_db != db_name:
        raise SystemExit(
            f"Refusing --apply: --confirm-db '{args.confirm_db}' does not match target DB '{db_name}'."
        )

    try:
        report = asyncio.run(_run(apply=args.apply))
    finally:
        asyncio.run(engine.dispose())

    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
