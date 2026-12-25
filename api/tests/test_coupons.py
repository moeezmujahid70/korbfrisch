from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime
from threading import Barrier
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from sqlalchemy import event, select

from app import coupons
from app.delivery import get_now
from app.limits import coupon_limiter
from app.main import app
from app.models import Coupon, Order, Settings

# valid_order: goods €34.76, delivery €2.00, total €36.76.
GOODS, FEE, TOTAL = 3476, 200, 3676


@pytest.fixture
def make_coupon(session, shop):
    def make(code="WELCOME10", kind="percent", value=10, **fields):
        fields = {
            "starts_on": date(2027, 1, 1),
            "ends_on": date(2027, 1, 31),
            "max_uses_per_phone": 1,
            **fields,
        }
        coupon = Coupon(code=code, key=coupons.normalise(code), kind=kind, value=value, **fields)
        session.add(coupon)
        session.commit()
        return coupon

    return make


@pytest.fixture
def send(client, valid_order):
    def send(discount=0, coupon="WELCOME10", total=TOTAL, **fields):
        body = valid_order(coupon=coupon, expected_total_cents=total - discount, **fields)
        return client.post("/api/orders", json=body)

    return send


def reason(response):
    assert response.status_code == 409, response.text
    detail = response.json()["detail"]
    assert (detail["code"], detail["total_cents"]) == ("coupon", TOTAL)
    return detail["reason"]


@pytest.mark.parametrize(
    "kind,value,goods,fee,discount",
    [
        ("percent", 10, 3500, 200, 350),
        ("percent", 10, 3476, 200, 348),  # 347.6
        ("percent", 10, 3475, 200, 348),  # 347.5 is rounded up
        ("percent", 10, 3474, 200, 347),
        ("percent", 100, 3500, 200, 3500),  # the delivery fee stays
        ("fixed", 500, 3500, 200, 500),
        ("fixed", 5000, 3500, 200, 3500),
        ("free_delivery", 0, 3500, 200, 200),
        ("free_delivery", 0, 3500, 0, 0),
    ],
)
def test_calculation(kind, value, goods, fee, discount):
    assert coupons.discount_cents(kind, value, goods, fee) == discount


@pytest.mark.parametrize(
    "kind,value,discount", [("percent", 10, 348), ("fixed", 500, 500), ("free_delivery", 0, 200)]
)
def test_order_with_coupon(session, make_coupon, send, kind, value, discount):
    coupon = make_coupon(kind=kind, value=value)
    r = send(discount, coupon=" welcome-10 ")
    assert r.status_code == 201, r.text
    assert r.json()["coupon_code"] == "WELCOME10"
    assert r.json()["estimated_discount_cents"] == discount
    assert r.json()["estimated_total_cents"] == TOTAL - discount
    order = session.scalar(select(Order))
    assert (order.coupon_id, order.coupon_kind, order.coupon_value) == (coupon.id, kind, value)


def test_order_without_coupon_has_no_discount(send):
    r = send(coupon=None)
    assert r.status_code == 201
    assert (r.json()["coupon_code"], r.json()["estimated_discount_cents"]) == (None, 0)


def test_total_without_the_discount_is_refused(make_coupon, send):
    make_coupon()
    r = send(0)
    assert r.json()["detail"] == {"code": "price_changed", "total_cents": TOTAL - 348}


@pytest.mark.parametrize(
    "fields,expected",
    [
        ({"paused": True}, "unknown"),
        ({"starts_on": date(2027, 1, 14)}, "not_started"),
        ({"ends_on": date(2027, 1, 12)}, "ended"),
        ({"min_order_cents": GOODS + 1}, "minimum"),
    ],
)
def test_coupon_that_does_not_work_saves_nothing(session, make_coupon, send, fields, expected):
    make_coupon(**fields)
    assert reason(send(348)) == expected
    assert session.scalar(select(Order)) is None


def test_unknown_coupon(shop, send):
    assert reason(send(348, coupon="NOSUCHCODE")) == "unknown"


@pytest.mark.parametrize(
    "now,expected",
    [
        (datetime(2027, 1, 12, 22, 59, 59, tzinfo=UTC), "not_started"),
        (datetime(2027, 1, 12, 23, 0, tzinfo=UTC), None),
        (datetime(2027, 1, 13, 22, 59, 59, tzinfo=UTC), None),
        (datetime(2027, 1, 13, 23, 0, tzinfo=UTC), "ended"),
    ],
)
def test_first_and_last_minute_in_nuremberg(client, make_coupon, now, expected):
    make_coupon(starts_on=date(2027, 1, 13), ends_on=date(2027, 1, 13))
    app.dependency_overrides[get_now] = lambda: now
    r = client.post("/api/coupons/check", json={"code": "WELCOME10"})
    assert (r.json()["detail"]["reason"] if r.status_code == 409 else None) == expected


