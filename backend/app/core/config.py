from dataclasses import dataclass
import os
from pathlib import Path
import warnings

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(PROJECT_ROOT / ".env")


def _resolve_database_url(raw_url: str) -> str:
    # Keep relative SQLite paths anchored to the project root regardless of CWD.
    if raw_url.startswith("sqlite:///./"):
        relative_path = raw_url.removeprefix("sqlite:///./")
        absolute_path = (PROJECT_ROOT / relative_path).resolve()
        return f"sqlite:///{absolute_path.as_posix()}"
    return raw_url


def _parse_cors_origins(raw_origins: str) -> list[str]:
    return [origin.strip() for origin in raw_origins.split(",") if origin.strip()]


@dataclass(frozen=True)
class Settings:
    database_url: str
    jwt_secret: str
    jwt_algorithm: str
    jwt_expire_minutes: int
    cors_origins: list[str]


def load_settings() -> Settings:
    raw_database_url = os.getenv("DATABASE_URL", "sqlite:///./sinergi_its.db")
    jwt_secret = os.getenv("JWT_SECRET", "").strip()
    if not jwt_secret:
        raise RuntimeError("JWT_SECRET environment variable is required")

    if len(jwt_secret) < 32 or "change-this" in jwt_secret.lower():
        warnings.warn(
            "JWT_SECRET looks weak or uses a placeholder value. "
            "Set a strong random secret (>= 32 characters) in .env before production.",
            UserWarning,
            stacklevel=2,
        )

    try:
        jwt_expire_minutes = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))
    except ValueError as exc:
        raise RuntimeError("JWT_EXPIRE_MINUTES must be a valid integer") from exc
    if jwt_expire_minutes < 1:
        raise RuntimeError("JWT_EXPIRE_MINUTES must be at least 1 minute")
    raw_cors_origins = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5500,http://127.0.0.1:5500,http://localhost:3000,http://127.0.0.1:3000",
    )

    return Settings(
        database_url=_resolve_database_url(raw_database_url),
        jwt_secret=jwt_secret,
        jwt_algorithm="HS256",
        jwt_expire_minutes=jwt_expire_minutes,
        cors_origins=_parse_cors_origins(raw_cors_origins),
    )


settings = load_settings()
