import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import LedgerEntryType
from app.models.ledger import LedgerEntry


class LedgerService:
    """Append-only financial ledger service.

    `record()` adds the LedgerEntry to the current session without committing,
    so the caller's transaction boundary guarantees atomicity with the
    triggering invoice, payment, refund, or renewal operation.
    """

    def __init__(self, session: AsyncSession):
        self.session = session

    async def record(
        self,
        *,
        customer_id: uuid.UUID,
        entry_type: LedgerEntryType,
        amount_minor: int,
        reference_id: str,
        description: str,
        invoice_id: uuid.UUID | None = None,
        currency: str = "INR",
    ) -> LedgerEntry:
        entry = LedgerEntry(
            customer_id=customer_id,
            invoice_id=invoice_id,
            entry_type=entry_type,
            amount_minor=amount_minor,
            currency=currency,
            reference_id=reference_id,
            description=description,
        )
        self.session.add(entry)
        await self.session.flush()
        return entry

    async def list_entries(
        self,
        *,
        customer_id: uuid.UUID | None = None,
        invoice_id: uuid.UUID | None = None,
        entry_type: LedgerEntryType | None = None,
        limit: int = 100,
        offset: int = 0,
    ) -> list[LedgerEntry]:
        stmt = select(LedgerEntry).order_by(LedgerEntry.created_at.desc())
        if customer_id is not None:
            stmt = stmt.where(LedgerEntry.customer_id == customer_id)
        if invoice_id is not None:
            stmt = stmt.where(LedgerEntry.invoice_id == invoice_id)
        if entry_type is not None:
            stmt = stmt.where(LedgerEntry.entry_type == entry_type)
        stmt = stmt.limit(limit).offset(offset)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())
