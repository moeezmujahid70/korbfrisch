"""The launch checklist, opening and closing the shop, and the legal pages."""

from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, StringConstraints
from sqlalchemy.orm import Session

from app.db import get_session
from app.delivery import get_now
from app.launch import (
    CHECKS,
    LEGAL_KINDS,
    get_points,
    missing_details,
    published,
    visible_products,
)
from app.legal_drafts import DRAFTS
from app.models import STORABLE, LegalPage, Settings
from app.orders import refuse

router = APIRouter()

DbSession = Annotated[Session, Depends(get_session)]
Now = Annotated[datetime, Depends(get_now)]


class ProductGaps(BaseModel):
    id: int
    name_de: str
    name_en: str
    missing: list[str]


class Launch(BaseModel):
    open: bool
    opened_at: datetime | None
    points: dict[str, bool]
    checks: dict[str, bool]
    products: list[ProductGaps]  # visible products with missing details
    legal: dict[str, bool]


class CheckIn(BaseModel):
    done: bool


LegalText = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=50_000, pattern=STORABLE)
]


class LegalIn(BaseModel):
    text_de: LegalText
    text_en: LegalText
    published: bool


class LegalPageOut(LegalIn):
    draft_de: str
    draft_en: str


def to_out(session: Session, shop: Settings, now: datetime) -> Launch:
    public = published(session)
    return Launch(
        open=shop.opened_at is not None,
        opened_at=shop.opened_at,
        points=get_points(session, shop, now),
        checks={key: key in shop.launch_checks for key in CHECKS},
        products=[
            ProductGaps(id=p.id, name_de=p.name_de, name_en=p.name_en, missing=missing)
            for p in visible_products(session)
            if (missing := missing_details(p))
        ],
        legal={kind: kind in public for kind in LEGAL_KINDS},
    )


def lock_shop(session: Session) -> Settings:
    return session.get_one(Settings, 1, with_for_update=True)


@router.get("/launch")
def get_launch(session: DbSession, now: Now) -> Launch:
    return to_out(session, session.get_one(Settings, 1), now)


@router.put("/launch/checks/{key}")
def set_check(key: str, data: CheckIn, session: DbSession, now: Now) -> Launch:
    if key not in CHECKS:
        raise HTTPException(404, {"code": "not_found"})
    shop = lock_shop(session)
    done = set(shop.launch_checks) - {key} | ({key} if data.done else set())
    shop.launch_checks = [check for check in CHECKS if check in done]
    session.commit()
    return to_out(session, shop, now)


@router.post("/launch/open")
def open_shop(session: DbSession, now: Now) -> Launch:
    shop = lock_shop(session)
    if shop.opened_at is None:
        ready = all(get_points(session, shop, now).values())
        if not ready or set(shop.launch_checks) < set(CHECKS):
            raise refuse("not_ready")
        shop.opened_at = now
        session.commit()
    return to_out(session, shop, now)


@router.post("/launch/close")
def close_shop(session: DbSession, now: Now) -> Launch:
    """Back to the demo. Saved orders stay as they are."""
    shop = lock_shop(session)
    shop.opened_at = None
    session.commit()
    return to_out(session, shop, now)


def check_kind(kind: str) -> str:
    if kind not in LEGAL_KINDS:
        raise HTTPException(404, {"code": "not_found"})
    return kind


Kind = Annotated[str, Depends(check_kind)]


def legal_out(kind: str, page: LegalPage | None) -> LegalPageOut:
    draft_de, draft_en = DRAFTS[kind]
    return LegalPageOut(
        text_de=page.text_de if page else "",
        text_en=page.text_en if page else "",
        published=page is not None and page.published,
        draft_de=draft_de,
        draft_en=draft_en,
    )


@router.get("/legal/{kind}")
def get_legal(kind: Kind, session: DbSession) -> LegalPageOut:
    return legal_out(kind, session.get(LegalPage, kind))


@router.put("/legal/{kind}")
def save_legal(kind: Kind, data: LegalIn, session: DbSession) -> LegalPageOut:
    shop = lock_shop(session)
    if data.published:
        if not (data.text_de and data.text_en):
            raise refuse("both_languages")
        if any(mark in text for text in (data.text_de, data.text_en) for mark in ("[[", "]]")):
            raise refuse("placeholders")
    elif shop.opened_at is not None:
        raise refuse("shop_open")
    page = session.get(LegalPage, kind)
    if page is None:
        page = LegalPage(kind=kind)
        session.add(page)
    page.text_de, page.text_en, page.published = data.text_de, data.text_en, data.published
    session.commit()
    return legal_out(kind, page)
