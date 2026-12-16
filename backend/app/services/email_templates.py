from html import escape

from app.core.config import settings


def render_email_template(event_type: str, subject: str, details: dict | None = None) -> tuple[str, str, str]:
    """Render plain-text and HTML email bodies for billing & lifecycle events."""
    info = details or {}
    company = settings.company_name
    support = settings.support_email

    def _fmt_inr(minor: int | None) -> str:
        if minor is None:
            return "N/A"
        return f"Rs. {minor / 100:,.2f}"

    link = ""
    origin = settings.frontend_url.rstrip("/")
    if event_type == "user.registered":
        name = info.get("name", "Customer")
        text = (
            f"Hi {name},\n\n"
            f"Welcome to {company}! Your account has been created.\n"
            f"You can now browse plans, subscribe, and manage invoices in your portal.\n\n"
            f"Need help? Contact {support}."
        )
    elif event_type in ("invoice.created", "invoice.emailed"):
        inv_num = info.get("invoice_number", "N/A")
        total = _fmt_inr(info.get("total_minor"))
        text = (
            f"Hello,\n\n"
            f"A new invoice ({inv_num}) for {total} has been generated on your {company} account.\n"
            f"You can view and download the PDF invoice from your Customer Portal.\n\n"
            f"Support: {support}"
        )
    elif event_type == "payment.succeeded":
        inv_num = info.get("invoice_number", "N/A")
        amount = _fmt_inr(info.get("amount_minor"))
        text = (
            f"Hello,\n\n"
            f"We received your payment of {amount} for invoice {inv_num}.\n"
            f"Thank you for your business!\n\n"
            f"Support: {support}"
        )
    elif event_type == "payment.failed":
        inv_num = info.get("invoice_number", "N/A")
        reason = info.get("failure_reason", "Payment declined")
        text = (
            f"Hello,\n\n"
            f"Your payment attempt for invoice {inv_num} failed ({reason}).\n"
            f"Please update your payment method or retry from your Customer Portal.\n\n"
            f"Support: {support}"
        )
    elif event_type == "subscription.renewed":
        plan_name = info.get("plan_name", "Subscription")
        inv_num = info.get("invoice_number", "N/A")
        total = _fmt_inr(info.get("total_minor"))
        text = (
            f"Hello,\n\n"
            f"Your {plan_name} subscription has renewed. Renewal invoice {inv_num} ({total}) is ready.\n\n"
            f"Support: {support}"
        )
    elif event_type == "subscription.cancelled":
        plan_name = info.get("plan_name", "Subscription")
        text = (
            f"Hello,\n\n"
            f"Your {plan_name} subscription has been cancelled as requested.\n"
            f"If this was a mistake, you can subscribe again anytime in your portal.\n\n"
            f"Support: {support}"
        )
    elif event_type == "dunning.retry":
        inv_num = info.get("invoice_number", "N/A")
        attempt = info.get("attempt", 1)
        outcome = info.get("outcome", "retried")
        text = (
            f"Hello,\n\n"
            f"Automated payment retry #{attempt} for invoice {inv_num} completed with status: {outcome}.\n\n"
            f"Support: {support}"
        )
    elif event_type == "auth.password_reset":
        token = info.get("reset_token", "")
        link = f"{origin}/reset-password#token={token}"
        mins = info.get("expires_minutes", 30)
        text = (
            f"Hello,\n\n"
            f"We received a request to reset your {company} password.\n"
            f"Reset your password within {mins} minutes:\n{link}\n\n"
            f"If you did not request this, you can safely ignore this email.\n"
            f"Support: {support}"
        )
    elif event_type == "auth.email_verification":
        token = info.get("verification_token", "")
        link = f"{origin}/verify-email#token={token}"
        hours = info.get("expires_hours", 24)
        text = (
            f"Hello,\n\n"
            f"Please verify your {company} email address within {hours} hours:\n{link}\n\n"
            f"Support: {support}"
        )
    else:
        text = f"Hello,\n\nBilling update from {company}: {subject}\n\nSupport: {support}"

    html_paragraphs = "".join(f"<p>{escape(line)}</p>" for line in text.split("\n") if line.strip())
    if link:
        html_paragraphs = html_paragraphs.replace(
            escape(link), f'<a href="{escape(link)}">Open secure link</a>'
        )
    html = (
        f"<html><body style='font-family:sans-serif;color:#0f172a;line-height:1.5'>"
        f"<h2 style='color:#2563eb'>{escape(company)}</h2>"
        f"{html_paragraphs}"
        f"</body></html>"
    )
    return subject, text, html
