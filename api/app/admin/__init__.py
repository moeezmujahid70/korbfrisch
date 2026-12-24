from fastapi import APIRouter, Depends

from app import security

# Everything included here needs a login.
router = APIRouter(prefix="/api/admin", dependencies=[Depends(security.require_admin)])
router.include_router(security.session_router)
