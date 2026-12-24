def price_per_kg_cents(price_cents: int, pack_amount: int) -> int:
    """Price for 1000 g or 1000 ml, rounded half up."""
    return (price_cents * 1000 * 2 + pack_amount) // (pack_amount * 2)
