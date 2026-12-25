import re
import unicodedata
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.catalogue import OptionOut, ProductOut
from app.db import get_session
from app.images import (
    MAX_BYTES,
    BadImage,
    Storage,
    StorageError,
    delete_photo,
    get_storage,
    process,
)
from app.models import Product, ProductOption
from app.orders import Id, OptionalText, RequiredText, refuse

router = APIRouter(prefix="/products")
DbSession = Annotated[Session, Depends(get_session)]


class OptionIn(BaseModel):
    id: Id | None = None
    name_de: OptionalText(60) = None
    name_en: OptionalText(60) = None
    explanation_de: OptionalText(200) = None
    explanation_en: OptionalText(200) = None
    pieces: OptionalText(20) = None
    serves: OptionalText(20) = None
    pack_amount: Annotated[int, Field(ge=1, le=100_000)]
    pack_unit: Literal["g", "ml"]
    pack_approx: bool
    price_cents: Annotated[int, Field(ge=1, le=100_000)]
    available: bool
    hidden: bool
    is_default: bool

    @model_validator(mode="after")
    def named_in_both_languages(self) -> OptionIn:
        if (self.name_de is None) != (self.name_en is None):
            raise ValueError("name the cut in both languages")
        return self


class ProductIn(BaseModel):
    category: Literal["meat", "groceries", "masalas", "meal_boxes"]
    name_de: RequiredText(100)
    name_en: RequiredText(100)
    description_de: RequiredText(300)
    description_en: RequiredText(300)
    origin_de: OptionalText(500) = None
    origin_en: OptionalText(500) = None
    ingredients_de: OptionalText(1000) = None
    ingredients_en: OptionalText(1000) = None
    allergens_de: OptionalText(500) = None
    allergens_en: OptionalText(500) = None
    storage_de: OptionalText(500) = None
    storage_en: OptionalText(500) = None
    available: bool
    hidden: bool
    options: Annotated[list[OptionIn], Field(min_length=1, max_length=20)]

    @field_validator("options")
    @classmethod
    def one_visible_default(cls, options: list[OptionIn]) -> list[OptionIn]:
        defaults = [option for option in options if option.is_default]
        if len(defaults) != 1 or defaults[0].hidden:
            raise ValueError("exactly one visible cut must be the default")
        if len(options) > 1 and any(option.name_de is None for option in options):
            raise ValueError("several cuts need names")
        ids = [option.id for option in options if option.id is not None]
        if len(ids) != len(set(ids)):
            raise ValueError("a cut is listed twice")
        return options


class ProductEdit(ProductIn):
    version: int


class SwitchesIn(BaseModel):
    available: bool = True
    hidden: bool = False


class AdminOptionOut(OptionOut):
    hidden: bool


class AdminProductOut(ProductOut):
    hidden: bool
    version: int
    options: list[AdminOptionOut]


def slugify(name_en: str, taken: set[str]) -> str:
    plain = unicodedata.normalize("NFKD", name_en).encode("ascii", "ignore").decode().lower()
    base = re.sub(r"[^a-z0-9]+", "-", plain).strip("-") or "product"
    slug, count = base, 1
    while slug in taken:
        count += 1
        slug = f"{base}-{count}"
    return slug


def find_product(session: Session, product_id: int, *, lock: bool = False) -> Product:
    query = (
        select(Product)
        .where(Product.id == product_id)
        .options(selectinload(Product.options))
        .execution_options(populate_existing=True)
    )
    product = session.scalar(query.with_for_update() if lock else query)
    if product is None:
        raise HTTPException(404, {"code": "not_found"})
    return product


def apply(session: Session, product: Product, data: ProductIn) -> None:
    for key, value in data.model_dump(exclude={"options", "version"}).items():
        setattr(product, key, value)
    existing = {option.id: option for option in product.options}
    # Only one default may exist at any moment, so the old one is cleared first.
    for option in product.options:
        option.is_default = False
    session.flush()
    for sort, sent in enumerate(data.options):
        if sent.id is None:
            option = ProductOption()
            product.options.append(option)
        else:
            option = existing[sent.id]
        for key, value in sent.model_dump(exclude={"id"}).items():
            setattr(option, key, value)
        option.sort = sort


@router.get("")
def list_products(session: DbSession) -> list[AdminProductOut]:
    products = session.scalars(
        select(Product).options(selectinload(Product.options)).order_by(Product.sort, Product.id)
    )
    return [AdminProductOut.model_validate(product) for product in products]


@router.get("/{product_id}")
def get_product(product_id: Id, session: DbSession) -> AdminProductOut:
    return AdminProductOut.model_validate(find_product(session, product_id))


@router.post("", status_code=201)
def create_product(data: ProductIn, session: DbSession) -> AdminProductOut:
    if any(option.id is not None for option in data.options):
        raise HTTPException(422, {"code": "invalid"})
    last = session.scalar(select(func.coalesce(func.max(Product.sort), -1)))
    product = Product(
        slug=slugify(data.name_en, set(session.scalars(select(Product.slug)))), sort=last + 1
    )
    for key, value in data.model_dump(exclude={"options"}).items():
        setattr(product, key, value)
    session.add(product)
    apply(session, product, data)
    session.commit()
    return AdminProductOut.model_validate(find_product(session, product.id))


@router.put("/{product_id}")
def update_product(product_id: Id, data: ProductEdit, session: DbSession) -> AdminProductOut:
    product = find_product(session, product_id, lock=True)
    if product.version != data.version:
        raise refuse("product_changed")
    existing = {option.id for option in product.options}
    sent = {option.id for option in data.options if option.id is not None}
    if sent - existing:
        raise HTTPException(422, {"code": "invalid"})
    if existing - sent:
        raise refuse("option_missing")  # cuts are hidden, never deleted
    apply(session, product, data)
    product.version += 1
    session.commit()
    return AdminProductOut.model_validate(find_product(session, product_id))


@router.patch("/{product_id}")
def switch_product(product_id: Id, data: SwitchesIn, session: DbSession) -> AdminProductOut:
    product = find_product(session, product_id, lock=True)
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(product, key, value)
    product.version += 1
    session.commit()
    return AdminProductOut.model_validate(find_product(session, product_id))


PhotoStorage = Annotated[Storage, Depends(get_storage)]


def replace_photo(session: Session, storage: Storage, product_id: int, key: str | None) -> None:
    product = find_product(session, product_id, lock=True)
    old, product.image_key = product.image_key, key
    session.commit()
    if old:
        delete_photo(storage, old)


@router.put("/{product_id}/photo")
def upload_photo(
    product_id: Id, photo: UploadFile, session: DbSession, storage: PhotoStorage
) -> AdminProductOut:
    find_product(session, product_id)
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
    replace_photo(session, storage, product_id, key)
    return AdminProductOut.model_validate(find_product(session, product_id))


@router.delete("/{product_id}/photo")
def remove_photo(product_id: Id, session: DbSession, storage: PhotoStorage) -> AdminProductOut:
    replace_photo(session, storage, product_id, None)
    return AdminProductOut.model_validate(find_product(session, product_id))
