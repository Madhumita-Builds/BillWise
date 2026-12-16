from uuid import UUID
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import func, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.security import decode_token
from app.models import Customer, User
from app.models.enums import UserRole
from app.repositories.user_repository import UserRepository

auth_scheme = HTTPBearer(auto_error=True)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(auth_scheme),
    session: AsyncSession = Depends(get_db),
) -> User:
    """Validate access token and return the active user."""
    token = credentials.credentials
    try:
        payload = decode_token(token)
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if payload.get("type") != "access":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token required",
        )

    sub = payload.get("sub")
    if not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token subject missing",
        )

    user = await UserRepository(session).get_by_id(UUID(sub))
    if not user or not user.is_active or not settings.account_allowed(user.email):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )
    if user.password_changed_at is not None:
        token_iat = payload.get("iat")
        if token_iat is None or float(token_iat) < user.password_changed_at.timestamp():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session invalidated after password change. Please sign in again.",
            )
    user._is_demo_session = bool(payload.get("demo"))
    return user


def is_restricted_demo_actor(user: User) -> bool:
    """True when the actor is a shared demo session or shared portal account in public_demo."""
    return settings.public_demo and (
        getattr(user, "_is_demo_session", False)
        or user.email.lower() in settings.demo_email_set
    )


def seeded_demo_customer_filter():
    """SQLAlchemy Customer filter restricting Staff/Admin demo views to seeded fictional records only."""
    return Customer.user.has(
        or_(
            func.lower(User.email).in_(settings.demo_email_set),
            User.email.ilike("%.example"),
        )
    )


def require_roles(*allowed_roles: UserRole):
    """Enforces that the current user holds one of the allowed roles."""
    async def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            allowed_str = ", ".join(r.value for r in allowed_roles)
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Operation requires one of roles: {allowed_str}",
            )
        return current_user
    return role_checker


def require_role(required_role: UserRole):
    """Enforces specific user role on protected endpoints."""
    return require_roles(required_role)


# Convenient role dependencies for routes
require_admin = require_roles(UserRole.ADMIN)
require_staff_or_admin = require_roles(UserRole.ADMIN, UserRole.STAFF)
require_customer = require_roles(UserRole.CUSTOMER)
