from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_admin
from app.core.database import get_db
from app.core.idempotency import IdempotentRequest
from app.core.security import hash_password, verify_password
from app.models import User
from app.models.system import AuditLog, IdempotencyKey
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

router = APIRouter(prefix="/api/auth", tags=["auth"])


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=6)


class UpdateProfileRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=255)
    phone: str | None = None
    company_name: str | None = None
    billing_address: str | None = None
    gstin: str | None = None


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(data: UserRegisterRequest, session: AsyncSession = Depends(get_db)):
    service = AuthService(session)
    try:
        user = await service.register(data)
        return user
    except EmailAlreadyExistsError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/login", response_model=TokenResponse)
async def login(data: UserLoginRequest, session: AsyncSession = Depends(get_db)):
    service = AuthService(session)
    try:
        user = await service.authenticate(data.email, data.password)
        return service.create_tokens(user)
    except InvalidCredentialsError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(e))


@router.post("/refresh")
async def refresh_token(data: TokenRefreshRequest, session: AsyncSession = Depends(get_db)):
    service = AuthService(session)
    try:
        new_access = service.refresh_access_token(data.refresh_token)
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
    if not verify_password(data.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.hashed_password = hash_password(data.new_password)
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
