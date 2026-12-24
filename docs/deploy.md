# Deploying the demo to Railway

Status: prepared, not deployed yet. Deploying costs money and puts the demo online, so it needs the founder's go-ahead.

Use a **new** Railway project called `korbfrisch`. Put every service in EU West (Amsterdam) from the start, because moving the database later causes downtime.

| Service | Root folder | Config file path | Public address | Variables |
|---|---|---|---|---|
| Postgres | – | – | no | – |
| `api` | `api` | `/api/railway.json` | **no** | `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `PORT=8000`, `DEMO_MODE=true`, `WHATSAPP_NUMBER` |
| `web` | `web` | `/web/railway.json` | yes | `API_URL=http://api.railway.internal:8000` |

- Set the config file path in each service's settings. Railway does not look for it in the root folder by itself, and without it migrations and health checks do not run.
- Set `API_URL` before the first build of `web`. The address is fixed during the build, so changing it needs a new build.
- `WHATSAPP_NUMBER` is digits only with country code. Leave it empty to hide the WhatsApp buttons.
- Run one instance of `api`, because the order limit is kept in memory.

## Demo data

Run `python -m app.seed` in the `api` service once. It adds the demo products and the next 8 delivery days, and never changes existing data. Delivery days run out after about four weeks, so run it again then. The admin panel (plan 2) will replace this.

## Check after deploying

1. The `api` deployment log shows the `alembic upgrade head` step.
2. The demo notice is visible, and the page source contains `noindex`.
3. One test order in each language works on a real phone, including WhatsApp if a number is set.
4. `api` has no public address.
5. Delete the test orders.