def test_uses_in_total_and_per_phone(session, make_coupon, send):
    make_coupon(max_uses=2)
    assert send(348).status_code == 201
    assert reason(send(348)) == "used_phone"
    assert send(348, phone="0151 99999999").status_code == 201
    assert reason(send(348, phone="0151 88888888")) == "used_up"
    # A cancelled order gives its use back.
    session.scalars(select(Order).order_by(Order.id)).first().status = "cancelled"
    session.commit()
    assert send(348).status_code == 201


def test_no_limit_per_phone(make_coupon, send):
    make_coupon(max_uses_per_phone=None)
    assert [send(348).status_code for _ in range(3)] == [201] * 3


def test_demo_orders_do_not_count_once_the_shop_is_open(session, make_coupon, send):
    make_coupon(max_uses=1)
    assert send(348).status_code == 201
    session.get(Settings, 1).opened_at = datetime(2027, 1, 13, tzinfo=UTC)
    session.commit()
    assert send(348).status_code == 201
    assert reason(send(348)) == "used_up"


def test_retry_of_the_order_that_used_it_up(client, make_coupon, valid_order):
    make_coupon(max_uses=1)
    body = valid_order(coupon="WELCOME10", expected_total_cents=TOTAL - 348)
    assert client.post("/api/orders", json=body).status_code == 201
    assert client.post("/api/orders", json=body).status_code == 200


def test_coupon_is_locked_before_its_uses_are_counted(session, make_coupon, send):
    make_coupon(max_uses=1)
    statements = []

    def remember(conn, cursor, statement, *rest):
        statements.append(statement)

    engine = session.get_bind().engine
    event.listen(engine, "before_cursor_execute", remember)
    try:
        assert send(348).status_code == 201
    finally:
        event.remove(engine, "before_cursor_execute", remember)
    lock = next(i for i, s in enumerate(statements) if "FROM coupons" in s and "FOR UPDATE" in s)
    count = next(i for i, s in enumerate(statements) if "count(" in s and "coupon_id" in s)
    assert lock < count


def test_free_delivery_coupon_is_not_used_up_when_delivery_is_free(session, make_coupon, send):
    make_coupon(kind="free_delivery", value=0, max_uses=1)
    session.get(Settings, 1).free_delivery_from_cents = GOODS
    session.commit()
    r = send(0, total=GOODS)
    assert r.status_code == 201
    assert r.json()["coupon_code"] is None
    assert session.scalar(select(Order)).coupon_id is None


def test_free_delivery_from_and_minimum_look_at_the_goods_before_the_discount(
    session, make_coupon, send
):
    make_coupon(value=50, min_order_cents=GOODS)
    shop = session.get(Settings, 1)
    shop.min_order_cents = shop.free_delivery_from_cents = GOODS
    session.commit()
    assert send(1738, total=GOODS).status_code == 201


def test_check_shows_the_offer_and_nothing_internal(client, make_coupon):
    make_coupon(min_order_cents=3500, note="Dorm group", max_uses=5)
    r = client.post("/api/coupons/check", json={"code": "welcome 10"})
    assert r.json() == {
        "code": "WELCOME10",
        "kind": "percent",
        "value": 10,
        "min_order_cents": 3500,
        "ends_on": "2027-01-31",
    }


@pytest.mark.parametrize("fields,discount", [({}, 0), ({"min_order_cents": GOODS + 1}, 348)])
def test_used_phone_is_only_told_for_an_order_that_would_be_saved(
    session, make_coupon, send, fields, discount
):
    """Otherwise a stranger could test phone numbers without placing an order."""
    coupon = make_coupon()
    assert send(348).status_code == 201
    for key, value in fields.items():
        setattr(coupon, key, value)
    session.commit()
    used, unused = send(discount), send(discount, phone="0151 99999999")
    assert used.status_code == unused.status_code == 409
    assert used.json() == unused.json()


def test_used_phone_counts_towards_the_limit(make_coupon, send):
    make_coupon()
    assert send(348).status_code == 201
    for _ in range(coupon_limiter.max_events):
        assert reason(send(348)) == "used_phone"
    assert send(348).status_code == 429


