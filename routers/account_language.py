"""Authenticated interface-language preference shared by all SYLVEX clients."""
import asyncio
import os

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from db_pool import db_connect
from services.locale_preferences import read_language, write_language


router = APIRouter()
_PRIVATE_HEADERS = {"Cache-Control": "no-store", "Vary": "Cookie, X-Telegram-Init-Data"}


def _connect():
    url = os.getenv("DATABASE_URL") or os.getenv("DATABASE_PUBLIC_URL")
    if not url:
        raise RuntimeError("language_storage_unavailable")
    return db_connect(url)


def _storage_id(request):
    # SecurityMiddleware resolves signed Telegram identity or the web
    # session to the same canonical users row. Never read a client owner id.
    if getattr(request.state, "auth_kind", None) not in ("telegram", "web"):
        return None
    value = getattr(request.state, "telegram_id", None)
    if isinstance(value, bool) or not isinstance(value, int) or value == 0:
        return None
    return value


def _response(body, status=200):
    return JSONResponse(body, status_code=status, headers=_PRIVATE_HEADERS)


@router.get("/api/account/language")
async def get_account_language(request: Request):
    storage_id = _storage_id(request)
    if storage_id is None:
        return _response({"ok": False, "error": "not_authenticated"}, 401)
    try:
        code = await asyncio.to_thread(read_language, _connect, storage_id)
    except Exception:
        return _response({"ok": False, "error": "language_unavailable"}, 503)
    return _response({"ok": True, "language": code})


@router.post("/api/account/language")
async def set_account_language(request: Request):
    storage_id = _storage_id(request)
    if storage_id is None:
        return _response({"ok": False, "error": "not_authenticated"}, 401)
    try:
        payload = await request.json()
    except (ValueError, UnicodeDecodeError):
        return _response({"ok": False, "error": "invalid_json"}, 400)
    if not isinstance(payload, dict) or not isinstance(payload.get("language"), str):
        return _response({"ok": False, "error": "unsupported_language"}, 400)
    try:
        code = await asyncio.to_thread(write_language, _connect, storage_id, payload["language"])
    except ValueError:
        return _response({"ok": False, "error": "unsupported_language"}, 400)
    except LookupError:
        return _response({"ok": False, "error": "account_not_found"}, 404)
    except Exception:
        return _response({"ok": False, "error": "language_unavailable"}, 503)
    return _response({"ok": True, "language": code})
