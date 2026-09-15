from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.admin.routes import router as admin_router
from app.api.dictionary import router as dictionary_router
from app.api.ocr import router as ocr_router
from app.api.products import router as products_router
from app.api.users import router as users_router
from app.config import get_settings
from app.services.off_client import OffClient


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.off_client = OffClient()
    yield
    await app.state.off_client.aclose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Состав API", version="0.1.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    for router in (products_router, users_router, dictionary_router, ocr_router):
        app.include_router(router, prefix="/api/v1")
    app.include_router(admin_router)

    settings.media_dir.mkdir(parents=True, exist_ok=True)
    app.mount(settings.media_base_url, StaticFiles(directory=settings.media_dir), name="media")

    @app.get("/health", tags=["service"])
    async def health():
        return {"status": "ok"}

    return app


app = create_app()