def test_parallel_wrong_codes_cannot_slip_past_the_limit(monkeypatch):
    """Every guess is counted before the code is looked up."""
    lookups = Barrier(coupon_limiter.max_events)

    def slow_lookup(*_):
        lookups.wait(timeout=5)  # all allowed guesses are now under way

    monkeypatch.setattr(coupons, "find_coupon", slow_lookup)
    request = SimpleNamespace(headers={}, client=SimpleNamespace(host="192.0.2.1"))
    data = coupons.CheckIn(code="WRONG1")

    def guess(_):
        with pytest.raises(HTTPException) as refused:
            coupons.check_coupon(data, request, None, None)
        return refused.value.status_code

    tries = 2 * coupon_limiter.max_events
    with ThreadPoolExecutor(tries) as pool:
        answers = list(pool.map(guess, range(tries)))
    assert sorted(answers) == [409] * coupon_limiter.max_events + [429] * coupon_limiter.max_events


@pytest.mark.parametrize("path", ["check", "order"])
def test_only_wrong_codes_count_towards_the_limit(client, make_coupon, send, path):
    make_coupon(max_uses_per_phone=None)

    def check(code):
        return client.post("/api/coupons/check", json={"code": code})

    for _ in range(coupon_limiter.max_events + 1):
        assert check("WELCOME10").status_code == 200
    for _ in range(coupon_limiter.max_events):
        wrong = check("WRONG1") if path == "check" else send(348, coupon="WRONG1")
        assert wrong.status_code == 409
    assert check("WELCOME10").status_code == 429
    assert send(348).status_code == 429
    assert send(coupon=None).status_code == 201


@pytest.mark.parametrize(
    "kind,value,final_discount",
    [("percent", 10, 330), ("fixed", 500, 500), ("free_delivery", 0, 200)],
)
def test_discount_after_weighing(session, admin, make_coupon, send, kind, value, final_discount):
    # The minimum is not checked again, so a light pack never costs the discount.
    make_coupon(kind=kind, value=value, min_order_cents=GOODS)
    send(coupons.discount_cents(kind, value, GOODS, FEE))
    saved = session.scalar(select(Order))
    path = f"/api/admin/orders/{saved.id}"
    order = admin.get(path).json()
    assert (order["coupon_code"], order["coupon_kind"], order["coupon_value"]) == (
        "WELCOME10",
        kind,
        value,
    )
    mutton = next(i for i in order["items"] if i["name_en"] == "Mutton")
    lighter = mutton["unit_price_cents"] * mutton["quantity"] - (GOODS - 3300)
    seen = {"status": "new", "paid": False, "items": []}
    items = [{"item_id": mutton["id"], "final_price_cents": lighter}]
    r = admin.put(f"{path}/final", json={"items": items, "seen": seen})
    assert r.json()["final_discount_cents"] == final_discount
    assert r.json()["total_cents"] == 3300 + FEE - final_discount
    seen["items"] = items
    r = admin.put(f"{path}/final", json={"items": [], "seen": seen})
    assert (r.json()["final_discount_cents"], r.json()["is_final"]) == (None, False)


FORM = {
    "code": "Welcome-10",
    "kind": "percent",
    "value": 10,
    "min_order_cents": 3500,
    "starts_on": "2027-01-01",
    "ends_on": "2027-01-31",
    "max_uses": 50,
    "max_uses_per_phone": 1,
    "note": "Dorm group",
}


def test_create_list_change_and_pause(admin, shop):
    r = admin.post("/api/admin/coupons", json=FORM)
    assert r.status_code == 201, r.text
    coupon = r.json()
    assert coupon["code"] == "WELCOME10"
    assert (coupon["state"], coupon["uses"]) == ("active", 0)
    path = f"/api/admin/coupons/{coupon['id']}"
    again = admin.post("/api/admin/coupons", json=FORM | {"code": "WELCOME 10"})
    assert again.json()["detail"] == {"code": "code_exists"}

    terms = {k: v for k, v in FORM.items() if k not in ("code", "kind", "value")}
    r = admin.put(path, json=terms | {"starts_on": "2027-01-14", "note": ""})
    assert (r.json()["state"], r.json()["note"], r.json()["value"]) == ("planned", None, 10)
    assert admin.patch(f"{path}/paused", json={"paused": True}).json()["state"] == "paused"
    admin.patch(f"{path}/paused", json={"paused": False})
    r = admin.put(path, json=terms | {"ends_on": "2027-01-12"})
    assert r.json()["state"] == "ended"
    assert [c["id"] for c in admin.get("/api/admin/coupons").json()] == [coupon["id"]]
    assert admin.get(path).json() == r.json()
    assert admin.get("/api/admin/coupons/999999").status_code == 404
    assert admin.delete(path).status_code == 405


