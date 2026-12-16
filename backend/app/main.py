import logging
import time
import uuid

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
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

async def enforce_demo_policy(request: Request) -> None:
    """Fail closed for every new route in the shared, production demo."""
    path = request.scope["route"].path
    if settings.app_env == "production" and path == "/api/auth/test-charge":
        raise HTTPException(status_code=404, detail="Not found")
    if not settings.public_demo:
        return
    if request.method == "POST" and path in {"/api/auth/login", "/api/auth/refresh"}:
        return
    if request.method not in {"GET", "HEAD"} or path.endswith("/export.csv"):
        raise HTTPException(status_code=403, detail="This shared demo is read-only.")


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
