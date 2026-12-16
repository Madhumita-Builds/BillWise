import hashlib
import secrets
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_admin
from app.core.config import settings
from app.core.database import get_db
from app.core.idempotency import IdempotentRequest
from app.core.security import hash_password, verify_password
from app.models import User
from app.models.system import AuditLog, AuthToken, IdempotencyKey
from app.repositories.user_repository import UserRepository
from app.schemas.auth import (
    TokenRefreshRequest,
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.services.auth_service import (
    AuthService,
    EmailAlreadyExistsError,
    InvalidCredentialsError,
    InvalidTokenError,
)
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Simple in-memory sliding-window rate limiter for auth endpoints (bypassed in test env)
_RATE_BUCKETS: dict[str, list[float]] = defaultdict(list)


def _check_rate_limit(request: Request, action: str, max_requests: int = 15, window_sec: int = 60) -> None:
    if settings.app_env == "test":
        return
    client_ip = request.client.host if request.client else "unknown"
    key = f"{action}:{client_ip}"
    now = time.monotonic()
    bucket = [t for t in _RATE_BUCKETS[key] if now - t < window_sec]
    if len(bucket) >= max_requests:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Please wait a minute and try again.",
        )
    bucket.append(now)
    _RATE_BUCKETS[key] = bucket


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16)
    new_password: str = Field(min_length=8)


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=16)


class UpdateProfileRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    phone: str | None = None
    company_name: str | None = None
    billing_address: str | None = None
    gstin: str | None = None


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(
    data: UserRegisterRequest,
    request: Request,
    session: AsyncSession = Depends(get_db),
):
    _check_rate_limit(
        request,
        "register",
        max_requests=5 if settings.public_demo else 10,
        window_sec=60,
    )
    service = AuthService(session)
    try:
        user = await service.register(data)
        return user
    except EmailAlreadyExistsError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/login", response_model=TokenResponse)
async def login(
    data: UserLoginRequest,
    request: Request,
    session: AsyncSession = Depends(get_db),
):
    _check_rate_limit(request, "login", max_requests=20, window_sec=60)
    service = AuthService(session)
    try:
        user = await service.authenticate(data.email, data.password)
        return service.create_tokens(user)
    except InvalidCredentialsError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))


class DemoLoginRequest(BaseModel):
    role: Literal["customer", "staff", "admin"]


@router.get("/demo-status")
async def get_demo_status():
    """Public capability flag so login/register UI knows if demo mode or local quick login is active."""
    return {
        "demo_mode": settings.demo_mode,
        "public_demo": settings.public_demo,
        "local_quick_login": settings.local_quick_login,
    }


@router.post("/demo-login", response_model=TokenResponse)
async def demo_login(
    data: DemoLoginRequest,
    request: Request,
    session: AsyncSession = Depends(get_db),
):
    """Issue a restricted read-only demo session (or full dev session when local_quick_login is active)."""
    is_local_dev = settings.local_quick_login
    if not settings.demo_mode and not is_local_dev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Demo login is disabled.")
    _check_rate_limit(request, "demo_login", max_requests=20, window_sec=60)

    role_email_map = {
        "customer": "customer@billwise.com",
        "staff": "staff@billwise.com",
        "admin": "admin@billwise.com",
    }
    target_email = role_email_map[data.role]
    if settings.public_demo and len(settings.portal_passwords.get(target_email, "")) < 16:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo portal account is not configured.",
        )

    user = await UserRepository(session).get_by_email(target_email)
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Demo account is unavailable.",
        )
    # Never issue unrestricted tokens in production, regardless of config flags
    restrict_session = settings.app_env.lower() == "production" or not is_local_dev
    return AuthService(session).create_tokens(user, is_demo_session=restrict_session)


@router.post("/refresh")
async def refresh_token(data: TokenRefreshRequest, session: AsyncSession = Depends(get_db)):
    service = AuthService(session)
    try:
        new_access = await service.refresh_access_token(data.refresh_token)
        return {"access_token": new_access, "token_type": "bearer"}
    except InvalidTokenError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/profile")
async def get_profile(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    customer = await UserRepository(session).get_customer_by_user_id(current_user.id)
    return {
        "id": str(current_user.id),
        "email": current_user.email,
        "role": current_user.role.value,
        "is_active": current_user.is_active,
        "demo_mode": settings.demo_mode,
        "public_demo": settings.public_demo,
        "is_demo_session": getattr(current_user, "_is_demo_session", False),
        "customer": (
            {
                "id": str(customer.id),
                "name": customer.name,
                "phone": customer.phone,
                "company_name": customer.company_name,
                "billing_address": customer.billing_address,
                "gstin": customer.gstin,
            }
            if customer
            else None
        ),
    }


@router.patch("/profile")
async def update_profile(
    data: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    customer = await UserRepository(session).get_customer_by_user_id(current_user.id)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer profile not found")
    updates = data.model_dump(exclude_unset=True)
    for field, val in updates.items():
        setattr(customer, field, val)
    session.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="customer.profile_updated",
            entity_type="customer",
            entity_id=str(customer.id),
            details=updates,
        )
    )
    await session.commit()
    return {
        "id": str(customer.id),
        "name": customer.name,
        "phone": customer.phone,
        "company_name": customer.company_name,
        "billing_address": customer.billing_address,
        "gstin": customer.gstin,
    }