def test_generated_code(admin, shop):
    codes = {
        admin.post("/api/admin/coupons", json=FORM | {"code": code}).json()["code"]
        for code in ("", None)
    }
    assert len(codes) == 2
    for code in codes:
        assert len(code) == 9 and code[4] == "-"
        assert not set(code) & set("01OIL")


@pytest.mark.parametrize(
    "wrong",
    [
        {"code": "ABC"},
        {"code": "A" * 21},
        {"code": "GRÜSSE"},
        {"code": "10%OFF"},
        {"value": 0},
        {"value": 101},
        {"kind": "fixed", "value": 50_001},
        {"max_uses": 0},
        {"starts_on": "2027-02-01"},
    ],
)
def test_invalid_coupon(admin, shop, wrong):
    assert admin.post("/api/admin/coupons", json=FORM | wrong).status_code == 422


def test_uses_discount_and_sales(session, admin, make_coupon, send):
    make_coupon(max_uses=2)
    send(348)
    send(348, phone="0151 99999999")
    coupon = admin.get("/api/admin/coupons").json()[0]
    assert (coupon["state"], coupon["uses"]) == ("used_up", 2)
    assert (coupon["discount_cents"], coupon["sales_cents"]) == (696, 2 * (TOTAL - 348))
    session.scalar(select(Order)).status = "cancelled"
    session.commit()
    coupon = admin.get("/api/admin/coupons").json()[0]
    assert (coupon["state"], coupon["uses"], coupon["discount_cents"]) == ("active", 1, 348)


@pytest.mark.parametrize(
    "fields,problem",
    [
        ({}, None),
        ({"paused": True}, "paused"),
        ({"ends_on": date(2027, 1, 12)}, "ended"),
        ({"min_order_cents": 9000}, "minimum"),
    ],
)
def test_founder_may_use_any_coupon(admin, make_coupon, valid_order, fields, problem):
    make_coupon(**fields)
    r = admin.post(
        "/api/admin/coupons/check", json={"code": "welcome10", "goods_cents": GOODS, "phone": "x"}
    )
    assert (r.json()["coupon"]["code"], r.json()["problem"]) == ("WELCOME10", problem)
    body = valid_order(coupon="WELCOME10", expected_total_cents=TOTAL - 348, source="whatsapp_chat")
    r = admin.post("/api/admin/orders", json=body)
    assert (r.status_code, r.json()["estimated_discount_cents"]) == (201, 348)


def test_founder_sees_that_the_phone_number_used_it(admin, make_coupon, send, valid_order):
    make_coupon()
    send(348)
    body = {"code": "WELCOME10", "goods_cents": GOODS, "phone": valid_order()["phone"]}
    r = admin.post("/api/admin/coupons/check", json=body)
    assert r.json()["problem"] == "used_phone"


def test_unknown_code_is_refused_for_the_founder_too(admin, shop, valid_order):
    r = admin.post("/api/admin/coupons/check", json={"code": "NOSUCH", "goods_cents": 1})
    assert r.json()["detail"]["reason"] == "unknown"
    r = admin.post("/api/admin/orders", json=valid_order(coupon="NOSUCH", source="whatsapp_chat"))
    assert r.json()["detail"]["reason"] == "unknown"


def test_reports_and_csv_add_up(admin, make_coupon, send):
    make_coupon()
    send(348)
    send(coupon=None, phone="0151 99999999")
    report = admin.get("/api/admin/reports", params={"period": "week"}).json()
    assert report["sales"]["discount_cents"] == 348
    assert report["sales"]["total_cents"] == 2 * TOTAL - 348
    lines = (
        admin.get("/api/admin/reports/orders.csv", params={"period": "week", "locale": "en"})
        .content.decode("utf-8-sig")
        .splitlines()
    )
    assert lines[0].endswith("Goods,Delivery fee,Coupon,Discount,Total,Price")
    assert "34.76,2.00,WELCOME10,3.48,33.28" in lines[1]
    assert "34.76,2.00,,0.00,36.76" in lines[2]


def test_admin_endpoints_need_a_login(client, make_coupon):
    make_coupon()
    assert client.get("/api/admin/coupons").status_code == 401
    assert client.post("/api/admin/coupons", json=FORM).status_code == 401
