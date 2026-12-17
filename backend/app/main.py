import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import abdm, audit, auth, consents, emergency, health, patients, policy, records, zkp
from app.core.config import get_settings
from app.core.rate_limit import RateLimitMiddleware
from app.db.database import init_db
from app.member2.router import router as member2_router
from app.member2.store import Member2Error, member2_store

logger = logging.getLogger("medivault")


def create_app() -> FastAPI:
    settings = get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        Path(settings.STORAGE_DIR).mkdir(parents=True, exist_ok=True)
        init_db()
        # Auto-seed the Member 2 in-memory ABDM locker store on every startup.
        member2_store.reset_and_seed()
        yield

    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        lifespan=lifespan,
        description=(
            "Privacy-first patient-controlled health locker (hackathon prototype). "
            "Includes consent management, selective disclosure, ZKP threshold proofs, "
            "tamper-evident hash-chain audit logs, and simulated emergency access."
        ),
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        # Allow any local dev frontend port (Vite/React/Next.js) during the demo.
        allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(RateLimitMiddleware)

    for router in (
        health.router,
        auth.router,
        patients.router,
        records.router,
        consents.router,
        zkp.router,
        audit.router,
        policy.router,
        emergency.router,
        abdm.router,
        member2_router,
    ):
        app.include_router(router)

    @app.exception_handler(Member2Error)
    async def _member2_error(request: Request, exc: Member2Error):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @app.exception_handler(Exception)
    async def _unhandled_exception(request: Request, exc: Exception):
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(status_code=500, content={"detail": "Internal server error"})

    return app


app = create_app()
