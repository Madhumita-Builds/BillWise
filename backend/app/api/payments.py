import csv
import io
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import (
    get_current_user,
    is_restricted_demo_actor,
    require_staff_or_admin,
    seeded_demo_customer_filter,
)
from app.core.config import settings
from app.core.database import get_db
from app.models import Customer, Invoice, InvoiceLineItem, Payment, Refund, User
from app.models.enums import (
    InvoiceStatus,
    LedgerEntryType,
    LineItemKind,
    UserRole,
)
from app.models.system import AuditLog
from app.repositories.invoice_repository import InvoiceRepository
from app.repositories.user_repository import UserRepository
from app.schemas.payment import PaymentOrderResponse
from app.services.catalog_service import CatalogError, CatalogService, compute_tax_minor
from app.services.ledger_service import LedgerService
from app.services.notification_service import NotificationService
from app.services.payment_service import PaymentService
from app.services.pdf_service import PDFInvoiceGenerator, build_invoice_billing_snapshot

router = APIRouter(prefix="/api/invoices", tags=["invoices"])
payments_ops_router = APIRouter(prefix="/api/payments", tags=["payments"])


def _serialize_invoice(inv: Invoice, include_payments: bool = False) -> dict:
    data = {
        "id": str(inv.id),
        "number": inv.number,
        "customer_id": str(inv.customer_id),
        "subscription_id": str(inv.subscription_id) if inv.subscription_id else None,
        "invoice_type": inv.invoice_type,
        "status": inv.status.value,
        "currency": inv.currency,
        "subtotal_minor": inv.subtotal_minor,
        "discount_minor": inv.discount_minor,
        "tax_minor": inv.tax_minor,
        "total_minor": inv.total_minor,
        "paid_minor": inv.paid_minor,
        "outstanding_minor": inv.outstanding_minor,
        "coupon_code": inv.coupon_code,
        "notes": inv.notes,
        "issued_at": inv.issued_at,
        "due_at": inv.due_at,
        "paid_at": inv.paid_at,
        "created_at": inv.created_at,
        "line_items": [
            {
                "id": str(item.id),
                "description": item.description,
                "kind": item.kind.value,
                "amount_minor": item.amount_minor,
            }
            for item in (inv.line_items or [])
        ],
    }
    if include_payments:
        data["payments"] = [
            {
                "id": str(p.id),
                "amount_minor": p.amount_minor,
                "currency": p.currency,
                "status": p.status.value,
                "gateway": p.gateway,
                "gateway_payment_id": p.gateway_payment_id,
                "failure_reason": p.failure_reason,
                "created_at": p.created_at,
            }
            for p in (inv.payments or [])
        ]
    return data


async def _authorize_invoice(
    invoice_id: UUID,
    session: AsyncSession,
    current_user: User,
    forbidden_detail: str = "Not authorized to access this invoice",
) -> Invoice:
    stmt = (
        select(Invoice)
        .options(selectinload(Invoice.line_items), selectinload(Invoice.payments))
        .where(Invoice.id == invoice_id)
    )
    invoice = (await session.execute(stmt)).scalar_one_or_none()
    if not invoice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")
    if current_user.role in (UserRole.ADMIN, UserRole.STAFF):
        if is_restricted_demo_actor(current_user):
            allowed_cust = (
                await session.execute(
                    select(Customer.id).where(
                        Customer.id == invoice.customer_id,
                        seeded_demo_customer_filter(),
                    )
                )
            ).scalar_one_or_none()
            if allowed_cust is None:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")
    else:
        customer = await UserRepository(session).get_customer_by_user_id(current_user.id)
        if not customer or invoice.customer_id != customer.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=forbidden_detail,
            )
    return invoice


class OneTimeItemInput(BaseModel):
    description: str = Field(min_length=1, max_length=255)
    amount_minor: int = Field(gt=0)


class CreateOneTimeInvoiceRequest(BaseModel):
    customer_id: UUID
    items: list[OneTimeItemInput] = Field(min_length=1)
    tax_percent: Decimal | None = Field(default=None, ge=0, le=100)
    coupon_code: str | None = None
    due_days: int = Field(default=7, ge=0, le=365)
    notes: str | None = None


class RecordPaymentRequest(BaseModel):
    amount_minor: int = Field(gt=0)
    outcome: str = Field(default="succeeded", pattern="^(succeeded|failed)$")
    gateway: str = Field(default="manual", max_length=30)
    failure_reason: str | None = None


class SimulatePaymentRequest(BaseModel):
    outcome: str = "succeeded"


class RefundRequest(BaseModel):
    amount_minor: int = Field(gt=0)
    reason: str | None = None


