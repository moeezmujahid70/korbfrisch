import copy

import pytest
from sqlalchemy import func, select

from app.admin.products import slugify
from app.models import Product, ProductOption
from app.seed import seed

OPTION = {
    "name_de": None,
    "name_en": None,
    "explanation_de": None,
    "explanation_en": None,
    "pieces": None,
    "serves": None,
    "pack_amount": 500,
    "pack_unit": "g",
    "pack_approx": False,
    "price_cents": 450,
    "available": True,
    "hidden": False,
    "is_default": True,
}
LAMB = {
    "category": "meat",
    "name_de": "Lammkoteletts",
    "name_en": "Lamb chops",
    "description_de": "Mit Knochen",
    "description_en": "Bone-in",
    "available": True,
    "hidden": False,
    "options": [OPTION],
}


def load(admin, slug):
    return next(p for p in admin.get("/api/admin/products").json() if p["slug"] == slug)


def save(admin, product):
    return admin.put(f"/api/admin/products/{product['id']}", json=product)


def in_shop(client, slug):
    products = client.get("/api/catalogue").json()["products"]
    return next((p for p in products if p["slug"] == slug), None)


@pytest.mark.parametrize(
    "name, taken, expected",
    [
        ("Lamb Chops!", set(), "lamb-chops"),
        ("Lamb chops", {"lamb-chops"}, "lamb-chops-2"),
        ("Lamb chops", {"lamb-chops", "lamb-chops-2"}, "lamb-chops-3"),
        ("Jalapeño & Crème", set(), "jalapeno-creme"),
        ("鸡", set(), "product"),
    ],
)
def test_slug(name, taken, expected):
    assert slugify(name, taken) == expected


def test_create_product_appears_in_shop(admin, client, shop):
    response = admin.post("/api/admin/products", json=LAMB)
    assert response.status_code == 201
    product = in_shop(client, "lamb-chops")
    assert product["options"][0]["price_per_kg_cents"] == 900
    assert client.get("/api/catalogue").json()["products"][-1]["slug"] == "lamb-chops"
    assert "hidden" not in product["options"][0]


def test_edit_keeps_slug_and_order_of_cuts(admin, client, shop):
    product = load(admin, "chicken")
    product["name_en"] = "Whole chicken"
    product["origin_de"] = "  "
    product["options"].reverse()
    assert save(admin, product).status_code == 200
    changed = in_shop(client, "chicken")
    assert (changed["name_en"], changed["origin_de"]) == ("Whole chicken", None)
    assert [o["name_en"] for o in changed["options"]] == ["biryani cut", "curry cut", "karahi cut"]


def test_new_price_keeps_old_order(admin, client, order):
    product = load(admin, "mutton")
    product["options"][0]["price_cents"] = 1899
    save(admin, product)
    assert in_shop(client, "mutton")["options"][0]["price_cents"] == 1899
    saved = admin.get(f"/api/admin/orders/{order.id}").json()
    assert (saved["items"][0]["unit_price_cents"], saved["total_cents"]) == (1699, 2198)


def test_switching_default_cut(admin, client, shop):
    product = load(admin, "chicken")
    for new_default in (2, 0, 1):
        for index, option in enumerate(product["options"]):
            option["is_default"] = index == new_default
        response = save(admin, product)
        assert response.status_code == 200
        product["version"] = response.json()["version"]
        options = in_shop(client, "chicken")["options"]
        assert [o["is_default"] for o in options] == [i == new_default for i in range(3)]


def test_add_cut(admin, client, shop):
    product = load(admin, "mutton")
    product["options"].append(OPTION | {"name_de": "Keule", "name_en": "leg", "is_default": False})
    assert save(admin, product).status_code == 200
    assert [o["name_en"] for o in in_shop(client, "mutton")["options"]] == ["curry cut", "leg"]


@pytest.mark.parametrize(
    "changes",
    [
        [{"hidden": True}, {"hidden": True}, {"hidden": True}],  # none visible
        [{"is_default": False}],  # no default
        [{}, {"is_default": True}],  # two defaults
        [{"hidden": True}],  # hidden default
        [{}, {"name_de": None, "name_en": None}],  # several cuts, one without a name
        [{"name_de": None}],  # name in one language only
        [{"price_cents": 0}],
        [{"price_cents": 100_001}],
        [{"pack_amount": 0}],
        [{"pack_unit": "kg"}],
    ],
)
def test_invalid_cuts_are_refused(admin, shop, changes):
    product = load(admin, "chicken")
    before = copy.deepcopy(product)
    for option, change in zip(product["options"], changes, strict=False):
        option.update(change)
    assert save(admin, product).status_code == 422
    assert load(admin, "chicken") == before


@pytest.mark.parametrize("field", ["name_de", "name_en", "description_de", "description_en"])
def test_texts_are_required_in_both_languages(admin, shop, field):
    response = admin.post("/api/admin/products", json=LAMB | {field: "  "})
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", field]


def test_product_needs_a_cut(admin, shop):
    assert admin.post("/api/admin/products", json=LAMB | {"options": []}).status_code == 422


