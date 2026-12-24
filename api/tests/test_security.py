import re
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from argon2 import PasswordHasher
from fastapi import Request
from sqlalchemy import select

from app.config import settings
from app.limits import RateLimiter
from app.main import app
from app.models import AdminSession
from app.security import client_ip
from tests.conftest import NOW, PASSWORD

LOGIN = "/api/admin/login"


def admin_routes():
    """From the API description, so routes added later are covered too."""
    for path, methods in app.openapi()["paths"].items():
        if path.startswith("/api/admin") and path != LOGIN:
            for method in methods:
                yield method.upper(), re.sub(r"\{\w+\}", "1", path)


def test_every_admin_route_needs_login(client):
    routes = list(admin_routes())
    assert ("GET", "/api/admin/session") in routes
    for method, path in routes:
        response = client.request(method, path)
        assert response.status_code == 401, (method, path)
        assert response.json()["detail"] == {"code": "login_required"}


def test_login_sets_safe_cookie(client):
    response = client.post(LOGIN, json={"password": PASSWORD})
    assert response.status_code == 204
    cookie = response.headers["set-cookie"]
    assert cookie.startswith("kf_admin=")
    for part in ("HttpOnly", "Secure", "SameSite=lax", "Path=/", "Max-Age=2592000"):
        assert part in cookie
    assert client.get("/api/admin/session").status_code == 204


def test_token_is_not_stored_in_plain_text(admin, session):
    assert session.scalar(select(AdminSession)).token_hash != admin.cookies["kf_admin"]


def test_wrong_password(client):
    response = client.post(LOGIN, json={"password": "wrong"})
    assert response.status_code == 401
    assert response.json()["detail"] == {"code": "wrong_password"}
    assert "set-cookie" not in response.headers


@pytest.mark.parametrize("password", ["", PASSWORD])
def test_no_password_configured(client, monkeypatch, password):
    monkeypatch.setattr(settings, "admin_password_hash", "")
    response = client.post(LOGIN, json={"password": password})
    assert response.status_code == 503
    assert response.json()["detail"] == {"code": "not_configured"}


def test_sixth_wrong_try_is_blocked(client):
    def attempt(password, ip="1.1.1.1"):
        return client.post(LOGIN, json={"password": password}, headers={"X-Real-IP": ip})

    assert [attempt("wrong").status_code for _ in range(5)] == [401] * 5
    blocked = attempt(PASSWORD)
    assert blocked.status_code == 429
    assert blocked.json()["detail"] == {"code": "too_many"}
    assert attempt(PASSWORD, ip="2.2.2.2").status_code == 204


def test_successful_login_resets_the_count(client):
    for _ in range(2):
        for _ in range(4):
            assert client.post(LOGIN, json={"password": "wrong"}).status_code == 401
        assert client.post(LOGIN, json={"password": PASSWORD}).status_code == 204


def test_limiter_holds_under_parallel_tries():
    limiter = RateLimiter(5, 60)
    with ThreadPoolExecutor(20) as pool:
        assert sum(pool.map(lambda _: limiter.hit("x"), range(200))) == 5


def test_expired_session(admin, session):
    session.scalar(select(AdminSession)).expires_at = NOW - timedelta(seconds=1)
    session.commit()
    assert admin.get("/api/admin/session").status_code == 401


def test_changing_the_password_ends_sessions(admin, monkeypatch):
    monkeypatch.setattr(
        settings,
        "admin_password_hash",
        PasswordHasher(time_cost=1, memory_cost=8, parallelism=1).hash("new"),
    )
    assert admin.get("/api/admin/session").status_code == 401


def test_logout_ends_session_on_server(admin):
    token = admin.cookies["kf_admin"]
    assert admin.post("/api/admin/logout").status_code == 204
    assert "kf_admin" not in admin.cookies
    admin.cookies.set("kf_admin", token)
    assert admin.get("/api/admin/session").status_code == 401


def test_admin_answers_are_not_cached(admin, client):
    assert admin.get("/api/admin/session").headers["cache-control"] == "no-store"
    assert client.get("/api/admin/session").headers["cache-control"] == "no-store"


def test_many_addresses_share_an_overall_limit(client):
    codes = [
        client.post(
            LOGIN, json={"password": "wrong"}, headers={"X-Real-IP": f"10.0.{i}.1"}
        ).status_code
        for i in range(101)
    ]
    assert codes == [401] * 100 + [429]


@pytest.mark.parametrize(
    "header, expected",
    [
        ("203.0.113.7", "203.0.113.7"),
        ("2001:db8:1:2:aaaa::1", "2001:db8:1:2::/64"),
        ("2001:db8:1:2:bbbb::9", "2001:db8:1:2::/64"),
        ("::ffff:203.0.113.7", "203.0.113.7"),
        ("not an address", "unknown"),
    ],
)
def test_address_used_for_limits(header, expected):
    request = Request({"type": "http", "headers": [(b"x-real-ip", header.encode())]})
    assert client_ip(request) == expected
