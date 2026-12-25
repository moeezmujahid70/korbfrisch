"""The look of the emails to customers. The wording is in texts.py.

Email apps ignore most modern CSS, so this uses tables and inline styles. The colours are the
light and dark values from web/app/globals.css. The logo is a picture on the website, and the
name beside it is text, because many apps hide pictures at first.
"""

import html
import re

from app import texts
from app.config import settings
from app.models import Order

PAGE = """\
<!DOCTYPE html>
<html lang="{locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>{title}</title>
<style>
@media (prefers-color-scheme: dark) {{
  .page {{ background: #1b121d !important; }}
  .card {{ background: #291c2c !important; border-color: #463549 !important; }}
  .head, .button {{ background: #7b3b7f !important; }}
  .box {{ background: #3f2943 !important; }}
  .ink {{ color: #f6eee4 !important; }}
  .muted {{ color: #c6b6c6 !important; }}
  .strong {{ color: #e9c6e8 !important; }}
  .row {{ border-color: #463549 !important; }}
}}
</style>
</head>
<body class="page" style="margin:0;padding:0;background:#fbf5e8">
<div style="display:none;max-height:0;overflow:hidden">{preview}</div>
<table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" \
style="background:#fbf5e8;font-family:Figtree,'Helvetica Neue',Helvetica,Arial,sans-serif">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" \
style="max-width:520px;background:#ffffff;border:1px solid #ede1cb;border-radius:20px;\
border-collapse:separate;overflow:hidden">
<tr><td class="head" style="padding:20px 24px;background:#4b1e4e">
<a href="{shop}" style="color:#ffffff;font-size:22px;font-weight:800;text-decoration:none">\
<img src="{logo}" width="36" height="36" alt="" \
style="border:0;margin-right:10px;vertical-align:middle">\
<span style="vertical-align:middle">Korbfrisch</span></a>
</td></tr>
<tr><td style="padding:28px 24px 32px">
{content}
</td></tr>
</table>
<p style="margin:20px 0 0;font-size:16px;line-height:24px">\
<a class="muted" href="{shop}" style="color:#5e5060">{shop_name}</a></p>
</td></tr>
</table>
</body>
</html>
"""
TITLE = (
    '<h1 class="ink" style="margin:0;color:#261a28;font-size:24px;line-height:32px;'
    'font-weight:800">{}</h1>'
)
CODE = (
    '<p class="box strong" style="margin:20px 0;padding:20px 8px;background:#f4e9f2;'
    "color:#4b1e4e;border-radius:12px;font-size:36px;line-height:44px;font-weight:800;"
    'letter-spacing:6px;text-align:center">{}</p>'
)
NOTE = (
    '<p class="muted" style="margin:8px 0 0;color:#5e5060;font-size:16px;line-height:24px">{}</p>'
)
DEMO = (
    '<p style="margin:0 0 12px"><span style="padding:4px 12px;background:#fdecc0;color:#573900;'
    'border-radius:12px;font-size:16px;font-weight:700">DEMO</span></p>'
)
ROW = (
    '<tr><td class="row muted" style="padding:14px 12px 14px 0;border-bottom:1px solid #ede1cb;'
    'color:#5e5060;font-size:16px;line-height:24px;vertical-align:top">{}</td>'
    '<td class="row ink" align="right" style="padding:14px 0;border-bottom:1px solid #ede1cb;'
    'color:#261a28;font-size:16px;line-height:24px;font-weight:700">{}</td></tr>'
)
BUTTON = (
    '<a class="button" href="{}" style="display:block;margin-top:28px;padding:16px 20px;'
    "background:#4b1e4e;color:#ffffff;border-radius:28px;font-size:18px;line-height:24px;"
    'font-weight:700;text-align:center;text-decoration:none">{}</a>'
)


def _fill(part: str, *values: str) -> str:
    return part.format(*map(html.escape, values))


def _page(locale: str, title: str, preview: str, content: list[str]) -> str:
    return PAGE.format(
        locale=locale,
        title=html.escape(title),
        preview=html.escape(preview),
        shop=html.escape(f"{settings.shop_url}/{locale}"),
        shop_name=html.escape(settings.shop_url.split("://")[-1]),
        logo=html.escape(f"{settings.shop_url}/email-logo.png"),
        content="\n".join(content),
    )


def login_code(code: str, locale: str) -> str:
    _, title, notes = texts.LOGIN_CODE[locale]
    parts = [_fill(TITLE, title), _fill(CODE, code)]
    return _page(locale, title, notes[0], parts + [_fill(NOTE, note) for note in notes])


def confirmation(order: Order) -> str:
    title, facts, link_text, link = texts.confirmation_parts(order)
    rows = "\n".join(_fill(ROW, *fact) for fact in facts)
    parts = [DEMO] if order.demo else []
    heading = _fill(TITLE, f"{title}.")
    parts += [
        re.sub(r"KF-\d+", r'<span style="white-space:nowrap">\g<0></span>', heading),
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="margin-top:16px">\n{rows}\n</table>',
        _fill(BUTTON, link, link_text),
    ]
    return _page(order.locale, title, ": ".join(facts[0]), parts)
