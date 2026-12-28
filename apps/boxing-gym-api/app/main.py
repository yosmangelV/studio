import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from postgrest.exceptions import APIError
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.students.router import router as students_router
from app.payments.router import router as payments_router
from app.payments.router import students_router as payments_students_router
from app.gym_profile.router import router as gym_profile_router

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(students_router, prefix="/students", tags=["students"])
app.include_router(payments_router, prefix="/payments", tags=["payments"])
app.include_router(payments_students_router, prefix="/students", tags=["payments"])
app.include_router(gym_profile_router, prefix="/gym-profile", tags=["gym-profile"])

logger = logging.getLogger(__name__)


@app.exception_handler(APIError)
def database_error_handler(request: Request, exc: APIError) -> JSONResponse:
    # Log only the code and the route: `message` and `details` can include the row (personal data).
    logger.error("Database error %s on %s %s", exc.code, request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


@app.get("/health", tags=["health"])
def health_check():
    return {"status": "ok"}
