import logging

import app.core.startup_check  # noqa: F401  (must run first: logs startup diagnostics)
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.routes.auth import router as auth_router
from app.api.v1.routes.classrooms import admin_router as admin_classrooms_router
from app.api.v1.routes.classrooms import teacher_router as teacher_classrooms_router
from app.api.v1.routes.health import router as health_router
from app.api.v1.routes.quizzes import questions_router, router as quizzes_router, sources_router
from app.api.v1.routes.public_quizzes import attempts_router as public_attempts_router
from app.api.v1.routes.public_quizzes import classrooms_router as public_classrooms_router
from app.api.v1.routes.public_quizzes import leaderboard_router as public_leaderboard_router
from app.api.v1.routes.public_quizzes import router as public_quizzes_router
from app.api.v1.routes.students import router as students_router
from app.api.v1.routes.teachers import router as teachers_router
from app.core.config import get_settings

settings = get_settings()
logging.getLogger("startup").info("App modules imported; ready to serve")
app = FastAPI(
    title="Tarnam Pathshala API",
    version="0.1.0",
    description="API for the Tarnam Pathshala learning platform.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(health_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(admin_classrooms_router, prefix="/api/v1")
app.include_router(teacher_classrooms_router, prefix="/api/v1")
app.include_router(quizzes_router, prefix="/api/v1")
app.include_router(sources_router, prefix="/api/v1")
app.include_router(questions_router, prefix="/api/v1")
app.include_router(students_router, prefix="/api/v1")
app.include_router(public_quizzes_router, prefix="/api/v1")
app.include_router(public_attempts_router, prefix="/api/v1")
app.include_router(public_classrooms_router, prefix="/api/v1")
app.include_router(public_leaderboard_router, prefix="/api/v1")
app.include_router(teachers_router, prefix="/api/v1")
