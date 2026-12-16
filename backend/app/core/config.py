from pathlib import Path
from pydantic import AliasChoices, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

ENV_FILE = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    """All configuration comes from environment variables / the root .env file."""

    database_url: str = "postgresql+asyncpg://billwise:billwise@localhost:5432/billwise"
    app_env: str = "development"

    # JWT Configuration
    jwt_secret_key: str = Field(
        default="billwise-dev-super-secret-key-change-in-production-min32chars",
        validation_alias=AliasChoices("JWT_SECRET_KEY", "SECRET_KEY"),
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7

    # Payment Gateway (Razorpay)
    razorpay_key_id: str = "rzp_test_placeholder"
    razorpay_key_secret: str = "rzp_test_secret_placeholder"
    razorpay_webhook_secret: str = ""
    fake_gateway_mode: bool = True
    demo_mode: bool = False
    frontend_url: str = "http://localhost:5173"
    demo_admin_password: str = Field(default="", repr=False)
    demo_staff_password: str = Field(default="", repr=False)
    demo_customer_password: str = Field(default="", repr=False)
    demo_emails: str = "customer@billwise.com,staff@billwise.com,admin@billwise.com"

    @property
    def demo_email_set(self) -> set[str]:
        return set(self.portal_passwords) | {e.strip().lower() for e in self.demo_emails.split(",") if e.strip()}

    @property
    def public_demo(self) -> bool:
        return self.demo_mode and self.app_env.lower() == "production"

    @property
    def local_quick_login(self) -> bool:
        """Development-only passwordless quick login; never active in production or test."""
        return self.app_env.lower() == "development" and not self.demo_mode

    @property
    def smtp_allowed(self) -> bool:
        return bool(self.smtp_host) and not self.public_demo and (
            not self.demo_mode or self.smtp_host in {"mailpit", "localhost", "127.0.0.1"}
        )

    def reserved_account(self, email: str) -> bool:
        return email.lower() in self.demo_email_set or email.lower().endswith(".example")

    def account_allowed(self, email: str) -> bool:
        low = email.lower()
        if self.app_env.lower() != "production":
            return True
        if self.public_demo:
            if low in self.portal_passwords:
                return len(self.portal_passwords.get(low, "")) >= 16
            # Fictional .example fixture accounts cannot log in; self-registered visitors can
            return not low.endswith(".example")
        return not self.reserved_account(low)

    @property
    def portal_passwords(self) -> dict[str, str]:
        return {
            "admin@billwise.com": self.demo_admin_password,
            "staff@billwise.com": self.demo_staff_password,
            "customer@billwise.com": self.demo_customer_password,
        }

    # Seller / Business Details (for Invoices & PDFs)
    company_name: str = "BillWise Cloud Technologies"
    company_gstin: str = "29ABCDE1234F1Z5"
    company_address: str = "Bengaluru, Karnataka, India"
    support_email: str = "support@billwise.com"

    # SMTP Email Delivery (leave smtp_host blank in dev to keep mocked mode)
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = "noreply@billwise.com"
    smtp_use_tls: bool = True

    # CORS (comma-separated origins for production frontend URLs)
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"

    @field_validator("app_env")
    @classmethod
    def validate_environment(cls, value: str) -> str:
        value = value.strip().lower()
        if value not in {"development", "test", "production"}:
            raise ValueError("Expected development, test or production")
        return value

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, v: str) -> str:
        if isinstance(v, str):
            if v.startswith("postgres://"):
                v = v.replace("postgres://", "postgresql+asyncpg://", 1)
            elif v.startswith("postgresql://"):
                v = v.replace("postgresql://", "postgresql+asyncpg://", 1)
            # asyncpg uses `ssl=require` instead of libpq `sslmode=require` / `channel_binding`
            if "postgresql+asyncpg://" in v and ("sslmode=" in v or "channel_binding=" in v):
                from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse
                parsed = urlparse(v)
                params = []
                for k, val in parse_qsl(parsed.query, keep_blank_values=True):
                    if k == "sslmode":
                        if val in ("require", "verify-ca", "verify-full"):
                            params.append(("ssl", "require"))
                    elif k == "channel_binding":
                        continue
                    else:
                        params.append((k, val))
                v = urlunparse(parsed._replace(query=urlencode(params)))
        return v

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.app_env.lower() == "production":
            if self.public_demo and make_url(self.database_url).database != "billwise_demo":
                raise ValueError("Public demo requires the isolated billwise_demo database")
            if self.public_demo and not self.fake_gateway_mode:
                raise ValueError("Public demos must use fake payments")
            if self.smtp_allowed and not self.frontend_url.startswith("https://"):
                raise ValueError("Production email requires an HTTPS FRONTEND_URL")
            insecure_jwt = (
                "billwise-dev-super-secret-key",
                "changeme",
                "dev-secret",
                "ci-test-",
            )
            if len(self.jwt_secret_key) < 32 or any(p in self.jwt_secret_key for p in insecure_jwt):
                raise ValueError("Production requires a strong JWT_SECRET_KEY (min 32 chars, non-default).")
            if "billwise:billwise@localhost" in self.database_url:
                raise ValueError("Production requires a non-default DATABASE_URL.")
            if not self.fake_gateway_mode and (
                not all((self.razorpay_key_id, self.razorpay_key_secret, self.razorpay_webhook_secret))
                or "placeholder" in self.razorpay_key_id
                or "placeholder" in self.razorpay_key_secret
                or len(self.razorpay_webhook_secret) < 16
                or self.razorpay_webhook_secret.startswith("billwise_webhook_")
            ):
                raise ValueError("Production live gateway mode requires real Razorpay credentials and webhook secret.")
        return self

    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore", hide_input_in_errors=True)


settings = Settings()
