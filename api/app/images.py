"""Product photos: checked, resized, stripped of metadata and stored privately."""

import io
import logging
import os
import re
import uuid
from functools import lru_cache
from pathlib import Path
from threading import Lock
from typing import Annotated, Protocol

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile
from PIL import Image, ImageCms, ImageOps
from pillow_heif import register_heif_opener

from app.config import settings

register_heif_opener()

router = APIRouter(prefix="/api/images")
log = logging.getLogger(__name__)

MAX_BYTES = 15 * 1024 * 1024
MAX_PIXELS = 60_000_000  # iPhones take photos with up to 48 megapixels
WIDTHS = {"small": 400, "large": 1200}
NAME = re.compile(r"[0-9a-f]{32}-(?:small|large)\.webp")

# process() checks the size itself, before any pixel is decoded.
Image.MAX_IMAGE_PIXELS = None
# Decoding a large photo needs a lot of memory, so photos wait for each other.
_one_at_a_time = Lock()


class BadImage(Exception):
    pass


class StorageError(Exception):
    pass


def _to_srgb(image: Image.Image) -> Image.Image:
    """Phone photos often use a wider colour range and look pale without this."""
    profile = image.info.get("icc_profile")
    if profile and image.mode in ("RGB", "CMYK", "L"):
        try:
            return ImageCms.profileToProfile(
                image,
                ImageCms.ImageCmsProfile(io.BytesIO(profile)),
                ImageCms.createProfile("sRGB"),
                outputMode="RGB",
            )
        except ImageCms.PyCMSError, OSError:
            pass  # a broken profile only costs some colour accuracy
    return image.convert("RGB")


def process(data: bytes) -> dict[str, bytes]:
    with _one_at_a_time:
        try:
            # The type comes from the content, never from the file name.
            image = Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP", "HEIF"])
            if image.width * image.height > MAX_PIXELS:
                raise BadImage
            image.draft("RGB", (WIDTHS["large"] * 2, WIDTHS["large"] * 2))
            image = ImageOps.exif_transpose(image)
            if image.has_transparency_data:
                image = image.convert("RGBA")
                white = Image.new("RGBA", image.size, "white")
                image = Image.alpha_composite(white, image)
            image = _to_srgb(image)
            return {size: _webp(image, width) for size, width in WIDTHS.items()}
        except BadImage:
            raise
        except Exception as error:
            # Decoders fail in many ways on broken files. All of them mean the same here.
            raise BadImage from error


def _webp(image: Image.Image, width: int) -> bytes:
    if image.width > width:
        height = max(1, round(image.height * width / image.width))
        image = image.resize((width, height), Image.Resampling.LANCZOS)
    clean = Image.new("RGB", image.size)  # carries no location or other metadata
    clean.paste(image)
    out = io.BytesIO()
    clean.save(out, "WEBP", quality=80)
    return out.getvalue()


class Storage(Protocol):
    def put(self, name: str, data: bytes) -> None: ...
    def get(self, name: str) -> bytes | None: ...
    def delete(self, name: str) -> None: ...


class FolderStorage:
    """For local use and tests."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder

    def put(self, name: str, data: bytes) -> None:
        try:
            self.folder.mkdir(parents=True, exist_ok=True)
            (self.folder / name).write_bytes(data)
        except OSError as error:
            raise StorageError from error

    def get(self, name: str) -> bytes | None:
        try:
            return (self.folder / name).read_bytes()
        except FileNotFoundError:
            return None

    def delete(self, name: str) -> None:
        (self.folder / name).unlink(missing_ok=True)


class BucketStorage:
    def __init__(self) -> None:
        import boto3
        import botocore.session
        from botocore.config import Config

        # Only the shop's own settings count, not the AWS files of whoever runs this.
        session = botocore.session.get_session()
        session.set_config_variable("config_file", os.devnull)
        session.set_config_variable("credentials_file", os.devnull)
        self.bucket = settings.photo_bucket
        self.client = boto3.Session(botocore_session=session).client(
            "s3",
            endpoint_url=settings.photo_bucket_endpoint,
            region_name=settings.photo_bucket_region,
            aws_access_key_id=settings.photo_bucket_key_id,
            aws_secret_access_key=settings.photo_bucket_secret,
            config=Config(
                connect_timeout=5,
                read_timeout=20,
                retries={"max_attempts": 2},
                s3={"addressing_style": settings.photo_bucket_url_style},
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required",
            ),
        )

    def _call(self, method: str, name: str, **options):
        from botocore.exceptions import BotoCoreError, ClientError

        try:
            return getattr(self.client, method)(Bucket=self.bucket, Key=name, **options)
        except ClientError as error:
            if error.response.get("Error", {}).get("Code") in ("NoSuchKey", "404"):
                return None
            raise StorageError from error
        except BotoCoreError as error:
            raise StorageError from error

    def put(self, name: str, data: bytes) -> None:
        self._call("put_object", name, Body=data, ContentType="image/webp")

    def get(self, name: str) -> bytes | None:
        found = self._call("get_object", name)
        return found["Body"].read() if found else None

    def delete(self, name: str) -> None:
        self._call("delete_object", name)


@lru_cache
def get_storage() -> Storage:
    return BucketStorage() if settings.photo_bucket else FolderStorage(Path(settings.upload_dir))


def save_photo(storage: Storage, photo: UploadFile) -> str:
    """Stores an uploaded photo under a new key."""
    data = photo.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, {"code": "too_large"})
    key = uuid.uuid4().hex
    try:
        for size, content in process(data).items():
            storage.put(f"{key}-{size}.webp", content)
    except BadImage:
        raise HTTPException(422, {"code": "bad_image"}) from None
    except StorageError:
        raise HTTPException(502, {"code": "storage"}) from None
    return key


def delete_photo(storage: Storage, key: str) -> None:
    """Nothing uses it any more, so a failure only leaves a small file behind."""
    for size in WIDTHS:
        try:
            storage.delete(f"{key}-{size}.webp")
        except StorageError, OSError:
            log.warning("Could not delete an old photo")


@router.get("/{name}", response_class=Response)
def get_image(name: str, storage: Annotated[Storage, Depends(get_storage)]) -> Response:
    if not NAME.fullmatch(name):
        raise HTTPException(404)
    try:
        data = storage.get(name)
    except StorageError:
        raise HTTPException(502, {"code": "storage"}) from None
    if data is None:
        raise HTTPException(404)
    # Every upload gets a new name, so a cached photo is never out of date.
    return Response(
        data,
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
