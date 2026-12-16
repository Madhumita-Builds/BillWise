import io
from html import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.core.config import settings
from app.models.enums import InvoiceStatus, LineItemKind
from app.models.invoice import Invoice


def format_currency(paise: int, currency: str = "INR") -> str:
    """Format integer minor units (paise) into human-readable currency (e.g. Rs. 1,499.00)."""
    sign = "-" if paise < 0 else ""
    abs_paise = abs(paise)
    rupees = abs_paise / 100.0
    prefix = "Rs." if currency.upper() == "INR" else currency.upper()
    return f"{sign}{prefix} {rupees:,.2f}"


def build_invoice_billing_snapshot(
    *,
    customer_name: str | None,
    customer_email: str | None,
    customer_company: str | None = None,
    customer_address: str | None = None,
    customer_gstin: str | None = None,
) -> dict:
    """Capture immutable buyer and seller billing identity at invoice issuance."""
    return {
        "customer_name": customer_name or "Valued Customer",
        "customer_email": customer_email or "",
        "customer_company": customer_company,
        "customer_address": customer_address,
        "customer_gstin": customer_gstin,
        "seller_name": settings.company_name,
        "seller_address": settings.company_address,
        "seller_gstin": settings.company_gstin,
        "seller_support_email": settings.support_email,
    }


