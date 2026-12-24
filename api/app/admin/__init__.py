from fastapi import APIRouter, Depends

from app import security
from app.admin import orders

# Everything included here needs a login.
router = APIRouter(prefix="/api/admin", dependencies=[Depends(security.require_admin)])
router.include_router(security.session_router)
router.include_router(orders.router)
