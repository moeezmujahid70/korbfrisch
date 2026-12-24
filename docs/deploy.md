# Deploying the demo to Railway

Status: prepared, not deployed yet. Deploying costs money and puts the demo online, so it needs the founder's go-ahead.

Use a **new** Railway project called `korbfrisch`. Put every service in EU West (Amsterdam) from the start, because moving the database later causes downtime.

| Service | Root folder | Public address | Variables |
|---|---|---|---|
| Postgres | – | no | – |
| `api` | `api` | **no** | `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `PORT=8000`, `DEMO_MODE=true`, `WHATSAPP_NUMBER` |
| `web` | `web` | yes | `API_URL=http://api.railway.internal:8000` |

- Set `API_URL` before the first build of `web`. The address is fixed during the build, so changing it needs a new build.
- `WHATSAPP_NUMBER` is digits only with country code. Leave it empty to hide the WhatsApp buttons.
- Run one instance of `api`, because the order limit is kept in memory.

## Demo data

Run `python -m app.seed` in the `api` service once. It adds the demo products and the next 8 delivery days, and never changes existing data. Delivery days run out after about four weeks, so run it again then. The admin panel (plan 2) will replace this.

## Check after deploying

1. The demo notice is visible, and the page source contains `noindex`.
2. One test order in each language works on a real phone, including WhatsApp if a number is set.
3. `api` has no public address.
4. Delete the test orders.
