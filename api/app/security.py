"""One shared admin password and login sessions."""

import hashlib
import secrets
from datetime import datetime, timedelta
from ipaddress import IPv6Address, ip_address, ip_network
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_session
from app.delivery import get_now
from app.limits import all_logins_limiter, login_limiter
from app.models import AdminSession

COOKIE = "kf_admin"
SESSION_LENGTH = timedelta(days=30)
MIN_PASSWORD_LENGTH = 12

login_router = APIRouter(prefix="/api/admin")
session_router = APIRouter()

hasher = PasswordHasher()


def _sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def password_mark() -> str:
    """Changes with the password, which ends all older sessions."""
    return _sha256(settings.admin_password_hash)


def client_ip(request: Request) -> str:
    """The key for rate limits. The hosting proxy sets X-Real-IP; the API has no public address."""
    value = request.headers.get("x-real-ip") or (request.client.host if request.client else "")
    try:
        address = ip_address(value)
    except ValueError:
        return "unknown"
    if isinstance(address, IPv6Address):
        if address.ipv4_mapped:
            return str(address.ipv4_mapped)
        # One household usually controls a whole /64.
        return str(ip_network((address, 64), strict=False))
    return str(address)


def require_admin(
    request: Request,
    session: Annotated[Session, Depends(get_session)],
    now: Annotated[datetime, Depends(get_now)],
) -> AdminSession:
    token = request.cookies.get(COOKIE)
    if token and settings.admin_password_hash:
        found = session.scalar(
            select(AdminSession).where(
                AdminSession.token_hash == _sha256(token),
                AdminSession.password_mark == password_mark(),
                AdminSession.expires_at > now,
            )
        )
        if found:
            return found
    raise HTTPException(401, {"code": "login_required"})


class LoginIn(BaseModel):
    password: Annotated[str, Field(max_length=200)]


@login_router.post("/login", status_code=204)
def login(
    data: LoginIn,
    request: Request,
    response: Response,
    session: Annotated[Session, Depends(get_session)],
    now: Annotated[datetime, Depends(get_now)],
) -> None:
    if not settings.admin_password_hash:
        raise HTTPException(503, {"code": "not_configured"})
    ip = client_ip(request)
    if not (login_limiter.hit(ip) and all_logins_limiter.hit("all")):
        raise HTTPException(429, {"code": "too_many"})
    try:
        hasher.verify(settings.admin_password_hash, data.password)
    except InvalidHashError:
        raise HTTPException(503, {"code": "not_configured"}) from None
    except VerificationError:
        raise HTTPException(401, {"code": "wrong_password"}) from None
    login_limiter.forget(ip)

    token = secrets.token_urlsafe(32)
    session.execute(delete(AdminSession).where(AdminSession.expires_at <= now))
    session.add(
        AdminSession(
            token_hash=_sha256(token),
            password_mark=password_mark(),
            expires_at=now + SESSION_LENGTH,
        )
    )
    session.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=int(SESSION_LENGTH.total_seconds()),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )


@session_router.get("/session", status_code=204)
def check_session() -> None:
    """Answers 204 when logged in. The router checks the login."""


@session_router.post("/logout", status_code=204)
def logout(
    response: Response,
    session: Annotated[Session, Depends(get_session)],
    current: Annotated[AdminSession, Depends(require_admin)],
) -> None:
    session.delete(current)
    session.commit()
    response.delete_cookie(COOKIE, httponly=True, secure=settings.cookie_secure, samesite="lax")


def _ask_for_password() -> None:
    from getpass import getpass

    password = getpass("New admin password: ")
    if len(password) < MIN_PASSWORD_LENGTH:
        raise SystemExit(f"Use at least {MIN_PASSWORD_LENGTH} characters.")
    if getpass("Repeat it: ") != password:
        raise SystemExit("The passwords do not match.")
    print("\nSet this as ADMIN_PASSWORD_HASH:\n")
    print(hasher.hash(password))


if __name__ == "__main__":
    _ask_for_password()