def test_leaving_out_an_existing_cut_is_refused(admin, shop):
    product = load(admin, "chicken")
    product["options"].pop()
    response = save(admin, product)
    assert response.status_code == 409
    assert response.json()["detail"]["code"] == "option_missing"
    assert len(load(admin, "chicken")["options"]) == 3


def test_cut_of_other_product_is_refused(admin, shop):
    product = load(admin, "chicken")
    product["options"].append(load(admin, "beef")["options"][0] | {"is_default": False})
    assert save(admin, product).status_code == 422
    product["options"][-1] = product["options"][0] | {"is_default": False}  # the same one twice
    assert save(admin, product).status_code == 422
    product["options"].pop()
    product["options"][0]["id"] = None
    assert save(admin, product).status_code == 409


def test_hidden_cut_not_in_shop_and_not_orderable(admin, client, session, shop):
    product = load(admin, "chicken")
    hidden = product["options"][2]
    hidden["hidden"] = True
    assert save(admin, product).status_code == 200
    assert hidden["id"] not in [o["id"] for o in in_shop(client, "chicken")["options"]]
    options = admin.get("/api/admin/order-options").json()["products"]
    assert hidden["id"] not in [o["id"] for p in options for o in p["options"]]
    body = {
        "client_token": "7b0e4c3e-3f63-4b57-9d5b-3a0c4a1c2f11",
        "source": "website",
        "locale": "en",
        "name": "Alex",
        "phone": "0151 23456789",
        "address": "Weg 1",
        "delivery_day_id": client.get("/api/catalogue").json()["delivery_days"][0]["id"],
        "payment_method": "cash",
        "items": [{"option_id": hidden["id"], "quantity": 5}],
        "expected_total_cents": 5 * 799 + 200,
    }
    refused = {"code": "unavailable", "option_ids": [hidden["id"]]}
    assert client.post("/api/orders", json=body).json()["detail"] == refused
    assert admin.post("/api/admin/orders", json=body).json()["detail"] == refused


def test_quick_switches(admin, client, shop):
    path = f"/api/admin/products/{load(admin, 'beef')['id']}"
    assert admin.patch(path, json={"available": False}).json()["available"] is False
    assert in_shop(client, "beef")["available"] is False
    assert admin.patch(path, json={"hidden": True}).json()["available"] is False
    assert in_shop(client, "beef") is None
    assert load(admin, "beef")["hidden"] is True
    assert admin.patch(path, json={"hidden": None}).status_code == 422
    assert admin.patch("/api/admin/products/999999", json={"hidden": True}).status_code == 404


def test_seed_does_not_undo_admin_changes(admin, session, shop):
    product = load(admin, "chicken") | {"name_de": "Huhn", "hidden": True}
    product["options"][0]["price_cents"] = 888
    save(admin, product)
    before = load(admin, "chicken")
    seed(session)
    assert load(admin, "chicken") == before
    assert session.scalar(select(func.count(Product.id))) == 6
    assert session.scalar(select(func.count(ProductOption.id))) == 8


def test_stale_product_is_refused(admin, shop):
    """One phone marks it sold out while another still has the old form open."""
    product = load(admin, "mutton")
    admin.patch(f"/api/admin/products/{product['id']}", json={"available": False})
    product["name_en"] = "Old form"
    response = save(admin, product)
    assert (response.status_code, response.json()["detail"]["code"]) == (409, "product_changed")
    now = load(admin, "mutton")
    assert (now["available"], now["name_en"]) == (False, "Mutton")


def test_saving_twice_in_a_row_works(admin, shop):
    first = save(admin, load(admin, "mutton")).json()
    assert save(admin, first).json()["version"] == first["version"] + 1


def test_edit_needs_a_version(admin, shop):
    product = load(admin, "mutton")
    del product["version"]
    assert save(admin, product).status_code == 422


def test_matching_products_keep_their_order(admin, client, shop):
    mutton = load(admin, "mutton")
    ids = [load(admin, slug)["id"] for slug in ("biryani-masala", "basmati-rice")]
    assert save(admin, mutton | {"goes_with": ids}).json()["goes_with"] == ids
    assert in_shop(client, "mutton")["goes_with"] == ids


def test_new_product_can_have_matches(admin, client, shop):
    rice = load(admin, "basmati-rice")["id"]
    assert admin.post("/api/admin/products", json=LAMB).json()["goes_with"] == []
    assert admin.post("/api/admin/products", json=LAMB | {"goes_with": [rice]}).json()[
        "goes_with"
    ] == [rice]


@pytest.mark.parametrize("wrong", ["self", "unknown", "twice", "five"])
def test_wrong_matches_are_refused(admin, shop, wrong):
    products = {p["slug"]: p for p in admin.get("/api/admin/products").json()}
    mutton = products.pop("mutton")
    others = [p["id"] for p in products.values()]
    ids = {
        "self": [mutton["id"]],
        "unknown": [999_999],
        "twice": [others[0]] * 2,
        "five": others[:5],
    }[wrong]
    assert save(admin, mutton | {"goes_with": ids}).status_code == 422
    assert load(admin, "mutton")["goes_with"] == mutton["goes_with"]


def test_old_form_cannot_erase_matches(admin, shop):
    mutton = load(admin, "mutton")
    del mutton["goes_with"]
    assert save(admin, mutton).status_code == 422
