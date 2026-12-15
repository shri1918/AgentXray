from fastapi import APIRouter

from app.api.analytics import router as analytics_router
from app.api.auth import router as auth_router
from app.api.health import router as health_router
from app.api.organizations import router as organizations_router
from app.api.projects import router as projects_router
from app.api.proxy import router as proxy_router
from app.api.spans import router as spans_router
from app.api.traces import router as traces_router
from app.api.websocket import router as websocket_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(organizations_router)
api_router.include_router(projects_router)
api_router.include_router(proxy_router)
api_router.include_router(spans_router)
api_router.include_router(traces_router)
api_router.include_router(websocket_router)
api_router.include_router(analytics_router)
