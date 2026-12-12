from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_staff_or_admin
from app.core.database import get_db
from app.models import User
from app.models.enums import LedgerEntryType
from app.repositories.user_repository import UserRepository
from app.services.ledger_service import LedgerService

router = APIRouter(prefix="/api/ledger", tags=["ledger"])


@router.get("/me")
async def get_my_ledger(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customer = await UserRepository(session).get_customer_by_user_id(current_user.id)
    if not customer:
        return []
    entries = await LedgerService(session).list_entries(
        customer_id=customer.id, limit=limit, offset=offset
    )
    return [
        {
            "id": str(e.id),
            "invoice_id": str(e.invoice_id) if e.invoice_id else None,
            "entry_type": e.entry_type.value,
            "amount_minor": e.amount_minor,
            "currency": e.currency,
            "reference_id": e.reference_id,
            "description": e.description,
            "created_at": e.created_at,
        }
        for e in entries
    ]


@router.get("", dependencies=[Depends(require_staff_or_admin)])
async def list_ledger(
    customer_id: UUID | None = Query(default=None),
    invoice_id: UUID | None = Query(default=None),
    entry_type: LedgerEntryType | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    session: AsyncSession = Depends(get_db),
):
    entries = await LedgerService(session).list_entries(
        customer_id=customer_id,
        invoice_id=invoice_id,
        entry_type=entry_type,
        limit=limit,
        offset=offset,
    )
    return [
        {
            "id": str(e.id),
            "customer_id": str(e.customer_id),
            "invoice_id": str(e.invoice_id) if e.invoice_id else None,
            "entry_type": e.entry_type.value,
            "amount_minor": e.amount_minor,
            "currency": e.currency,
            "reference_id": e.reference_id,
            "description": e.description,
            "created_at": e.created_at,
        }
        for e in entries
    ]