@router.post("/change-password")
async def change_password(
    data: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    if settings.reserved_account(current_user.email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Shared demo account passwords cannot be modified.",
        )
    if not verify_password(data.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.hashed_password = hash_password(data.new_password)
    current_user.password_changed_at = datetime.now(timezone.utc)
    session.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="user.password_changed",
            entity_type="user",
            entity_id=str(current_user.id),
        )
    )
    await session.commit()
    return {"message": "Password updated successfully"}


@router.post("/forgot-password")
async def forgot_password(
    data: ForgotPasswordRequest,
    request: Request,
    session: AsyncSession = Depends(get_db),
):
    """Issue a one-time hashed password reset token without revealing whether the email exists."""
    _check_rate_limit(request, "forgot_password", max_requests=5, window_sec=60)
    user = await UserRepository(session).get_by_email(data.email.lower())
    if user and user.is_active and not settings.reserved_account(user.email):
        raw_token = secrets.token_urlsafe(32)
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)
        session.add(
            AuthToken(
                user_id=user.id,
                token_hash=_hash_token(raw_token),
                purpose="reset_password",
                expires_at=expires_at,
            )
        )
        await NotificationService(session).commit_auth_email(
            recipient_email=user.email,
            subject="BillWise Password Reset Request",
            event_type="auth.password_reset",
            details={"reset_token": raw_token, "expires_minutes": 30},
        )
    return {
        "message": "If an active account matches that email, a password reset token has been dispatched."
    }


@router.post("/reset-password")
async def reset_password(
    data: ResetPasswordRequest,
    session: AsyncSession = Depends(get_db),
):
    """Consume a valid, unexpired reset token once and update the user's password."""
    now = datetime.now(timezone.utc)
    token_hash = _hash_token(data.token)
    auth_token = (
        await session.execute(
            select(AuthToken).with_for_update().where(
                AuthToken.token_hash == token_hash,
                AuthToken.purpose == "reset_password",
            )
        )
    ).scalar_one_or_none()
    if (
        not auth_token
        or auth_token.consumed_at is not None
        or auth_token.expires_at <= datetime.now(timezone.utc)
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    user = await session.get(User, auth_token.user_id)
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account is unavailable.")
    if settings.reserved_account(user.email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Shared demo account passwords cannot be modified.",
        )

    user.hashed_password = hash_password(data.new_password)
    user.password_changed_at = now
    auth_token.consumed_at = now
    session.add(
        AuditLog(
            actor_user_id=user.id,
            action="user.password_reset_completed",
            entity_type="user",
            entity_id=str(user.id),
        )
    )
    await session.commit()
    return {"message": "Password has been reset successfully."}


@router.post("/resend-verification")
async def resend_verification(
    request: Request,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db),
):
    _check_rate_limit(request, "resend_verify", max_requests=5, window_sec=60)
    raw_token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=24)
    session.add(
        AuthToken(
            user_id=current_user.id,
            token_hash=_hash_token(raw_token),
            purpose="verify_email",
            expires_at=expires_at,
        )
    )
    await NotificationService(session).commit_auth_email(
        recipient_email=current_user.email,
        subject="Verify your BillWise Email",
        event_type="auth.email_verification",
        details={"verification_token": raw_token, "expires_hours": 24},
    )
    return {"message": "Verification email dispatched."}


@router.post("/verify-email")
async def verify_email(
    data: VerifyEmailRequest,
    session: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    token_hash = _hash_token(data.token)
    auth_token = (
        await session.execute(
            select(AuthToken).with_for_update().where(
                AuthToken.token_hash == token_hash,
                AuthToken.purpose == "verify_email",
            )
        )
    ).scalar_one_or_none()
    if (
        not auth_token
        or auth_token.consumed_at is not None
        or auth_token.expires_at <= datetime.now(timezone.utc)
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification token.",
        )

    auth_token.consumed_at = now
    session.add(
        AuditLog(
            actor_user_id=auth_token.user_id,
            action="user.email_verified",
            entity_type="user",
            entity_id=str(auth_token.user_id),
        )
    )
    await session.commit()
    return {"message": "Email verified successfully."}


@router.get("/admin-only")
async def admin_only_endpoint(admin: User = Depends(require_admin)):
    return {"message": f"Welcome Admin {admin.email}"}


@router.post("/test-charge")
async def test_charge_endpoint(
    session: AsyncSession = Depends(get_db),
    idem_key: IdempotencyKey = Depends(IdempotentRequest(required=True)),
):
    idem_key.response_status = 200
    idem_key.response_body = {"status": "paid", "amount_paise": 149900}
    await session.commit()
    return idem_key.response_body
