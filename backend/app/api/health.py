import os
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db

router = APIRouter(tags=["health"])


@router.get("/health")
async def health() -> dict[str, str]:
    """Liveness check: is the API process up? (No database involved.)"""
    return {"status": "ok"}


@router.get("/health/ready")
async def readiness(session: AsyncSession = Depends(get_db)) -> dict[str, str]:
    """Readiness check: verifies PostgreSQL and Redis connectivity."""
    db_status = "ok"
    redis_status = "ok"

    try:
        await session.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = f"error: {exc}"

    try:
        import redis.asyncio as aioredis

        redis_url = os.getenv("REDIS_URL", "redis://localhost:6379/0")
        client = aioredis.from_url(redis_url, socket_connect_timeout=1)
        await client.ping()
        await client.aclose()
    except Exception:
        redis_status = "unavailable"

    overall = "ok" if db_status == "ok" else "degraded"
    return {"status": overall, "database": db_status, "redis": redis_status}
