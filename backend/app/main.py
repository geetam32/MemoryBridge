import logging
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_v1_router
from app.core.config import settings
from app.core.errors import register_exception_handlers

app = FastAPI(title=f"{settings.APP_NAME} API", version="0.1.0")

register_exception_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-Id", "X-Session-Token"],
)


class _AccessLogPathFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        # Uvicorn access logs supply path (including query) as the third argument.
        if isinstance(record.args, tuple) and len(record.args) == 5:
            client, method, path, version, status = record.args
            if isinstance(path, str):
                record.args = (client, method, path.partition("?")[0], version, status)
        return True


logging.getLogger("uvicorn.access").addFilter(_AccessLogPathFilter())


@app.middleware("http")
async def reject_duplicate_credentials(request: Request, call_next):
    if (len(request.headers.getlist("x-session-token")) > 1
            or len(request.headers.getlist("authorization")) > 1
            or len(request.query_params.getlist("token")) > 1):
        return JSONResponse(status_code=400, headers={"Cache-Control": "no-store"}, content={
            "error": {
                "code": "CONFLICTING_CREDENTIALS",
                "message": "Multiple credentials supplied.",
                "request_id": str(uuid4()),
            }
        })
    response = await call_next(request)
    if ("/sessions/" in request.url.path or "/conversation/" in request.url.path
            or request.query_params.get("token") is not None):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
    return response


app.include_router(api_v1_router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "app": settings.APP_NAME}
