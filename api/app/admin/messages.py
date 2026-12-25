"""Inbox for the contact form."""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.catalogue import FromRow
from app.db import get_session
from app.models import Message
from app.orders import Id

router = APIRouter(prefix="/messages")
DbSession = Annotated[Session, Depends(get_session)]


class MessageOut(FromRow):
    id: int
    name: str
    contact: str
    text: str
    locale: str
    done: bool
    created_at: datetime


class DoneIn(BaseModel):
    done: bool


def find(session: Session, message_id: int) -> Message:
    message = session.get(Message, message_id)
    if message is None:
        raise HTTPException(404, {"code": "not_found"})
    return message


@router.get("")
def list_messages(session: DbSession) -> list[MessageOut]:
    """Open ones first. Old ones are meant to be deleted, so there are no pages."""
    rows = session.scalars(select(Message).order_by(Message.done, Message.id.desc()).limit(200))
    return [MessageOut.model_validate(row) for row in rows]


@router.patch("/{message_id}")
def change_done(message_id: Id, data: DoneIn, session: DbSession) -> MessageOut:
    message = find(session, message_id)
    message.done = data.done
    session.commit()
    return MessageOut.model_validate(message)


@router.delete("/{message_id}", status_code=204)
def delete_message(message_id: Id, session: DbSession) -> None:
    session.delete(find(session, message_id))
    session.commit()
