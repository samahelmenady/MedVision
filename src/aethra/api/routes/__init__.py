"""Aggregated FastAPI v1 router for health, analysis, comparison, reports, and chat."""

from __future__ import annotations

from fastapi import APIRouter

from aethra.api.routes.analyses import router as analyses_router
from aethra.api.routes.chat import router as chat_router
from aethra.api.routes.health import router as health_router
from aethra.api.routes.reports import router as reports_router

router = APIRouter(tags=["aethra-v1"])
router.include_router(health_router)
router.include_router(analyses_router)
router.include_router(reports_router)
router.include_router(chat_router)

__all__ = ["router"]
