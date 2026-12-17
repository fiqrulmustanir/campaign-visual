"""Application defaults, shared by development, production, and tests."""

import os
from datetime import timedelta
from pathlib import Path


def read_dotenv():
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if not env_path.is_file():
        return {}
    values = {}
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            values[key] = value
    return values


def _load_dotenv():
    for key, value in read_dotenv().items():
        os.environ.setdefault(key, value)


_load_dotenv()


class Config:
    MAX_CONTENT_LENGTH = 8 * 1024 * 1024
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-kuponku-change-in-production")
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    PERMANENT_SESSION_LIFETIME = timedelta(days=7)

    GOOGLE_SHEETS_URL = os.environ.get("GOOGLE_SHEETS_URL", "")
    HISTORY_APPS_SCRIPT_URL = os.environ.get("HISTORY_APPS_SCRIPT_URL", "")

    # Akun login berbasis environment variable (Admin 1 akun, Sales bisa banyak)
    ADMIN_ACCOUNT = os.environ.get("ADMIN_ACCOUNT", "")
    ADMIN_ACCOUNTS = os.environ.get("ADMIN_ACCOUNTS", "")
    ADMIN_USERNAME = os.environ.get("ADMIN_USERNAME", "")
    ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")
    ADMIN_NAME = os.environ.get("ADMIN_NAME", "Admin")
    SALES_ACCOUNTS = os.environ.get("SALES_ACCOUNTS", "")
    AUTH_DISABLED = os.environ.get("AUTH_DISABLED", "").lower() in {"1", "true", "yes"}
