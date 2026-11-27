"""Recipient-specific system copy. No payment or generation operations."""
import asyncio
from datetime import date, datetime
import json
import os
from functools import lru_cache
from pathlib import Path
import re

from db_pool import db_connect
from services.locale_preferences import read_language, normalize_language
from services.locale_formats import date_display, number_display


@lru_cache(maxsize=1)
def _messages():
    return json.loads(Path(__file__).with_name('notification-messages.json').read_text(encoding='utf-8'))


# Detect an incomplete package during controlled startup, before any job.
_CATALOG = _messages()
if set(_CATALOG) != {'en','ru','kk','uz','uk','tr','de','fr','es','it','pl','pt','ar','zh-CN'}:
    raise ValueError('notification_language_catalog_incomplete')
if any(set(copy) != set(_CATALOG['en']) for copy in _CATALOG.values()):
    raise ValueError('notification_message_catalog_incomplete')


def translator(storage_id):
    """Resolve one recipient once for this notice; do not cache their choice."""
    try:
        url = os.getenv('DATABASE_URL') or os.getenv('DATABASE_PUBLIC_URL')
        language = read_language(lambda: db_connect(url), int(storage_id)) if url else 'en'
    except Exception:
        language = 'en'
    return for_language(language)


def for_language(language):
    language = normalize_language(language)
    messages = _messages()

    def translate(key, **values):
        template = messages.get(language, {}).get(key) or messages['en'].get(key) or key
        def display(value):
            if isinstance(value, (date, datetime)):
                rendered = date_display(value, language)
                if key == 'subscription.reminder' and isinstance(value, datetime):
                    rendered += ' ' + number_display(value.strftime('%H'), language) + ':' + number_display(value.strftime('%M'), language)
                return rendered
            if isinstance(value, (int, float)) and not isinstance(value, bool):
                return number_display(str(value), language)
            return str(value)
        return re.sub(r'\{([A-Za-z_]\w*)\}',lambda match:display(values[match.group(1)]) if match.group(1) in values else match.group(0),template)

    return translate


async def message(storage_id, key, **values):
    translate = await asyncio.to_thread(translator, storage_id)
    return translate(key, **values)
