"""Renew expired references only from the authenticated account's outputs.

The submitted URL or its old signature is never proof of ownership. Look up
the exact storage key in server-owned output columns, not prompts or input
references, before issuing another media capability.
"""
import json
import os
import time
from urllib.parse import parse_qs, quote, urlencode, urlsplit

from db_pool import db_connect
from services.media_access import media_key, sign_media_url, valid_media_url
from services.security import SecurityError


OUTPUT_FIELDS = frozenset({
    'image_url', 'images', 'image_urls', 'video_url', 'videos', 'audio_url',
    'audio_urls', 'audios', 'music_url', 'file_url', 'files', 'document_url',
    'url', 'result_url', 'full_url', 'thumbnail_url', 'thumb_url', 'thumbnails',
    'svg_url', 'svg_download_url', 'svg_urls', 'cover_url', 'artwork_url',
})
MESSAGE_COLUMNS = ('image_url', 'images_json', 'thumb_url', 'thumbnails_json',
                   'video_url', 'videos_json', 'audio_url', 'audios_json', 'response_json')


def _strings(value):
    if isinstance(value, str):
        yield value
    elif isinstance(value, list):
        for item in value:
            yield from _strings(item)
    elif isinstance(value, dict):
        for item in value.values():
            yield from _strings(item)


def _json(value):
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value or 'null')
    except (ValueError, TypeError):
        return None


def _result_keys(value):
    result = _json(value)
    if not isinstance(result, dict):
        return set()
    return {key for field in OUTPUT_FIELDS for url in _strings(result.get(field))
            if (key := media_key(url))}


def owned_output_keys(owner, keys, database_url):
    """Parameterised, owner-scoped candidate queries followed by exact matching."""
    patterns = ['%' + key.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'
                for key in sorted(keys)]
    found = set()
    conn = db_connect(database_url)
    try:
        with conn:
            with conn.cursor() as cur:
                candidates = ' OR '.join(column + '::text LIKE ANY(%s)' for column in MESSAGE_COLUMNS)
                cur.execute('SELECT ' + ','.join(MESSAGE_COLUMNS) +
                            ' FROM prostudio_messages WHERE telegram_id=%s AND (' + candidates + ')',
                            (int(owner), *([patterns] * len(MESSAGE_COLUMNS))))
                for row in cur.fetchall():
                    for index, value in enumerate(row[:-1]):
                        values = _json(value) if MESSAGE_COLUMNS[index].endswith('_json') else value
                        found.update(key for url in _strings(values) if (key := media_key(url)))
                    found.update(_result_keys(row[-1]))
                # Grid and completed jobs whose history delivery is pending
                # also retain server-owned outputs in their durable job row.
                cur.execute('SELECT result_json, response_json FROM prostudio_generation_jobs '
                            "WHERE telegram_id=%s AND status='completed' AND "
                            '(result_json::text LIKE ANY(%s) OR response_json::text LIKE ANY(%s))',
                            (int(owner), patterns, patterns))
                for result, response in cur.fetchall():
                    found.update(_result_keys(result))
                    found.update(_result_keys(response))
    finally:
        conn.close()
    return found & set(keys)


def _refresh_live_reference(url):
    """Refresh the object download signature without extending its capability.

    A cached URL may retain a valid SYLVEX capability after its R2 signature
    expires. Its existing expiry remains the upper bound on renewed access.
    """
    parsed = urlsplit(url)
    query = parse_qs(parsed.query)
    if not query.get('media_exp') and parsed.fragment:
        query = parse_qs(parsed.fragment)
    capability = {field: query[field][0] for field in ('media_exp', 'media_sig')}
    remaining = max(1, int(capability['media_exp']) - int(time.time()))
    key = media_key(url)
    from services.storage import presigned_get_url
    try:
        # The storage helper has a 60-second minimum. Keep shorter-lived
        # capabilities on the proxy, which enforces their exact expiry.
        direct = presigned_get_url(key, expires_in=remaining) if remaining >= 60 else ''
    except Exception:
        direct = ''
    if direct:
        return direct + '#' + urlencode(capability)
    base = os.getenv('WEBAPP_URL', '').rstrip('/')
    return base + '/api/public/storage/' + quote(key, safe='/') + '?' + urlencode(capability)


def renew_history_references(value, owner):
    strings = list(_strings(value))
    allowed = {media_key(url): url for url in strings if valid_media_url(url)}
    allowed = {key: _refresh_live_reference(url) for key, url in allowed.items()}
    expired = {key for url in strings if (key := media_key(url)) and key not in allowed}
    if expired:
        database_url = os.getenv('DATABASE_URL') or os.getenv('DATABASE_PUBLIC_URL')
        if database_url and owner:
            try:
                owned = owned_output_keys(owner, expired, database_url)
            except Exception as exc:
                raise SecurityError('history_media_unavailable', 503) from exc
            allowed.update({key: sign_media_url(key) for key in owned})
    if not allowed:
        return value

    def replace(item):
        if isinstance(item, str):
            return allowed.get(media_key(item), item)
        if isinstance(item, list):
            return [replace(child) for child in item]
        if isinstance(item, dict):
            return {key: replace(child) for key, child in item.items()}
        return item

    return replace(value)
