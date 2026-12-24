import io

import pytest
from botocore.stub import Stubber
from PIL import Image
from sqlalchemy import select

from app import images
from app.images import BadImage, FolderStorage, StorageError, process
from app.main import app
from app.models import Product


def picture(size=(3000, 2000), mode="RGB", color="red", format="JPEG", **options) -> bytes:
    out = io.BytesIO()
    Image.new(mode, size, color).save(out, format, **options)
    return out.getvalue()


def opened(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data))


@pytest.fixture
def storage(client, tmp_path):
    storage = FolderStorage(tmp_path)
    app.dependency_overrides[images.get_storage] = lambda: storage
    return storage


@pytest.fixture
def upload(admin, session, shop, storage):
    product = session.scalar(select(Product).where(Product.slug == "beef"))

    def send(data: bytes, name="photo.jpg"):
        return admin.put(f"/api/admin/products/{product.id}/photo", files={"photo": (name, data)})

    send.product = product
    return send


def test_photo_is_resized():
    result = process(picture())
    assert {k: opened(v).size for k, v in result.items()} == {
        "small": (400, 267),
        "large": (1200, 800),
    }
    assert {opened(v).format for v in result.values()} == {"WEBP"}


def test_small_photo_is_not_enlarged():
    assert {opened(v).size for v in process(picture((300, 200))).values()} == {(300, 200)}


def test_sideways_photo_is_turned():
    exif = Image.Exif()
    exif[0x0112] = 6
    assert opened(process(picture(exif=exif))["large"]).size == (1200, 1800)


def test_location_is_removed():
    exif = Image.Exif()
    exif.get_ifd(0x8825)[2] = (49.0, 27.0, 9.0)
    exif[0x010F] = "Phone maker"
    source = picture(exif=exif, xmp=b"<x:xmpmeta>secret place</x:xmpmeta>")
    assert opened(source).getexif().get_ifd(0x8825)
    for data in process(source).values():
        assert not opened(data).getexif()
        assert b"secret place" not in data and b"Phone maker" not in data


@pytest.mark.parametrize("format", ["PNG", "WEBP", "HEIF"])
def test_other_formats_work(format):
    assert opened(process(picture(format=format))["small"]).size == (400, 267)


@pytest.mark.parametrize("mode", ["RGBA", "LA", "P", "L", "CMYK"])
def test_every_colour_mode_works(mode):
    data = picture((50, 50), mode, 0, "JPEG" if mode == "CMYK" else "PNG")
    assert opened(process(data)["small"]).mode == "RGB"


def test_transparent_png_gets_white_background():
    data = process(picture((50, 50), "RGBA", (0, 0, 0, 0), "PNG"))["small"]
    assert min(opened(data).getpixel((25, 25))) > 250


@pytest.mark.parametrize(
    "data",
    [
        b"",
        b"just text",
        picture()[:20_000],
        b'<svg xmlns="http://www.w3.org/2000/svg"/>',
        picture((50, 50), format="GIF"),
        picture((10_000, 6_001), "1", 0, "PNG"),
    ],
    ids=["empty", "text", "cut off", "svg", "gif", "too many pixels"],
)
def test_bad_files_are_refused(data):
    with pytest.raises(BadImage):
        process(data)


def test_upload_shows_in_shop(upload, client):
    body = upload(picture()).json()
    key = body["image_key"]
    products = client.get("/api/catalogue").json()["products"]
    assert next(p for p in products if p["slug"] == "beef")["image_key"] == key
    response = client.get(f"/api/images/{key}-small.webp")
    assert response.headers["content-type"] == "image/webp"
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert opened(response.content).size == (400, 267)


def test_new_photo_gets_a_new_key_and_removes_the_old_one(upload, client):
    first, second = (upload(picture()).json()["image_key"] for _ in range(2))
    assert first != second
    assert client.get(f"/api/images/{first}-large.webp").status_code == 404
    assert client.get(f"/api/images/{second}-large.webp").status_code == 200


def test_remove_photo(upload, admin, client):
    key = upload(picture()).json()["image_key"]
    response = admin.delete(f"/api/admin/products/{upload.product.id}/photo")
    assert response.json()["image_key"] is None
    assert client.get(f"/api/images/{key}-small.webp").status_code == 404


def test_bad_upload_has_a_clear_answer(upload):
    response = upload(b"just text")
    assert (response.status_code, response.json()["detail"]["code"]) == (422, "bad_image")


def test_too_large_upload(upload):
    response = upload(b"x" * (15 * 1024 * 1024 + 1))
    assert (response.status_code, response.json()["detail"]["code"]) == (413, "too_large")


def test_failed_save_keeps_old_photo(upload, storage, client, monkeypatch):
    key = upload(picture()).json()["image_key"]

    def broken(name, data):
        raise StorageError

    monkeypatch.setattr(storage, "put", broken)
    response = upload(picture())
    assert (response.status_code, response.json()["detail"]["code"]) == (502, "storage")
    assert client.get(f"/api/images/{key}-small.webp").status_code == 200
    products = client.get("/api/catalogue").json()["products"]
    assert next(p for p in products if p["slug"] == "beef")["image_key"] == key


@pytest.mark.parametrize(
    "name",
    [
        "..%2F" + "a" * 32 + "-small.webp",
        "a" * 32 + "-huge.webp",
        "a" * 32 + "-small.webp%0A",
        "a" * 32 + "-small.webp",
        "conftest.py",
    ],
)
def test_strange_image_names_are_404(client, storage, name):
    assert client.get(f"/api/images/{name}").status_code == 404


def test_huge_requests_are_refused_without_a_login(client, shop):
    big = b"x" * 1_100_000
    assert client.post("/api/admin/login", content=big).status_code == 413
    # Without a Content-Length header the size is only known while reading, and FastAPI
    # turns the stop into a 400. A body that was read to the end would give 422.
    chunks = (big[i : i + 65536] for i in range(0, len(big), 65536))
    headers = {"Content-Type": "application/json"}
    assert client.post("/api/orders", content=chunks, headers=headers).status_code == 400


def test_bucket_storage(monkeypatch):
    for name, value in {
        "photo_bucket": "photos",
        "photo_bucket_endpoint": "https://bucket.example",
        "photo_bucket_key_id": "id",
        "photo_bucket_secret": "secret",
    }.items():
        monkeypatch.setattr(images.settings, name, value)
    storage = images.BucketStorage()
    with Stubber(storage.client) as bucket:
        where = {"Bucket": "photos", "Key": "a.webp"}
        bucket.add_response("put_object", {}, where | {"Body": b"x", "ContentType": "image/webp"})
        bucket.add_response("get_object", {"Body": io.BytesIO(b"x")}, where)
        bucket.add_client_error("get_object", "NoSuchKey", http_status_code=404)
        bucket.add_client_error("get_object", "AccessDenied", http_status_code=403)
        storage.put("a.webp", b"x")
        assert storage.get("a.webp") == b"x"
        assert storage.get("a.webp") is None
        with pytest.raises(StorageError):
            storage.get("a.webp")
