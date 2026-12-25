import csv
import io
from datetime import UTC, date, datetime

import pytest

THURSDAY = date(2027, 1, 14)  # the clock in tests is Wednesday 13 January 2027
NEXT_WEEK = date(2027, 1, 19)


@pytest.fixture
def report(admin):
    def load(**filters):
        filters["from"] = filters.pop("start", None)
        answer = admin.get("/api/admin/reports", params={k: v for k, v in filters.items() if v})
        assert answer.status_code == 200, answer.text
        return answer.json()

    return load


@pytest.fixture
def table(admin):
    def load(locale="en", **filters):
        filters["from"] = filters.pop("start", None)
        params = {k: v for k, v in filters.items() if v} | {"locale": locale}
        answer = admin.get("/api/admin/reports/orders.csv", params=params)
        assert answer.status_code == 200, answer.text
        text = answer.content.decode("utf-8-sig")
        return list(csv.reader(io.StringIO(text), delimiter=";" if locale == "de" else ","))

    return load


# One order of the fixture: mutton 16.99, lentils 2.99, delivery 2.00
TOTAL = 2198


def finish(session, order, *prices):
    for item, price in zip(order.items, prices, strict=True):
        item.final_price_cents = price
    order.final_total_cents = 200 + sum(prices)
    session.commit()


def test_a_week_of_orders(report, session, make_order):
    make_order(status="new", phone="+491511")
    make_order(status="confirmed", phone="+491512", source="whatsapp_chat")
    done = make_order(day=THURSDAY, status="delivered", phone="+491513", paid=True)
    finish(session, done, 1800, 299)
    make_order(status="cancelled", phone="+491514")
    make_order(day=NEXT_WEEK, status="confirmed", phone="+491515")
    body = report()
    assert (body["from"], body["to"]) == ("2027-01-11", "2027-01-17")
    assert body["statuses"] == {
        "new": 1,
        "confirmed": 1,
        "packed": 0,
        "delivered": 1,
        "cancelled": 1,
    }
    assert body["sales"] == {
        "orders": 3,
        "total_cents": 2 * TOTAL + 2299,
        "average_cents": 2232,  # 2231.67
        "final_cents": 2299,
        "estimated_cents": 2 * TOTAL,
        "unconfirmed_cents": TOTAL,
        "discount_cents": 0,
    }
    assert body["unpaid"] == {"orders": 1, "total_cents": TOTAL}
    assert body["sources"] == [
        {"source": "website", "orders": 2, "total_cents": TOTAL + 2299},
        {"source": "website_whatsapp", "orders": 0, "total_cents": 0},
        {"source": "whatsapp_chat", "orders": 1, "total_cents": TOTAL},
        {"source": "telegram_chat", "orders": 0, "total_cents": 0},
    ]
    assert body["days"] == [
        {"date": "2027-01-14", "orders": 1, "total_cents": 2299},
        {"date": "2027-01-15", "orders": 2, "total_cents": 2 * TOTAL},
    ]


def test_nothing_sold(report, table, shop):
    body = report()
    assert body["sales"]["total_cents"] == body["sales"]["orders"] == 0
    assert body["sales"]["average_cents"] is None
    assert body["top"] == body["days"] == []
    assert body["customers"] == {"total": 0, "repeat": 0}
    assert len(table()) == 1


@pytest.mark.parametrize(
    "filters, expected",
    [
        ({"period": "today"}, ("2027-01-13", "2027-01-13", 0)),
        ({"period": "week"}, ("2027-01-11", "2027-01-17", 1)),
        ({"period": "month"}, ("2027-01-01", "2027-01-31", 2)),
        (
            {"period": "custom", "start": "2027-01-19", "to": "2027-01-19"},
            ("2027-01-19", "2027-01-19", 1),
        ),
    ],
)
def test_periods(report, make_order, filters, expected):
    make_order()
    make_order(day=NEXT_WEEK)
    body = report(**filters)
    assert (body["from"], body["to"], body["sales"]["orders"]) == expected


