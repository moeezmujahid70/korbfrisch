# Demo on Railway

**Live demo:** https://web-production-a23c37dc.up.railway.app

Project `korbfrisch` in the workspace `cvflow's Projects`, everything in EU West (Amsterdam).

| Service | Public address | Variables |
|---|---|---|
| Postgres | no | set by Railway |
| `api` | **no** | `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `PORT=8000`, `DEMO_MODE=true`, optional `WHATSAPP_NUMBER`, for the admin panel `ADMIN_PASSWORD_HASH` and the `PHOTO_BUCKET…` variables below |
| `web` | yes | `API_URL=http://api.railway.internal:8000` |

`WHATSAPP_NUMBER` is digits only with country code. While it is missing, the WhatsApp buttons are hidden.

## Admin panel

**Password:** run `cd api && uv run python -m app.security` on your own computer and enter the printed hash in Railway as `ADMIN_PASSWORD_HASH` on `api`. Never put the password or the hash in git or a chat. Without it nobody can log in. Leave `COOKIE_SECURE` unset, so the login cookie only travels over HTTPS.

**Photos:** they are kept in the private Railway bucket `product-photos` in Amsterdam (`ams`). A bucket's region cannot be changed later. These are set on `api`, with the values from the bucket's credentials:

| Variable | Bucket credential |
|---|---|
| `PHOTO_BUCKET` | bucket name |
| `PHOTO_BUCKET_ENDPOINT` | endpoint |
| `PHOTO_BUCKET_REGION` | region |
| `PHOTO_BUCKET_KEY_ID` | access key ID |
| `PHOTO_BUCKET_SECRET` | secret access key |
| `PHOTO_BUCKET_URL_STYLE` | `virtual` or `path`, as the bucket shows. Default `auto`. |

- Set all of them in one step. `api` does not start with a bucket name but no endpoint or keys.
- Without a bucket, photos are stored inside the container and **disappear with the next deployment**.
- Railway does not back up buckets. Keep the original photos on your phone or computer.

## Service settings

These are set on the services in Railway. A `railway.json` file was read but not applied, so there is none in the repo.

| Setting | `api` | `web` |
|---|---|---|
| Before each deployment | `sh -c "alembic upgrade head && python -m app.seed"` | – |
| Start | `sh -c 'uvicorn app.main:app --host "" --port $PORT --no-access-log'` | `pnpm start` |
| Health check | `/api/health` | `/icon.svg` |

- `--host ""` listens on IPv4 and IPv6. With `::` the health check fails.
- Run one instance of `api`, because the limits for orders and logins are kept in memory.
- `API_URL` is fixed while `web` is built. After changing it, deploy `web` again.
- **Before real sales, remove `python -m app.seed`** from the `api` setting, so demo products are not added.

## Deploying a new version

Not connected to GitHub yet, so merging does not deploy. Check that `railway status` in the project folder shows `korbfrisch`. Then deploy a clean copy from git, so that a local `.env` with test settings can never be uploaded:

```sh
P=faf678f4-3c04-4868-8138-215512883ee5   # project korbfrisch
D=$(mktemp -d) && git archive main | tar -x -C "$D" && cd "$D"
railway up api --path-as-root --project "$P" --service api --environment production
railway up web --path-as-root --project "$P" --service web --environment production
```

Each `api` deployment adds the next 8 delivery days. They can also be added in the admin panel under "Delivery". Otherwise they run out after about four weeks.
