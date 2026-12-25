from fastapi import APIRouter, Depends

from app import security
from app.admin import (
    alerts,
    butcher,
    coupons,
    customers,
    delivery,
    info,
    launch,
    messages,
    orders,
    products,
    reports,
)

# Everything included here needs a login.
router = APIRouter(prefix="/api/admin", dependencies=[Depends(security.require_admin)])
router.include_router(security.session_router)
router.include_router(orders.router)
router.include_router(products.router)
router.include_router(delivery.router)
router.include_router(info.router)
router.include_router(messages.router)
router.include_router(launch.router)
router.include_router(alerts.router)
router.include_router(butcher.router)
router.include_router(reports.router)
router.include_router(customers.router)
router.include_router(coupons.router)
