from fastapi import APIRouter

from app.api.v1.everyday import router as everyday_router
from app.api.v1.auth import router as auth_router
from app.api.v1.calls import router as calls_router
from app.api.v1.celebrations import router as celebrations_router
from app.api.v1.conversation import router as conversation_router
from app.api.v1.family import router as family_router
from app.api.v1.insights import router as insights_router
from app.api.v1.memories import router as memories_router
from app.api.v1.memory_graph import router as memory_graph_router
from app.api.v1.patients import router as patients_router
from app.api.v1.sessions import router as sessions_router
from app.api.v1.videos import router as videos_router

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(everyday_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(patients_router)
api_v1_router.include_router(memories_router)
api_v1_router.include_router(sessions_router)
api_v1_router.include_router(conversation_router)
api_v1_router.include_router(family_router)
api_v1_router.include_router(celebrations_router)
api_v1_router.include_router(calls_router)
api_v1_router.include_router(videos_router)
api_v1_router.include_router(insights_router)
api_v1_router.include_router(memory_graph_router)
