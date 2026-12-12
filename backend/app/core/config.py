from pathlib import Path
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    """All configuration comes from environment variables / the root .env file."""

    database_url: str = "postgresql+asyncpg://billwise:billwise@localhost:5432/billwise"
    app_env: str = "development"

    # JWT Configuration
    jwt_secret_key: str = "billwise-dev-super-secret-key-change-in-production-min32chars"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7

    # Payment Gateway (Razorpay)
    razorpay_key_id: str = "rzp_test_placeholder"
    razorpay_key_secret: str = "rzp_test_secret_placeholder"
    razorpay_webhook_secret: str = "billwise_webhook_secret_key_12345"
    fake_gateway_mode: bool = True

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

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, v: str) -> str:
        if isinstance(v, str):
            if v.startswith("postgres://"):
                return v.replace("postgres://", "postgresql+asyncpg://", 1)
            if v.startswith("postgresql://"):
                return v.replace("postgresql://", "postgresql+asyncpg://", 1)
        return v

    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")


settings = Settings()
