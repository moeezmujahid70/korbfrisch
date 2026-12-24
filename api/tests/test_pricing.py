import pytest

from app.pricing import price_per_kg_cents


@pytest.mark.parametrize(
    "price,pack,expected", [(799, 1000, 799), (1299, 5000, 260), (179, 50, 3580)]
)
def test_price_per_kg(price, pack, expected):
    assert price_per_kg_cents(price, pack) == expected


def test_exact_half_cent_rounds_up():
    assert price_per_kg_cents(1, 400) == 3
