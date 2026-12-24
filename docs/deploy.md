# Demo on Railway

**Live demo:** https://web-production-a23c37dc.up.railway.app

Project `korbfrisch` in the workspace `cvflow's Projects`, everything in EU West (Amsterdam).

| Service | Public address | Variables |
|---|---|---|
| Postgres | no | set by Railway |
| `api` | **no** | `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `PORT=8000`, `DEMO_MODE=true`, optional `WHATSAPP_NUMBER` |
| `web` | yes | `API_URL=http://api.railway.internal:8000` |

`WHATSAPP_NUMBER` is digits only with country code. While it is missing, the WhatsApp buttons are hidden.

## Service settings

These are set on the services in Railway. A `railway.json` file was read but not applied, so there is none in the repo.

| Setting | `api` | `web` |
|---|---|---|
| Before each deployment | `sh -c "alembic upgrade head && python -m app.seed"` | – |
| Start | `sh -c 'uvicorn app.main:app --host "" --port $PORT --no-access-log'` | `pnpm start` |
| Health check | `/api/health` | `/icon.svg` |

- `--host ""` listens on IPv4 and IPv6. With `::` the health check fails.
- Run one instance of `api`, because the order limit is kept in memory.
- `API_URL` is fixed while `web` is built. After changing it, deploy `web` again.
- **Before real sales, remove `python -m app.seed`** from the `api` setting, so demo products are not added.

## Deploying a new version

Not connected to GitHub yet, so merging does not deploy. From the project folder, after checking that `railway status` shows `korbfrisch`:

```sh
railway up api --path-as-root --service api --environment production
railway up web --path-as-root --service web --environment production
```

Each `api` deployment adds the next 8 delivery days. Without a deployment they run out after about four weeks.
