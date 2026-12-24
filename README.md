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

## Checks

```sh
cd api && uv run pytest && uv run ruff check .
```

Tests use the `korbfrisch_test` database and undo their changes.
