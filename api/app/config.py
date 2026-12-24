from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Config(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    whatsapp_number: str = Field(default="", pattern=r"^\d*$")
    demo_mode: bool = True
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


settings = Config()
