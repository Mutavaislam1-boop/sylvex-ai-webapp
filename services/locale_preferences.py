"""Interface locale stored in the existing canonical SYLVEX user profile.

Callers must obtain storage_id from authenticated account identity, never
from an untrusted request parameter. This module does not create users,
change financial values, or configure provider/output languages.
"""
import json
import re
from pathlib import Path


_MANIFEST = json.loads(Path(__file__).with_name("languages.json").read_text(encoding="utf-8"))
DEFAULT_LANGUAGE = _MANIFEST["default"]
LANGUAGES = tuple(item["code"] for item in _MANIFEST["languages"])
_CODES = {code.lower(): code for code in LANGUAGES}
_ALIASES = _MANIFEST["aliases"]


def normalize_language(value, *, strict=False):
    key = value.strip().lower().replace("_", "-") if isinstance(value, str) else ""
    valid_tag = bool(re.fullmatch(r"[a-z]{2,3}(?:-[a-z0-9]{2,8})*", key))
    code = (_CODES.get(key) or _ALIASES.get(key)) if valid_tag else None
    if not code and valid_tag:
        # Region variants share one interface translation. All Chinese
        # variants use the supported Simplified Chinese interface.
        primary = key.split("-", 1)[0]
        code = _CODES.get(primary) or _ALIASES.get(primary)
    if code:
        return code
    if strict:
        raise ValueError("unsupported_language")
    return DEFAULT_LANGUAGE


READ_LANGUAGE_SQL = "SELECT language_code FROM users WHERE telegram_id = %s"
WRITE_LANGUAGE_SQL = "UPDATE users SET language_code = %s WHERE telegram_id = %s"


def read_language(connect, storage_id):
    conn = connect()
    try:
        cur = conn.cursor()
        try:
            cur.execute(READ_LANGUAGE_SQL, (int(storage_id),))
            row = cur.fetchone()
            return normalize_language(row[0] if row else None)
        finally:
            cur.close()
    finally:
        conn.close()


def write_language(connect, storage_id, language):
    code = normalize_language(language, strict=True)
    conn = connect()
    try:
        cur = conn.cursor()
        try:
            cur.execute(WRITE_LANGUAGE_SQL, (code, int(storage_id)))
            if cur.rowcount != 1:
                raise LookupError("account_not_found")
            conn.commit()
        finally:
            cur.close()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    return code
