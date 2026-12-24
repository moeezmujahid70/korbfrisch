from fastapi import FastAPI

from app import catalogue, orders

app = FastAPI(title="Korbfrisch API")
app.include_router(catalogue.router)
app.include_router(orders.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
