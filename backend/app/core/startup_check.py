"""Startup diagnostics, imported first by app.main so failures show up in Cloud Run logs.

Logs which settings are present (never their values) and the exact error if
configuration or the database URL is invalid.
"""

import logging
import os
import sys

logging.basicConfig(level=logging.INFO, format="%(levelname)s [%(name)s] %(message)s", stream=sys.stdout)
logger = logging.getLogger("startup")

REQUIRED = ["DATABASE_URL", "SUPABASE_URL"]
OPTIONAL = [
    "SUPABASE_SECRET_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_JWT_SECRET",
    "SUPABASE_JWT_ISSUER",
    "CORS_ORIGINS",
    "QUIZ_AI_API_KEY",
    "OCR_AI_API_KEY",
]


def _check() -> None:
    logger.info("Starting API: PORT=%s python=%s", os.environ.get("PORT"), sys.version.split()[0])
    for name in REQUIRED + OPTIONAL:
        state = "set" if os.environ.get(name) else "MISSING"
        level = logging.ERROR if state == "MISSING" and name in REQUIRED else logging.INFO
        logger.log(level, "env %s: %s", name, state)

    try:
        from app.core.config import get_settings

        settings = get_settings()
        logger.info("Settings loaded OK")

        from sqlalchemy.engine import make_url

        url = make_url(settings.database_url)
        logger.info(
            "Database URL parsed: driver=%s host=%s port=%s database=%s",
            url.drivername,
            url.host,
            url.port,
            url.database,
        )
    except Exception:
        logger.exception("Startup configuration check FAILED")
        raise


_check()