def test_order_date_uses_berlin_days(report, make_order):
    # 23:30 on the 12th in UTC is 00:30 on the 13th in Berlin.
    make_order(created_at=datetime(2027, 1, 12, 23, 30, tzinfo=UTC))
    make_order(created_at=datetime(2027, 1, 12, 22, 30, tzinfo=UTC))
    make_order(created_at=datetime(2027, 1, 13, 23, 30, tzinfo=UTC))
    assert report(period="today", by="ordered")["sales"]["orders"] == 1
    assert report(period="week", by="ordered")["sales"]["orders"] == 3


@pytest.mark.parametrize(
    "query",
    [
        "period=custom",
        "period=custom&from=2027-01-15",
        "period=custom&from=2027-01-15&to=2027-01-14",
        "period=year",
        "status=eaten",
    ],
)
@pytest.mark.parametrize("path", ["", "/orders.csv"])
def test_wrong_filters_are_refused(admin, shop, path, query):
    assert admin.get(f"/api/admin/reports{path}?{query}").status_code == 422


def test_best_sellers_use_ordered_names_and_final_prices(report, session, make_order):
    first = make_order(status="delivered")
    first.items[0].quantity = 3
    finish(session, first, 5000, 299)
    make_order(slugs=("mutton",))
    make_order(slugs=("biryani-masala",), status="cancelled")
    first.items[0].product.name_en = "Lamb"
    session.commit()
    top = [(i["name_en"], i["packs"], i["total_cents"]) for i in report()["top"]]
    assert top == [("Mutton", 4, 6699), ("Red lentils", 1, 299)]


def test_repeat_customers(report, make_order):
    make_order(phone="+491511")
    make_order(phone="+491511")
    make_order(phone="+491512")
    make_order(phone="+491512", day=NEXT_WEEK)
    make_order(phone="+491513")
    make_order(phone="+491513", status="cancelled")
    assert report()["customers"] == {"total": 3, "repeat": 2}


@pytest.mark.parametrize(
    "filters",
    [
        {},
        {"status": "delivered"},
        {"status": "cancelled"},
        {"source": "whatsapp_chat"},
        {"paid": "true"},
        {"paid": "false"},
        {"period": "month", "by": "ordered"},
    ],
)
def test_csv_adds_up_to_the_sales_total(report, table, session, make_order, filters):
    make_order()
    finish(session, make_order(status="delivered", paid=True), 1801, 299)
    make_order(status="cancelled")
    make_order(source="whatsapp_chat", day=NEXT_WEEK)
    head, *rows = table(**filters)
    total = sum(round(float(row[head.index("Total")]) * 100) for row in rows)
    if filters.get("status") == "cancelled":
        assert (len(rows), report(**filters)["sales"]["total_cents"]) == (1, 0)
    else:
        assert total == report(**filters)["sales"]["total_cents"]


def test_csv_in_both_languages(table, session, make_order):
    order = make_order(status="delivered", created_at=datetime(2027, 1, 12, 23, 30, tzinfo=UTC))
    finish(session, order, 1800, 299)
    assert table() == [
        (
            "Order,Ordered,Delivery,Status,Source,Payment,Paid,Goods,Delivery fee,Coupon,Discount,"
            "Total,Price"
        ).split(","),
        [
            f"KF-{order.number}",
            "2027-01-13",
            "2027-01-15",
            "Delivered",
            "Website",
            "Cash",
            "no",
            "20.99",
            "2.00",
            "",
            "0.00",
            "22.99",
            "final",
        ],
    ]
    head, row = table("de")
    assert (head[0], row[1], row[7], row[12]) == ("Auftrag", "13.01.2027", "20,99", "endgültig")


def test_csv_has_no_personal_data(admin, make_order):
    order = make_order(name="=HYPERLINK(1)", note="secret note", email="alex@example.com")
    answer = admin.get("/api/admin/reports/orders.csv")
    text = answer.text
    for private in (order.name, order.phone, order.address, order.note, order.email):
        assert private not in text
    assert answer.headers["content-type"] == "text/csv; charset=utf-8"
    assert answer.headers["cache-control"] == "no-store"
    assert (
        answer.headers["content-disposition"]
        == 'attachment; filename="korbfrisch-2027-01-11-2027-01-17.csv"'
    )


@pytest.mark.parametrize("path", ["", "/orders.csv"])
def test_needs_a_login(client, shop, path):
    assert client.get(f"/api/admin/reports{path}").status_code == 401
