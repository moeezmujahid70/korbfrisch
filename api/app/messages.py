"""The contact form."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import AfterValidator, BaseModel, EmailStr, TypeAdapter
from sqlalchemy.orm import Session

from app.db import get_session
from app.limits import message_limiter
from app.models import Message
from app.notifications import add_alerts
from app.orders import PhoneNumber, RequiredText
from app.security import client_ip

router = APIRouter(prefix="/api")

_email = TypeAdapter(EmailStr)
_phone = TypeAdapter(PhoneNumber)


def _phone_or_email(contact: str) -> str:
    return (_email if "@" in contact else _phone).validate_python(contact)


class MessageIn(BaseModel):
    name: RequiredText(100)
    contact: Annotated[RequiredText(200), AfterValidator(_phone_or_email)]
    text: RequiredText(2000)
    locale: Literal["de", "en"]
    website: str = ""  # hidden field that only bots fill in


@router.post("/messages", status_code=204)
def send_message(
    data: MessageIn, request: Request, session: Annotated[Session, Depends(get_session)]
) -> None:
    if data.website:
        raise HTTPException(400, {"code": "invalid"})
    if not message_limiter.hit(client_ip(request)):
        raise HTTPException(429, {"code": "too_many"})
    message = Message(**data.model_dump(exclude={"website"}))
    add_alerts(message)
    session.add(message)
    session.commit()
