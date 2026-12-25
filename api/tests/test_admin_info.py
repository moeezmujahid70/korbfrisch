from datetime import UTC, datetime

import pytest

from app import images
from app.delivery import get_now
from app.images import FolderStorage
from app.main import app
from tests.test_images import picture

INFO = {
    "phone": "0151 23456789",
    "email": "hallo@example.com",
    "telegram": "korbfrisch",
    "halal_de": "Von der Metzgerei Muster.",
    "halal_en": "From Muster butchers.",
    "halal_valid_until": "2027-01-13",
}


@pytest.fixture
def storage(client, tmp_path):
    storage = FolderStorage(tmp_path)
    app.dependency_overrides[images.get_storage] = lambda: storage
    return storage


def save(admin, **changes):
    return admin.put("/api/admin/info", json=INFO | changes)


def public(client):
    return client.get("/api/catalogue").json()["info"]


def certificate(admin, data=None):
    return admin.put(
        "/api/admin/info/certificate", files={"photo": ("c.jpg", data or picture((900, 1200)))}
    )


def test_nothing_is_shown_until_it_is_known(client, shop):
    assert public(client) == {
        "phone": None,
        "email": None,
        "telegram": None,
        "halal": None,
        "legal": [],
    }


def test_saved_details_appear_in_the_shop(admin, client, shop):
    answer = save(admin)
    assert answer.status_code == 200
    assert answer.json() == INFO | {"phone": "+4915123456789", "certificate_key": None}
    assert admin.get("/api/admin/info").json() == answer.json()
    assert public(client) == {
        "phone": "+49 1512 3456789",
        "email": "hallo@example.com",
        "telegram": "korbfrisch",
        "halal": {
            "text_de": "Von der Metzgerei Muster.",
            "text_en": "From Muster butchers.",
            "valid_until": "2027-01-13",
            "certificate_key": None,
        },
        "legal": [],
    }


def test_details_can_be_emptied_again(admin, client, shop):
    save(admin)
    assert save(admin, **dict.fromkeys(INFO, "")).status_code == 200
    assert public(client) == {
        "phone": None,
        "email": None,
        "telegram": None,
        "halal": None,
        "legal": [],
    }


@pytest.mark.parametrize(
    "changes, field",
    [
        ({"phone": "123"}, "phone"),
        ({"email": "nobody"}, "email"),
        ({"halal_en": ""}, None),
        ({"halal_de": " "}, None),
    ],
)
def test_wrong_details_are_refused(admin, shop, changes, field):
    answer = save(admin, **changes)
    assert answer.status_code == 422
    if field:
        assert answer.json()["detail"][0]["loc"] == ["body", field]


def test_halal_page_ends_with_the_certificate(admin, client, shop):
    save(admin)
    assert admin.get("/api/admin/today").json()["halal_expired"] is False
    # Still 13 January in UTC, but already the 14th in Berlin.
    app.dependency_overrides[get_now] = lambda: datetime(2027, 1, 13, 23, 30, tzinfo=UTC)
    assert public(client)["halal"] is None
    assert admin.get("/api/admin/today").json()["halal_expired"] is True


def test_halal_text_without_an_end_date_stays(admin, client, shop):
    save(admin, halal_valid_until=None)
    assert public(client)["halal"]["valid_until"] is None
    assert admin.get("/api/admin/today").json()["halal_expired"] is False


def test_certificate_is_replaced_and_removed(admin, client, shop, storage):
    save(admin)
    first = certificate(admin).json()["certificate_key"]
    assert client.get(f"/api/images/{first}-large.webp").status_code == 200
    second = certificate(admin).json()["certificate_key"]
    assert public(client)["halal"]["certificate_key"] == second != first
    assert client.get(f"/api/images/{first}-large.webp").status_code == 404
    save(admin, phone=None)
    assert public(client)["halal"]["certificate_key"] == second
    assert admin.delete("/api/admin/info/certificate").json()["certificate_key"] is None
    assert client.get(f"/api/images/{second}-large.webp").status_code == 404


def test_broken_certificate_is_refused(admin, shop, storage):
    answer = certificate(admin, b"not a picture")
    assert (answer.status_code, answer.json()["detail"]) == (422, {"code": "bad_image"})


@pytest.mark.parametrize("path", ["/info", "/info/certificate"])
def test_needs_a_login(client, shop, path):
    assert client.put(f"/api/admin{path}", json=INFO).status_code == 401


def test_phone_photo_of_the_certificate_is_not_too_large(admin, shop, storage):
    photo = picture((1600, 1200), format="PNG") + b"\0" * 3_000_000
    assert certificate(admin, photo).status_code == 200


def test_an_old_date_without_a_text_is_no_problem(admin, shop):
    save(admin, halal_de="", halal_en="", halal_valid_until="2020-01-01")
    assert admin.get("/api/admin/today").json()["halal_expired"] is False
