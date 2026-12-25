from datetime import UTC, datetime

import pytest
from sqlalchemy import func, select

from app import texts
from app.config import settings as config
from app.launch import CHECKS, LEGAL_KINDS
from app.models import DeliveryDay, Order, Product, Settings
from app.seed import seed
from tests.test_admin_products import LAMB, load, save

DETAILS = {
    f"{name}_{language}": "Angabe"
    for name in ("origin", "ingredients", "allergens", "storage", "producer")
    for language in ("de", "en")
}
TEXT = {"text_de": "Geprüfter Text", "text_en": "Checked text", "published": True}


def legal(admin, kind="imprint", **changes):
    return admin.put(f"/api/admin/legal/{kind}", json=TEXT | changes)


def launch(admin):
    return admin.get("/api/admin/launch").json()


def is_demo(client):
    return client.get("/api/catalogue").json()["settings"]["demo_mode"]


@pytest.fixture
def complete(admin, session, shop, monkeypatch):
    """Everything the checklist asks for."""
    for product in session.scalars(select(Product)):
        for key, value in DETAILS.items():
            setattr(product, key, value)
    row = session.get_one(Settings, 1)
    row.contact_phone, row.contact_email = "+4915123456789", "hallo@example.com"
    row.halal_de = row.halal_en = "Text"
    session.commit()
    monkeypatch.setattr(config, "telegram_bot_token", "1:token")
    for kind in LEGAL_KINDS:
        assert legal(admin, kind).status_code == 200
    for key in CHECKS:
        assert admin.put(f"/api/admin/launch/checks/{key}", json={"done": True}).status_code == 200


@pytest.fixture
def opened(admin, complete):
    assert admin.post("/api/admin/launch/open").status_code == 200


# Legal pages


def test_legal_page_appears_once_published(admin, client, shop):
    assert client.get("/api/legal/imprint").status_code == 404
    legal(admin, published=False)
    assert client.get("/api/legal/imprint").status_code == 404
    assert client.get("/api/catalogue").json()["info"]["legal"] == []
    assert legal(admin, "terms").status_code == 200
    assert legal(admin).status_code == 200
    assert client.get("/api/legal/imprint").json() == {
        "text_de": "Geprüfter Text",
        "text_en": "Checked text",
    }
    assert client.get("/api/catalogue").json()["info"]["legal"] == ["imprint", "terms"]


@pytest.mark.parametrize(
    "changes, code",
    [
        ({"text_de": "Name: [[Name]]"}, "placeholders"),
        ({"text_en": "Until [[date"}, "placeholders"),
        ({"text_en": " "}, "both_languages"),
        ({"text_de": ""}, "both_languages"),
    ],
)
def test_unfinished_text_is_not_published(admin, client, shop, changes, code):
    answer = legal(admin, **changes)
    assert (answer.status_code, answer.json()["detail"]) == (409, {"code": code})
    assert legal(admin, **changes, published=False).status_code == 200
    assert client.get("/api/legal/imprint").status_code == 404


@pytest.mark.parametrize("kind", LEGAL_KINDS)
def test_every_draft_needs_work_before_it_can_be_published(admin, shop, kind):
    page = admin.get(f"/api/admin/legal/{kind}").json()
    assert (page["text_de"], page["text_en"], page["published"]) == ("", "", False)
    drafts = {"text_de": page["draft_de"], "text_en": page["draft_en"]}
    assert all("[[" in draft for draft in drafts.values())
    assert legal(admin, kind, **drafts).json()["detail"] == {"code": "placeholders"}


def test_unknown_legal_page(admin, client, shop):
    assert client.get("/api/legal/secrets").status_code == 404
    assert legal(admin, "secrets").status_code == 404


# Checklist


def test_a_new_shop_is_a_demo_with_open_points(admin, client, shop):
    assert is_demo(client) is True
    body = launch(admin)
    assert body["open"] is False
    assert [k for k, done in body["points"].items() if done] == ["delivery_days", "demo_orders"]
    assert set(body["checks"]) == set(CHECKS) and not any(body["checks"].values())
    assert {p["name_en"]: p["missing"] for p in body["products"]}["Chicken"] == [
        "ingredients",
        "allergens",
        "storage",
        "producer",
        "origin",
    ]
    assert "origin" not in {p["name_en"]: p["missing"] for p in body["products"]}["Basmati rice"]
    answer = admin.post("/api/admin/launch/open")
    assert (answer.status_code, answer.json()["detail"]) == (409, {"code": "not_ready"})
    assert is_demo(client) is True


def test_complete_shop_opens_and_closes(admin, client, complete):
    body = launch(admin)
    assert all(body["points"].values()) and all(body["checks"].values())
    assert body["products"] == []
    assert is_demo(client) is True  # never opens by itself
    assert admin.post("/api/admin/launch/open").json()["open"] is True
    assert is_demo(client) is False
    assert admin.post("/api/admin/launch/close").json()["open"] is False
    assert is_demo(client) is True


def undo_details(session, admin):
    session.scalar(select(Product).where(Product.slug == "beef")).allergens_en = None


def undo_email(session, admin):
    session.get_one(Settings, 1).contact_email = None


def undo_halal(session, admin):
    session.get_one(Settings, 1).halal_valid_until = datetime(2020, 1, 1, tzinfo=UTC).date()


def undo_days(session, admin):
    for day in session.scalars(select(DeliveryDay)):
        day.is_open = False


