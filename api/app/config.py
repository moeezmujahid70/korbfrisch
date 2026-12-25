from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Config(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore",
        str_strip_whitespace=True,
        hide_input_in_errors=True,  # keeps keys and passwords out of the log
    )

    database_url: str
    whatsapp_number: str = Field(default="", pattern=r"^\d*$")
    admin_password_hash: str = ""
    cookie_secure: bool = True
    # Product photos go to this bucket, or to upload_dir while no bucket is set.
    photo_bucket: str = ""
    photo_bucket_endpoint: str = ""
    photo_bucket_region: str = "auto"
    photo_bucket_key_id: str = ""
    photo_bucket_secret: str = ""
    photo_bucket_url_style: Literal["auto", "path", "virtual"] = "auto"
    upload_dir: str = "uploads"
    # Alerts are off until these are set. The names are unusual on purpose: many machines
    # already have EMAIL_FROM and similar for something else.
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""
    shop_email_key: str = ""
    shop_email_from: str = ""
    shop_email_url: str = "https://api.brevo.com/v3/smtp/email"  # tests use their own
    shop_alert_email: str = ""
    shop_url: str = ""  # public address of the website, for links
    alert_language: Literal["de", "en"] = "en"
    send_alerts: bool = True

    @field_validator("shop_url")
    @classmethod
    def full_address(cls, url: str) -> str:
        if url and not url.startswith(("https://", "http://")):
            raise ValueError("SHOP_URL must start with https://")
        return url.rstrip("/")

    @field_validator("alert_language", mode="before")
    @classmethod
    def language(cls, value: str) -> str:
        return value.strip().lower() or "en"

    @field_validator("database_url")
    @classmethod
    def use_psycopg(cls, url: str) -> str:
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url.removeprefix(prefix)
        return url

    @model_validator(mode="after")
    def bucket_is_complete(self) -> Config:
        """Without this, boto3 would quietly use whatever AWS keys the machine has."""
        needed = (self.photo_bucket_endpoint, self.photo_bucket_key_id, self.photo_bucket_secret)
        if self.photo_bucket and not all(needed):
            raise ValueError("PHOTO_BUCKET also needs its endpoint, key id and secret")
        return self

    @model_validator(mode="after")
    def alerts_are_complete(self) -> Config:
        if bool(self.telegram_bot_token) != bool(self.telegram_chat_id):
            raise ValueError("Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID together")
        if bool(self.shop_email_key) != bool(self.shop_email_from):
            raise ValueError("Set SHOP_EMAIL_KEY and SHOP_EMAIL_FROM together")
        if self.shop_alert_email and not self.shop_email_key:
            raise ValueError("SHOP_ALERT_EMAIL also needs SHOP_EMAIL_KEY and SHOP_EMAIL_FROM")
        if (self.telegram_bot_token or self.shop_email_key) and not self.shop_url:
            raise ValueError("Alerts contain links and need SHOP_URL")
        return self


settings = Config()
