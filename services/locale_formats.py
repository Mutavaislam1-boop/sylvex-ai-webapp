"""Display formatting only; inputs, rounding and financial values are unchanged."""
import json
from pathlib import Path
import re

_FORMATS=json.loads(Path(__file__).with_name('locale-formats.json').read_text(encoding='utf-8'))

def _symbols(language=None):
    if language is None:
        from app.bot.locale_context import current_language, context_user_id
        user_id=context_user_id()
        language=current_language(user_id) if user_id is not None else "en"
    return _FORMATS.get(language,_FORMATS['en'])

def _digits(value,symbols):
    return str(value).translate(str.maketrans('0123456789',symbols['digits']))

def number_display(rendered,language=None):
    """Localize an already formatted numeric string without recalculating it."""
    match=re.fullmatch(r'([ +-]*)([0-9][0-9,_]*)(\.[0-9]+)?(%)?',rendered)
    if not match:return rendered
    symbols=_symbols(language)
    integer=match[2].replace(',',symbols.get('group',',')).replace('_',symbols.get('group',','))
    decimal=symbols.get('decimal','.')+match[3][1:] if match[3] else ''
    return _digits(match[1]+integer+decimal+(match[4] or ''),symbols)

def date_display(value,language=None):
    if not value:return '—'
    symbols=_symbols(language)
    return _digits(symbols['date'].format(day=f'{value.day:02d}',month=f'{value.month:02d}',year=f'{value.year:04d}'),symbols)

def clock_display(value,language=None):
    return _digits(value.strftime('%H:%M'),_symbols(language))+' • '+date_display(value,language)