class PDFInvoiceGenerator:
    """Generates printable PDF invoices entirely in-memory using ReportLab."""

    @staticmethod
    def generate(
        invoice: Invoice,
        customer_name: str,
        customer_email: str,
        customer_company: str | None = None,
        customer_address: str | None = None,
        customer_gstin: str | None = None,
        seller_name: str | None = None,
        seller_address: str | None = None,
        seller_gstin: str | None = None,
        seller_support_email: str | None = None,
    ) -> bytes:
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=A4,
            leftMargin=36,
            rightMargin=36,
            topMargin=36,
            bottomMargin=36,
        )

        styles = getSampleStyleSheet()
        elements = []

        brand_blue = colors.HexColor("#2563EB")
        dark_text = colors.HexColor("#0F172A")
        muted_text = colors.HexColor("#64748B")
        paid_green = colors.HexColor("#10B981")
        due_amber = colors.HexColor("#F59E0B")
        overdue_red = colors.HexColor("#DC2626")
        bg_light = colors.HexColor("#F8FAFC")

        status_color = due_amber
        if invoice.status == InvoiceStatus.PAID:
            status_color = paid_green
        elif invoice.status in (InvoiceStatus.OVERDUE, InvoiceStatus.VOID):
            status_color = overdue_red

        title_style = ParagraphStyle(
            "Title",
            parent=styles["Heading1"],
            fontSize=20,
            leading=24,
            textColor=brand_blue,
            fontName="Helvetica-Bold",
        )
        muted_style = ParagraphStyle(
            "Muted",
            parent=styles["Normal"],
            fontSize=9,
            leading=12,
            textColor=muted_text,
        )
        body_style = ParagraphStyle(
            "Body",
            parent=styles["Normal"],
            fontSize=10,
            leading=14,
            textColor=dark_text,
        )
        body_bold = ParagraphStyle(
            "BodyBold",
            parent=body_style,
            fontName="Helvetica-Bold",
        )
        badge_style = ParagraphStyle(
            "Badge",
            parent=styles["Normal"],
            fontSize=14,
            leading=16,
            fontName="Helvetica-Bold",
            alignment=2,
            textColor=status_color,
        )

        # 1. Header: Snapshotted (or current fallback) Seller Details & Status Badge
        eff_seller_name = seller_name or settings.company_name
        eff_seller_address = seller_address if seller_address is not None else settings.company_address
        eff_seller_gstin = seller_gstin if seller_gstin is not None else settings.company_gstin
        eff_seller_support = seller_support_email or settings.support_email

        seller_lines = [escape(eff_seller_address)] if eff_seller_address else []
        if eff_seller_gstin:
            seller_lines.append(f"GSTIN: {escape(eff_seller_gstin)}")
        seller_lines.append(f"Support: {escape(eff_seller_support)}")

        header_table = Table(
            [
                [
                    Paragraph(escape(eff_seller_name.upper()), title_style),
                    Paragraph(f"[{invoice.status.value.upper()}]", badge_style),
                ],
                [
                    Paragraph("<br/>".join(seller_lines), muted_style),
                    Paragraph(
                        f"<b>Invoice #:</b> {escape(invoice.number)}",
                        ParagraphStyle("InvNo", parent=body_style, alignment=2),
                    ),
                ],
            ],
            colWidths=[3.8 * inch, 3.2 * inch],
        )
        header_table.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                ]
            )
        )
        elements.append(header_table)
        elements.append(Spacer(1, 16))
        elements.append(
            HRFlowable(width="100%", thickness=1, color=colors.HexColor("#E2E8F0"), spaceAfter=16)
        )

        # 2. Metadata: Billed To & Invoice/Payment Dates
        issue_dt = invoice.issued_at or invoice.created_at
        issue_date_str = issue_dt.strftime("%B %d, %Y") if issue_dt else "N/A"
        due_date_str = invoice.due_at.strftime("%B %d, %Y") if invoice.due_at else "Upon Receipt"
        if invoice.status == InvoiceStatus.VOID:
            paid_date_str = "Voided"
        elif invoice.paid_at:
            paid_date_str = invoice.paid_at.strftime("%B %d, %Y")
        else:
            paid_date_str = "Pending"

        billed_to_parts = [f"<b>{escape(customer_name)}</b>"]
        if customer_company:
            billed_to_parts.append(escape(customer_company))
        billed_to_parts.append(escape(customer_email))
        if customer_address:
            billed_to_parts.append(escape(customer_address))
        if customer_gstin:
            billed_to_parts.append(f"GSTIN: {escape(customer_gstin)}")

        payment_details_parts = [
            f"<b>Issue Date:</b> {issue_date_str}",
            f"<b>Due Date:</b> {due_date_str}",
            f"<b>Payment Date:</b> {paid_date_str}",
            f"<b>Currency:</b> {escape(invoice.currency)}",
        ]
        if getattr(invoice, "coupon_code", None):
            payment_details_parts.append(f"<b>Coupon Applied:</b> {escape(invoice.coupon_code)}")

        meta_table = Table(
            [
                [
                    Paragraph("<b>BILLED TO:</b>", muted_style),
                    Paragraph("<b>INVOICE DETAILS:</b>", muted_style),
                ],
                [
                    Paragraph("<br/>".join(billed_to_parts), body_style),
                    Paragraph("<br/>".join(payment_details_parts), body_style),
                ],
            ],
            colWidths=[3.5 * inch, 3.5 * inch],
        )
        meta_table.setStyle(
            TableStyle(
                [
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("BACKGROUND", (0, 0), (-1, -1), bg_light),
                    ("PADDING", (0, 0), (-1, -1), 10),
                    ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
                ]
            )
        )
        elements.append(meta_table)
        elements.append(Spacer(1, 20))

        # 3. Itemized Line Items Table
        line_item_data = [
            [
                Paragraph("<b>DESCRIPTION</b>", body_bold),
                Paragraph("<b>KIND</b>", body_bold),
                Paragraph("<b>AMOUNT</b>", ParagraphStyle("RightBold", parent=body_bold, alignment=2)),
            ]
        ]

        kind_labels = {
            LineItemKind.BASE_FEE: "Base Fee",
            LineItemKind.PRORATION_CHARGE: "Proration Charge",
            LineItemKind.PRORATION_CREDIT: "Proration Credit",
            LineItemKind.DISCOUNT: "Discount",
            LineItemKind.TAX: "Tax",
            LineItemKind.ONE_TIME: "One-Time",
        }

        for item in invoice.line_items:
            kind_label = kind_labels.get(item.kind, item.kind.value)
            line_item_data.append(
                [
                    Paragraph(escape(item.description), body_style),
                    Paragraph(escape(kind_label), muted_style),
                    Paragraph(
                        format_currency(item.amount_minor, invoice.currency),
                        ParagraphStyle("RightAmt", parent=body_style, alignment=2),
                    ),
                ]
            )

        items_table = Table(line_item_data, colWidths=[4.0 * inch, 1.5 * inch, 1.5 * inch])
        items_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F1F5F9")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), dark_text),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("LINEBELOW", (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
            )
        )
        elements.append(items_table)
        elements.append(Spacer(1, 16))

        # 4. Financial Totals Section
        discount_minor = getattr(invoice, "discount_minor", 0) or 0
        paid_minor = getattr(invoice, "paid_minor", 0) or 0
        if invoice.status == InvoiceStatus.PAID and paid_minor == 0 and invoice.total_minor > 0:
            paid_minor = invoice.total_minor
        outstanding_minor = (
            0 if invoice.status == InvoiceStatus.VOID else max(0, invoice.total_minor - paid_minor)
        )

        tax_rate = getattr(invoice, "tax_rate_percent", None)
        tax_label = f"Tax ({tax_rate:.2f}%):" if tax_rate is not None else "Tax (GST):"

        totals_rows = [
            ["Subtotal:", format_currency(invoice.subtotal_minor, invoice.currency)],
        ]
        if discount_minor > 0:
            coupon_suffix = f" ({invoice.coupon_code})" if getattr(invoice, "coupon_code", None) else ""
            totals_rows.append(
                [f"Discount{coupon_suffix}:", format_currency(-discount_minor, invoice.currency)]
            )
        totals_rows.append([tax_label, format_currency(invoice.tax_minor, invoice.currency)])
        total_row_idx = len(totals_rows)
        totals_rows.append(["Total Amount:", format_currency(invoice.total_minor, invoice.currency)])
        totals_rows.append(["Amount Paid:", format_currency(paid_minor, invoice.currency)])
        totals_rows.append(["Outstanding Balance:", format_currency(outstanding_minor, invoice.currency)])

        totals_table = Table(totals_rows, colWidths=[5.3 * inch, 1.7 * inch])
        totals_table.setStyle(
            TableStyle(
                [
                    ("ALIGN", (0, 0), (-1, -1), "RIGHT"),
                    ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                    ("FONTSIZE", (0, 0), (-1, -1), 10),
                    ("TEXTCOLOR", (0, 0), (-1, -1), dark_text),
                    ("FONTNAME", (0, total_row_idx), (-1, total_row_idx), "Helvetica-Bold"),
                    ("FONTSIZE", (0, total_row_idx), (-1, total_row_idx), 12),
                    ("TEXTCOLOR", (0, total_row_idx), (-1, total_row_idx), brand_blue),
                    ("LINEABOVE", (0, total_row_idx), (-1, total_row_idx), 1, brand_blue),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        elements.append(totals_table)
        elements.append(Spacer(1, 24))

        # 5. Footer
        elements.append(
            HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#CBD5E1"), spaceAfter=10)
        )
        elements.append(
            Paragraph(
                f"This is an electronically generated invoice. No signature is required.<br/>"
                f"For billing questions, email {escape(settings.support_email)}.",
                ParagraphStyle("Footer", parent=muted_style, alignment=1),
            )
        )

        doc.build(elements)
        pdf_bytes = buffer.getvalue()
        buffer.close()
        return pdf_bytes
