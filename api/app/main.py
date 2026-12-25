from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

from app import (
    account,
    admin,
    catalogue,
    coupons,
    images,
    messages,
    notifications,
    orders,
    security,
)
from app.body_limit import BodyLimit


@asynccontextmanager
async def lifespan(app: FastAPI):
    with notifications.sending():
        yield


app = FastAPI(title="Korbfrisch API", lifespan=lifespan)
app.include_router(catalogue.router)
app.include_router(orders.router)
app.include_router(coupons.router)
app.include_router(messages.router)
app.include_router(images.router)
app.include_router(account.router)
app.include_router(security.login_router)
app.include_router(admin.router)


@app.middleware("http")
async def keep_private_answers_private(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith(("/api/admin", "/api/account")):
        response.headers["Cache-Control"] = "no-store"
    return response


app.add_middleware(BodyLimit)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
