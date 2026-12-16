import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings

from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models import Customer, User
from app.models.enums import UserRole
from app.models.system import AuthToken
from app.repositories.user_repository import UserRepository
from app.schemas.auth import TokenResponse, UserRegisterRequest
from app.services.notification_service import NotificationService


class AuthError(Exception):
    """Base exception for authentication failures."""
    pass


class EmailAlreadyExistsError(AuthError):
    pass


class InvalidCredentialsError(AuthError):
    pass


class InvalidTokenError(AuthError):
    pass


class AuthService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.users = UserRepository(session)

    async def register(self, data: UserRegisterRequest) -> User:
        """Register a new customer user and initialize their customer profile."""
        if settings.reserved_account(data.email):
            raise EmailAlreadyExistsError("Please use a non-reserved email address.")
        existing = await self.users.get_by_email(data.email)
        if existing or settings.reserved_account(data.email):
            raise EmailAlreadyExistsError("A user with this email already exists.")

        # 1. Create the user with hashed password
        hashed = hash_password(data.password)
        user = User(
            email=data.email,
            hashed_password=hashed,
            role=UserRole.CUSTOMER,
        )
        await self.users.add(user)

        # 2. Automatically create the associated customer billing profile
        customer = Customer(
            user_id=user.id,
            name=data.name,
        )
        await self.users.add_customer(customer)

        await NotificationService(self.session).log_and_dispatch(
            recipient_email=user.email,
            subject="Welcome to BillWise!",
            event_type="user.registered",
            details={"name": data.name},
        )

        # Issue one-time email verification token so newly registered users receive it automatically
        raw_verify_token = secrets.token_urlsafe(32)
        self.session.add(
            AuthToken(
                user_id=user.id,
                token_hash=hashlib.sha256(raw_verify_token.encode("utf-8")).hexdigest(),
                purpose="verify_email",
                expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
            )
        )
        await NotificationService(self.session).commit_auth_email(
            recipient_email=user.email,
            subject="Verify your BillWise email address",
            event_type="auth.email_verification",
            details={"verification_token": raw_verify_token, "expires_hours": 24},
        )
        return user

    async def authenticate(self, email: str, password: str) -> User:
        """Verify user credentials and return the user."""
        user = await self.users.get_by_email(email)
        if not user or not user.is_active or not settings.account_allowed(user.email):
            raise InvalidCredentialsError("Invalid email or password.")
        low = user.email.lower()
        if settings.public_demo:
            if low in settings.portal_passwords:
                configured = settings.portal_passwords[low]
                if len(configured) < 16 or not secrets.compare_digest(password.encode(), configured.encode()):
                    raise InvalidCredentialsError("Invalid email or password.")
            elif user.role != UserRole.CUSTOMER:
                raise InvalidCredentialsError("Invalid email or password.")
        if not verify_password(password, user.hashed_password):
            raise InvalidCredentialsError("Invalid email or password.")
        return user

    def create_tokens(self, user: User, *, is_demo_session: bool = False) -> TokenResponse:
        """Generate access and refresh tokens for a user."""
        payload = {"sub": str(user.id), "role": user.role.value}
        if is_demo_session:
            payload["demo"] = True
        return TokenResponse(
            access_token=create_access_token(payload),
            refresh_token=create_refresh_token(payload),
        )

    async def refresh_access_token(self, refresh_token: str) -> str:
        """Validate a refresh token and return a new access token."""
        try:
            payload = decode_token(refresh_token)
        except jwt.PyJWTError:
            raise InvalidTokenError("Invalid or expired refresh token.")

        if payload.get("type") != "refresh":
            raise InvalidTokenError("Token is not a refresh token.")

        user = await self.users.get_by_id(UUID(payload["sub"]))
        if not user or not user.is_active or not settings.account_allowed(user.email):
            raise InvalidTokenError("Account unavailable.")
        if user.password_changed_at and payload.get("iat", 0) < user.password_changed_at.timestamp():
            raise InvalidTokenError("Session invalidated. Please sign in again.")
        new_payload = {"sub": str(user.id), "role": user.role.value}
        if payload.get("demo"):
            new_payload["demo"] = True
        return create_access_token(new_payload)