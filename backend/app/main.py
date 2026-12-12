from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import PROJECT_ROOT, settings
from app.core.database import Base, engine
import app.models  # noqa: F401 - register SQLAlchemy models before create_all
from app.routers.admin_router import router as admin_router
from app.routers.auth_router import router as auth_router
from app.routers.bookmark_router import router as bookmark_router
from app.routers.event_router import router as event_router
from app.routers.organizer_router import router as organizer_router
from app.routers.team_post_router import router as team_post_router


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="myITS Activity API",
    version="0.2.0",
    lifespan=lifespan,
)

has_wildcard_origin = "*" in settings.cors_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    # Never combine wildcard origins with allow_credentials=True.
    allow_credentials=not has_wildcard_origin,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


@app.middleware("http")
async def add_security_headers(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


app.include_router(auth_router)
app.include_router(event_router)
app.include_router(bookmark_router)
app.include_router(team_post_router)
app.include_router(organizer_router)
app.include_router(admin_router)


@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}


frontend_dir = PROJECT_ROOT / "frontend"
if frontend_dir.is_dir():
    app.mount("/", StaticFiles(directory=str(frontend_dir), html=True), name="frontend")
