"""Dry-run reconciliation audit for PAID invoices with non-zero outstanding balances.

Usage (dry-run only by default):
    python -m scripts.reconcile_invoices
"""

import asyncio
import json
from sqlalchemy import select

from app.core.database import SessionLocal
from app.models.enums import InvoiceStatus, LedgerEntryType, PaymentStatus, RefundStatus
from app.models.invoice import Invoice
from app.models.ledger import LedgerEntry
from app.models.payment import Payment, Refund


async def audit_paid_invoices() -> list[dict]:
    """Inspect all PAID invoices where paid_minor < total_minor and propose corrections."""
    findings: list[dict] = []

    async with SessionLocal() as session:
        stmt = select(Invoice).where(
            Invoice.status == InvoiceStatus.PAID,
            Invoice.paid_minor < Invoice.total_minor,
        ).order_by(Invoice.created_at.asc())
        invoices = (await session.execute(stmt)).scalars().all()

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
            if net_payment_minor >= inv.total_minor:
                proposed_action = (
                    "SET_PAID_MINOR_TO_NET_AND_INSERT_MISSING_LEDGER"
                    if not has_payment_ledger
                    else "SET_PAID_MINOR_TO_NET"
                )
            elif net_payment_minor == 0 and len(payments) == 0:
                proposed_action = "REVERT_STATUS_TO_OPEN_OR_REVIEW_SOURCE"

            findings.append(
                {
                    "invoice_id": str(inv.id),
                    "invoice_number": inv.number,
                    "status": inv.status.value,
                    "total_minor": inv.total_minor,
                    "paid_minor": inv.paid_minor,
                    "outstanding_minor": inv.outstanding_minor,
                    "succeeded_payment_minor": succeeded_paid,
                    "refunded_minor": refunded_total,
                    "net_payment_minor": net_payment_minor,
                    "payment_count": len(payments),
                    "has_payment_success_ledger": has_payment_ledger,
                    "proposed_action": proposed_action,
                }
            )

    return findings


def main() -> None:
    report = asyncio.run(audit_paid_invoices())
    print(json.dumps({"dry_run": True, "affected_count": len(report), "records": report}, indent=2))


if __name__ == "__main__":
    main()