def undo_text(session, admin):
    legal(admin, "terms", published=False)


def undo_check(session, admin):
    admin.put("/api/admin/launch/checks/prices", json={"done": False})


def undo_products(session, admin):
    for product in session.scalars(select(Product)):
        product.hidden = True


@pytest.mark.parametrize(
    "undo",
    [undo_details, undo_email, undo_halal, undo_days, undo_text, undo_check, undo_products],
)
def test_each_missing_point_keeps_the_shop_closed(admin, client, session, complete, undo):
    undo(session, admin)
    session.commit()
    assert admin.post("/api/admin/launch/open").status_code == 409
    assert is_demo(client) is True


def test_demo_orders_must_be_finished_first(admin, session, complete, make_order):
    order = make_order(status="confirmed")
    assert launch(admin)["points"]["demo_orders"] is False
    assert admin.post("/api/admin/launch/open").status_code == 409
    order.status = "cancelled"
    session.commit()
    assert admin.post("/api/admin/launch/open").status_code == 200


def test_halal_text_is_only_needed_for_meat(admin, session, complete):
    session.get_one(Settings, 1).halal_de = None
    session.commit()
    assert launch(admin)["points"]["halal"] is False
    for product in session.scalars(select(Product).where(Product.category == "meat")):
        product.hidden = True
    session.commit()
    assert launch(admin)["points"]["halal"] is True


def test_hidden_products_may_be_incomplete(admin, session, complete):
    beef = session.scalar(select(Product).where(Product.slug == "beef"))
    beef.storage_de, beef.hidden = None, True
    session.commit()
    assert launch(admin)["points"]["products"] is True


def test_unknown_check(admin, shop):
    assert admin.put("/api/admin/launch/checks/luck", json={"done": True}).status_code == 404


# After opening


def test_open_shop_does_not_show_incomplete_products(admin, client, opened):
    beef = load(admin, "beef")
    answer = save(admin, beef | {"origin_de": ""})
    assert (answer.status_code, answer.json()["detail"]) == (409, {"code": "details_missing"})
    hidden = save(admin, beef | {"origin_de": "", "hidden": True})
    assert hidden.status_code == 200
    answer = admin.patch(f"/api/admin/products/{beef['id']}", json={"hidden": False})
    assert answer.json()["detail"] == {"code": "details_missing"}
    # Marking as sold out always works.
    assert admin.patch(f"/api/admin/products/{beef['id']}", json={"available": False}).is_success
    assert is_demo(client) is False


def test_open_shop_refuses_a_new_incomplete_product(admin, session, opened):
    before = session.scalar(select(func.count(Product.id)))
    assert admin.post("/api/admin/products", json=LAMB).status_code == 409
    assert session.scalar(select(func.count(Product.id))) == before
    assert admin.post("/api/admin/products", json=LAMB | DETAILS).status_code == 201


def test_open_shop_keeps_its_legal_pages(admin, client, opened):
    answer = legal(admin, "privacy", published=False)
    assert (answer.status_code, answer.json()["detail"]) == (409, {"code": "shop_open"})
    assert legal(admin, "privacy", text_de="Neuer Text").status_code == 200
    assert client.get("/api/legal/privacy").json()["text_de"] == "Neuer Text"


@pytest.mark.parametrize(
    "method, path",
    [
        ("GET", "/launch"),
        ("POST", "/launch/open"),
        ("POST", "/launch/close"),
        ("PUT", "/launch/checks/prices"),
        ("GET", "/legal/terms"),
        ("PUT", "/legal/terms"),
    ],
)
def test_needs_a_login(client, shop, method, path):
    assert client.request(method, f"/api/admin{path}", json={}).status_code == 401


# Demo orders


def order_as_customer(client, session, new_order):
    answer = client.post("/api/orders", json=new_order())
    assert answer.status_code == 201
    code = answer.json()["public_code"]
    return session.scalar(select(Order).where(Order.public_code == code))


def test_orders_know_whether_they_are_a_demo(admin, client, session, complete, valid_order):
    demo = order_as_customer(client, session, valid_order)
    assert demo.demo is True
    demo.status = "cancelled"
    session.commit()
    admin.post("/api/admin/launch/open")
    real = order_as_customer(client, session, valid_order)
    assert real.demo is False
    admin.post("/api/admin/launch/close")
    assert texts.new_order(real, "en").startswith("New order KF-")
    assert texts.new_order(demo, "en").startswith("DEMO\n")
    # A real order does not block opening again.
    assert launch(admin)["points"]["demo_orders"] is True


def test_reports_leave_out_demo_orders_once_there_are_real_ones(admin, make_order):
    def report():
        return admin.get("/api/admin/reports").json()

    make_order(status="delivered")
    assert report()["sales"]["orders"] == 1
    make_order(status="confirmed", demo=False)
    body = report()
    assert (body["sales"]["orders"], body["customers"]) == (1, {"total": 1, "repeat": 0})
    assert len(admin.get("/api/admin/reports/orders.csv").text.splitlines()) == 2


def test_a_deployment_adds_no_demo_products_to_an_open_shop(session, opened):
    session.scalar(select(Product).where(Product.slug == "beef")).slug = "rindfleisch"
    session.commit()
    before = session.scalar(select(func.count(Product.id)))
    seed(session)
    assert session.scalar(select(func.count(Product.id))) == before
