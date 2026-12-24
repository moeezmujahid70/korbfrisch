# Korbfrisch

Halal meat and groceries, delivered fresh in Nuremberg. See `project.md` for the business and `docs/` for designs and plans.

## Local setup

Needs [uv](https://docs.astral.sh/uv/), pnpm, Node and Postgres 18 (`brew install postgresql@18`).

```sh
scripts/db.sh start              # project-only database on port 5433

cd api
cp .env.example .env
uv sync
uv run alembic upgrade head
uv run python -m app.seed        # demo products, safe to repeat
uv run uvicorn app.main:app --reload
```

In a second terminal:

```sh
cd web
pnpm install
pnpm dev                         # http://localhost:3000
```

## Checks

```sh
cd api && uv run pytest && uv run ruff check .
cd web && pnpm test && pnpm lint && pnpm typecheck
cd web && pnpm exec playwright install chromium   # once
cd web && pnpm e2e                                # full orders on a 360 px phone
```

API tests use the `korbfrisch_test` database, browser tests use `korbfrisch_e2e_test`. Neither touches your local shop data.

See `docs/deploy.md` for hosting.
