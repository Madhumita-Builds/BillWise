import logging
import time
import uuid

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
import jwt
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import decode_token
from app.models.enums import UserRole
from app.repositories.user_repository import UserRepository
from app.api.admin import router as admin_router
from app.api.admin import staff_router
from app.api.auth import router as auth_router
from app.api.catalog import router as catalog_router
from app.api.cloud import router as cloud_router
from app.api.customers import router as customers_router
from app.api.health import router as health_router
from app.api.ledger import router as ledger_router
from app.api.payments import payments_ops_router
from app.api.payments import router as payments_router
from app.api.subscriptions import router as subscriptions_router
from app.api.webhooks import router as webhooks_router

logger = logging.getLogger("billwise.api")

_is_production = settings.app_env.lower() == "production"

_PUBLIC_DEMO_AUTH_POST_PATHS = {
    "/api/auth/login",
    "/api/auth/demo-login",
    "/api/auth/refresh",
    "/api/auth/register",
    "/api/auth/verify-email",
    "/api/auth/forgot-password",
    "/api/auth/reset-password",
}

_CUSTOMER_DEMO_ALLOWED_MUTATIONS = {
    ("POST", "/api/subscriptions"),
    ("POST", "/api/subscriptions/{subscription_id}/change-plan"),
    ("POST", "/api/subscriptions/{subscription_id}/cancel"),
    ("POST", "/api/invoices/{invoice_id}/simulate-payment"),
    ("POST", "/api/cloud/servers"),
    ("DELETE", "/api/cloud/servers/{server_id}"),
    ("PATCH", "/api/auth/profile"),
    ("POST", "/api/auth/change-password"),
    ("POST", "/api/auth/request-verification"),
}


async def enforce_demo_policy(
    request: Request,
    session: AsyncSession = Depends(get_db),
) -> None:
    """Enforce read-only shared demo portals while allowing isolated self-registered customer workflows."""
    route = request.scope.get("route")
    path = route.path if route else request.url.path
    if settings.app_env == "production" and path == "/api/auth/test-charge":
        raise HTTPException(status_code=404, detail="Not found")
    if not settings.public_demo:
        return
    if request.method == "POST" and path in {
        "/api/auth/login",
        "/api/auth/demo-login",
        "/api/auth/refresh",
    }:
        return

    # Extract caller identity if a Bearer token is present
    auth_header = request.headers.get("Authorization", "")
    token = auth_header[7:].strip() if auth_header.startswith("Bearer ") else ""
    payload = None
    user = None
    if token:
        try:
            payload = decode_token(token)
            if payload.get("type") == "access" and payload.get("sub"):
                user = await UserRepository(session).get_by_id(uuid.UUID(payload["sub"]))
        except (jwt.PyJWTError, ValueError):
            payload = None
            user = None

    is_demo_actor = bool(payload and payload.get("demo")) or (
        user is not None and user.email.lower() in settings.demo_email_set
    )

    if request.method == "POST" and path in _PUBLIC_DEMO_AUTH_POST_PATHS and not is_demo_actor:
        return

    if request.method in {"GET", "HEAD"}:
        if path.endswith("/export.csv") and (
            is_demo_actor or (user is not None and user.role != UserRole.CUSTOMER)
        ):
            raise HTTPException(
                status_code=403,
                detail="CSV exports are disabled for shared demo accounts.",
            )
        return

    # Non-GET/HEAD mutation: allow route auth to return 401 if unauthenticated
    if user is None or payload is None:
        return

    if is_demo_actor or user.role != UserRole.CUSTOMER:
        raise HTTPException(
            status_code=403,
            detail="Shared demo accounts are read-only. Create a free customer account on /register to test interactive billing and cloud workflows.",
        )

    if (request.method, path) not in _CUSTOMER_DEMO_ALLOWED_MUTATIONS:
        raise HTTPException(
            status_code=403,
            detail="This action is disabled in the public portfolio demo.",
        )


app = FastAPI(
    dependencies=[Depends(enforce_demo_policy)],
    title="BillWise API",
    version="1.0.0",
    description="Subscription & Billing Management Platform",
    docs_url=None if _is_production else "/docs",
    redoc_url=None if _is_production else "/redoc",
    openapi_url=None if _is_production else "/openapi.json",
)

cors_origins_list = [
    origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_id_and_logging_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - start) * 1000
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    logger.info(
        "%s %s -> %s (%.1fms) [req=%s]",
        request.method,
        request.url.path,
        response.status_code,
        elapsed_ms,
        request_id,
    )
    return response


app.include_router(health_router)
app.include_router(auth_router)
app.include_router(catalog_router)
app.include_router(customers_router)
app.include_router(subscriptions_router)
app.include_router(payments_router)
app.include_router(payments_ops_router)
app.include_router(ledger_router)
app.include_router(webhooks_router)
app.include_router(admin_router)
app.include_router(staff_router)
app.include_router(cloud_router)
