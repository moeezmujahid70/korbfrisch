"""Contact details and halal information. The shop only shows what is filled in."""

import re
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import AfterValidator, BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.db import get_session
from app.images import Storage, delete_photo, get_storage, save_photo
from app.models import Settings
from app.orders import Blankable, OptionalText, PhoneNumber

router = APIRouter(prefix="/info")
DbSession = Annotated[Session, Depends(get_session)]
PhotoStorage = Annotated[Storage, Depends(get_storage)]


def _telegram_name(typed: str) -> str:
    """People copy the name in different forms: @name, t.me/name or the full link."""
    name = re.sub(r"^(https?://)?(www\.)?t\.me/|^@", "", typed.strip()).removesuffix("/")
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{4,31}", name):
        raise ValueError("not a Telegram name")
    return name


TelegramName = Annotated[str, AfterValidator(_telegram_name)]


class InfoIn(BaseModel):
    phone: Annotated[PhoneNumber | None, Blankable]
    email: Annotated[EmailStr | None, Blankable]
    telegram: Annotated[TelegramName | None, Blankable] = None
    halal_de: OptionalText(2000)
    halal_en: OptionalText(2000)
    halal_valid_until: Annotated[date | None, Blankable]


class AdminInfoOut(BaseModel):
    phone: str | None
    email: str | None
    telegram: str | None
    halal_de: str | None
    halal_en: str | None
    halal_valid_until: date | None
    certificate_key: str | None


def to_out(shop: Settings) -> AdminInfoOut:
    return AdminInfoOut(
        phone=shop.contact_phone,
        email=shop.contact_email,
        telegram=shop.contact_telegram,
        halal_de=shop.halal_de,
        halal_en=shop.halal_en,
        halal_valid_until=shop.halal_valid_until,
        certificate_key=shop.halal_certificate_key,
    )


@router.get("")
def get_info(session: DbSession) -> AdminInfoOut:
    return to_out(session.get_one(Settings, 1))


@router.put("")
def change_info(data: InfoIn, session: DbSession) -> AdminInfoOut:
    if (data.halal_de is None) != (data.halal_en is None):
        raise HTTPException(422, {"code": "both_languages"})
    shop = session.get_one(Settings, 1, with_for_update=True)
    shop.contact_phone = data.phone
    shop.contact_email = data.email
    shop.contact_telegram = data.telegram
    shop.halal_de = data.halal_de
    shop.halal_en = data.halal_en
    shop.halal_valid_until = data.halal_valid_until
    session.commit()
    return to_out(shop)


def replace_certificate(session: Session, storage: Storage, key: str | None) -> AdminInfoOut:
    shop = session.get_one(Settings, 1, with_for_update=True)
    old, shop.halal_certificate_key = shop.halal_certificate_key, key
    session.commit()
    if old:
        delete_photo(storage, old)
    return to_out(shop)


@router.put("/certificate")
def upload_certificate(
    photo: UploadFile, session: DbSession, storage: PhotoStorage
) -> AdminInfoOut:
    return replace_certificate(session, storage, save_photo(storage, photo))


@router.delete("/certificate")
def remove_certificate(session: DbSession, storage: PhotoStorage) -> AdminInfoOut:
    return replace_certificate(session, storage, None)
