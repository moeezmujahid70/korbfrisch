import re
import unicodedata
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.catalogue import OptionOut, ProductOut
from app.db import get_session
from app.images import Storage, delete_photo, get_storage, save_photo
from app.launch import missing_details
from app.models import Product, ProductOption, Settings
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
    producer_de: OptionalText(500) = None
    producer_en: OptionalText(500) = None
    nutrition_de: OptionalText(1000) = None
    nutrition_en: OptionalText(1000) = None
    available: bool
    hidden: bool
    goes_with: Annotated[list[Id], Field(max_length=4)] = []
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
    # Required, so a form from before it existed cannot erase the matches.
    goes_with: Annotated[list[Id], Field(max_length=4)]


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


def check_details(session: Session, product: Product | ProductIn) -> None:
    """An open shop never shows a product without its required details."""
    # Locked, so the shop cannot open while this change is on its way.
    shop = session.get_one(Settings, 1, with_for_update={"read": True})
    if shop.opened_at is not None and not product.hidden and missing_details(product):
        raise refuse("details_missing")


def check_matches(session: Session, ids: list[int], own_id: int | None = None) -> None:
    found = session.scalar(select(func.count(Product.id)).where(Product.id.in_(ids)))
    if found != len(ids) or own_id in ids:  # also catches an id that is listed twice
        raise HTTPException(422, {"code": "invalid"})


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
    check_matches(session, data.goes_with)
    check_details(session, data)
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
    check_matches(session, data.goes_with, product_id)
    check_details(session, data)
    apply(session, product, data)
    product.version += 1
    session.commit()
    return AdminProductOut.model_validate(find_product(session, product_id))


@router.patch("/{product_id}")
def switch_product(product_id: Id, data: SwitchesIn, session: DbSession) -> AdminProductOut:
    product = find_product(session, product_id, lock=True)
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(product, key, value)
    if data.hidden is False and "hidden" in data.model_fields_set:
        check_details(session, product)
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
    replace_photo(session, storage, product_id, save_photo(storage, photo))
    return AdminProductOut.model_validate(find_product(session, product_id))


@router.delete("/{product_id}/photo")
def remove_photo(product_id: Id, session: DbSession, storage: PhotoStorage) -> AdminProductOut:
    replace_photo(session, storage, product_id, None)
    return AdminProductOut.model_validate(find_product(session, product_id))