@router.get("")
async def list_all_invoices(
    status_filter: InvoiceStatus | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_staff_or_admin),
):
    stmt = (
        select(Invoice)
        .options(selectinload(Invoice.line_items))
        .order_by(Invoice.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    if is_restricted_demo_actor(actor):
        stmt = stmt.where(
            Invoice.customer_id.in_(select(Customer.id).where(seeded_demo_customer_filter()))
        )
    if status_filter is not None:
        stmt = stmt.where(Invoice.status == status_filter)
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(Invoice.number.ilike(pattern), Invoice.notes.ilike(pattern)))
    invoices = (await session.execute(stmt)).scalars().all()
    return [_serialize_invoice(inv) for inv in invoices]


@router.get("/export.csv", dependencies=[Depends(require_staff_or_admin)])
async def export_invoices_csv(
    status_filter: InvoiceStatus | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None),
    customer_id: UUID | None = Query(default=None),
    limit: int = Query(default=500, ge=1, le=2000),
    session: AsyncSession = Depends(get_db),
):
    stmt = select(Invoice).order_by(Invoice.created_at.desc()).limit(limit)
    if customer_id is not None:
        stmt = stmt.where(Invoice.customer_id == customer_id)
    if status_filter is not None:
        stmt = stmt.where(Invoice.status == status_filter)
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(or_(Invoice.number.ilike(pattern), Invoice.notes.ilike(pattern)))
    invoices = (await session.execute(stmt)).scalars().all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["number", "customer_id", "status", "currency", "total_minor", "paid_minor", "outstanding_minor", "issued_at", "due_at", "paid_at"])
    for inv in invoices:
        writer.writerow([
            inv.number,
            str(inv.customer_id),
            inv.status.value,
            inv.currency,
            inv.total_minor,
            inv.paid_minor,
            inv.outstanding_minor,
            inv.issued_at.isoformat() if inv.issued_at else "",
            inv.due_at.isoformat() if inv.due_at else "",
            inv.paid_at.isoformat() if inv.paid_at else "",
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="billwise-invoices.csv"'},
    )


@router.get("/me")
async def get_my_invoices(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetches all invoices belonging to the logged-in customer."""
    customer = await UserRepository(session).get_customer_by_user_id(current_user.id)
    if not customer:
        return []

    stmt = (
        select(Invoice)
        .options(selectinload(Invoice.line_items))
        .where(Invoice.customer_id == customer.id)
        .order_by(Invoice.created_at.desc())
    )
    invoices = (await session.execute(stmt)).scalars().all()
    return [_serialize_invoice(inv) for inv in invoices]


@router.post("/one-time", status_code=status.HTTP_201_CREATED)
async def create_one_time_invoice(
    data: CreateOneTimeInvoiceRequest,
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_staff_or_admin),
):
    customer = await session.get(Customer, data.customer_id)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    catalog = CatalogService(session)
    subtotal_minor = sum(item.amount_minor for item in data.items)
    discount_minor = 0
    applied_coupon = None
    if data.coupon_code:
        try:
            coupon, discount_minor = await catalog.validate_and_apply_coupon(
                data.coupon_code, subtotal_minor, increment_usage=True
            )
            applied_coupon = coupon.code
        except CatalogError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    taxable_minor = max(0, subtotal_minor - discount_minor)
    tax_rate = (
        data.tax_percent if data.tax_percent is not None else await catalog.get_default_tax_rate()
    )
    tax_minor = compute_tax_minor(taxable_minor, tax_rate)
    total_minor = taxable_minor + tax_minor

    now = datetime.now(timezone.utc)
    owner_user = await session.get(User, customer.user_id)
    billing_snapshot = build_invoice_billing_snapshot(
        customer_name=customer.name,
        customer_email=owner_user.email if owner_user else "",
        customer_company=customer.company_name,
        customer_address=customer.billing_address,
        customer_gstin=customer.gstin,
    )
    inv_repo = InvoiceRepository(session)
    invoice_number = await inv_repo.generate_invoice_number()
    invoice = Invoice(
        number=invoice_number,
        customer_id=customer.id,
        subscription_id=None,
        invoice_type="one_time",
        status=InvoiceStatus.PAID if total_minor == 0 else InvoiceStatus.OPEN,
        currency="INR",
        subtotal_minor=subtotal_minor,
        discount_minor=discount_minor,
        tax_rate_percent=tax_rate,
        tax_minor=tax_minor,
        total_minor=total_minor,
        paid_minor=total_minor if total_minor == 0 else 0,
        coupon_code=applied_coupon,
        notes=data.notes,
        billing_snapshot=billing_snapshot,
        issued_at=now,
        due_at=now + timedelta(days=data.due_days),
        paid_at=now if total_minor == 0 else None,
    )
    line_items = [
        InvoiceLineItem(
            kind=LineItemKind.ONE_TIME,
            description=item.description.strip(),
            amount_minor=item.amount_minor,
        )
        for item in data.items
    ]
    if discount_minor > 0:
        line_items.append(
            InvoiceLineItem(
                kind=LineItemKind.DISCOUNT,
                description=f"Coupon discount ({applied_coupon})",
                amount_minor=-discount_minor,
            )
        )

    await inv_repo.add(invoice, line_items)
    await LedgerService(session).record(
        customer_id=customer.id,
        invoice_id=invoice.id,
        entry_type=LedgerEntryType.INVOICE_CREATED,
        amount_minor=total_minor,
        currency="INR",
        reference_id=f"invoice:{invoice.id}",
        description=f"One-time invoice {invoice.number}",
    )
    session.add(
        AuditLog(
            actor_user_id=actor.id,
            action="invoice.one_time_created",
            entity_type="invoice",
            entity_id=str(invoice.id),
            details={"number": invoice.number, "total_minor": total_minor},
        )
    )
    await NotificationService(session).notify_customer(
        customer_id=customer.id,
        subject=f"New Invoice {invoice.number}",
        event_type="invoice.created",
        details={"invoice_number": invoice.number, "total_minor": total_minor},
    )
    await session.commit()
    reloaded = await _authorize_invoice(invoice.id, session, actor)
    return _serialize_invoice(reloaded, include_payments=True)


@router.get("/{invoice_id}")
async def get_invoice_detail(
    invoice_id: UUID,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = await _authorize_invoice(invoice_id, session, current_user)
    return _serialize_invoice(invoice, include_payments=True)


@router.post("/{invoice_id}/pay", response_model=PaymentOrderResponse)
async def create_payment_order(
    invoice_id: UUID,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Initiates checkout by creating a payment order with the gateway."""
    if settings.demo_mode and not settings.fake_gateway_mode:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Live payment gateway orders are disabled in demo mode.",
        )
    await _authorize_invoice(invoice_id, session, current_user)
    service = PaymentService(session)
    try:
        payment = await service.create_payment_order_for_invoice(invoice_id)
        return PaymentOrderResponse(
            id=payment.id,
            invoice_id=payment.invoice_id,
            amount_minor=payment.amount_minor,
            currency=payment.currency,
            status=payment.status,
            gateway=payment.gateway,
            gateway_order_id=payment.gateway_order_id,
            gateway_key_id=settings.razorpay_key_id,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{invoice_id}/record-payment")
async def record_invoice_payment(
    invoice_id: UUID,
    data: RecordPaymentRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_staff_or_admin),
):
    """Record a full or partial payment for an invoice with idempotency protection."""
    service = PaymentService(session)
    try:
        payment = await service.record_payment(
            invoice_id=invoice_id,
            amount_minor=data.amount_minor,
            outcome=data.outcome,
            gateway=data.gateway,
            idempotency_key=idempotency_key,
            failure_reason=data.failure_reason,
            actor_user_id=actor.id,
        )
        return {
            "id": str(payment.id),
            "invoice_id": str(payment.invoice_id),
            "amount_minor": payment.amount_minor,
            "currency": payment.currency,
            "status": payment.status.value,
            "gateway": payment.gateway,
            "idempotency_key": payment.idempotency_key,
            "created_at": payment.created_at,
        }
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{invoice_id}/send-email")
async def send_invoice_email(
    invoice_id: UUID,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    invoice = await _authorize_invoice(invoice_id, session, current_user)
    customer = await UserRepository(session).get_customer_by_id(invoice.customer_id)
    recipient_email = current_user.email
    if customer:
        owner = await session.get(User, customer.user_id)
        if owner:
            recipient_email = owner.email

    notif = await NotificationService(session).log_and_dispatch(
        recipient_email=recipient_email,
        subject=f"BillWise Invoice {invoice.number}",
        event_type="invoice.emailed",
        details={
            "invoice_id": str(invoice.id),
            "invoice_number": invoice.number,
            "total_minor": invoice.total_minor,
        },
    )
    await session.commit()
    return {
        "status": notif.status.value,
        "recipient_email": recipient_email,
        "invoice_number": invoice.number,
    }


@router.get("/{invoice_id}/pdf")
async def download_invoice_pdf(
    invoice_id: UUID,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Generates and streams an authenticated, professional PDF tax invoice."""
    invoice = await _authorize_invoice(
        invoice_id,
        session,
        current_user,
        forbidden_detail="Not authorized to download this invoice",
    )
    snap = invoice.billing_snapshot if isinstance(invoice.billing_snapshot, dict) else None
    if snap:
        customer_name = snap.get("customer_name") or "Valued Customer"
        customer_email = snap.get("customer_email") or current_user.email
        customer_company = snap.get("customer_company")
        customer_address = snap.get("customer_address")
        customer_gstin = snap.get("customer_gstin")
        seller_name = snap.get("seller_name")
        seller_address = snap.get("seller_address")
        seller_gstin = snap.get("seller_gstin")
        seller_support_email = snap.get("seller_support_email")
    else:
        # Legacy fallback for pre-migration invoices without billing_snapshot
        user_repo = UserRepository(session)
        customer = await user_repo.get_customer_by_id(invoice.customer_id)
        customer_email = current_user.email
        if customer:
            owner_user = await session.get(User, customer.user_id)
            if owner_user:
                customer_email = owner_user.email
        customer_name = customer.name if customer else "Valued Customer"
        customer_company = customer.company_name if customer else None
        customer_address = customer.billing_address if customer else None
        customer_gstin = customer.gstin if customer else None
        seller_name = None
        seller_address = None
        seller_gstin = None
        seller_support_email = None

    pdf_bytes = PDFInvoiceGenerator.generate(
        invoice=invoice,
        customer_name=customer_name,
        customer_email=customer_email,
        customer_company=customer_company,
        customer_address=customer_address,
        customer_gstin=customer_gstin,
        seller_name=seller_name,
        seller_address=seller_address,
        seller_gstin=seller_gstin,
        seller_support_email=seller_support_email,
    )

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{invoice.number}.pdf"',
        },
    )


@router.post("/{invoice_id}/simulate-payment")
async def simulate_payment(
    invoice_id: UUID,
    payload: SimulatePaymentRequest,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Simulates real-time payment gateway transaction (success or failure)."""
    await _authorize_invoice(invoice_id, session, current_user)
    payment_service = PaymentService(session)
    try:
        message = await payment_service.simulate_invoice_payment(
            invoice_id=invoice_id,
            outcome=payload.outcome,
            actor_user_id=current_user.id,
        )
        return {"message": message}
    except LookupError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@payments_ops_router.get("/me")
async def get_my_payments(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customer = await UserRepository(session).get_customer_by_user_id(current_user.id)
    if not customer:
        return []
    stmt = (
        select(Payment, Invoice.number)
        .join(Invoice, Payment.invoice_id == Invoice.id)
        .where(Invoice.customer_id == customer.id)
        .order_by(Payment.created_at.desc())
    )
    rows = (await session.execute(stmt)).all()
    return [
        {
            "id": str(p.id),
            "invoice_id": str(p.invoice_id),
            "invoice_number": inv_num,
            "amount_minor": p.amount_minor,
            "currency": p.currency,
            "status": p.status.value,
            "gateway": p.gateway,
            "gateway_payment_id": p.gateway_payment_id,
            "failure_reason": p.failure_reason,
            "created_at": p.created_at,
        }
        for p, inv_num in rows
    ]


@payments_ops_router.get("", dependencies=[Depends(require_staff_or_admin)])
async def list_all_payments(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    session: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Payment, Invoice.number)
        .join(Invoice, Payment.invoice_id == Invoice.id)
        .order_by(Payment.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    rows = (await session.execute(stmt)).all()
    return [
        {
            "id": str(p.id),
            "invoice_id": str(p.invoice_id),
            "invoice_number": inv_num,
            "amount_minor": p.amount_minor,
            "currency": p.currency,
            "status": p.status.value,
            "gateway": p.gateway,
            "gateway_payment_id": p.gateway_payment_id,
            "failure_reason": p.failure_reason,
            "created_at": p.created_at,
        }
        for p, inv_num in rows
    ]


@payments_ops_router.post("/{payment_id}/refund")
async def refund_payment(
    payment_id: UUID,
    data: RefundRequest,
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_staff_or_admin),
):
    service = PaymentService(session)
    try:
        refund = await service.create_refund(
            payment_id=payment_id,
            amount_minor=data.amount_minor,
            reason=data.reason,
            actor_user_id=actor.id,
        )
        return {
            "id": str(refund.id),
            "payment_id": str(refund.payment_id),
            "invoice_id": str(refund.invoice_id),
            "amount_minor": refund.amount_minor,
            "status": refund.status.value,
            "gateway_refund_id": refund.gateway_refund_id,
            "reason": refund.reason,
            "created_at": refund.created_at,
        }
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
