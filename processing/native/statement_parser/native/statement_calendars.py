"""Small explicit calendar conversions; no locale or institution inference.

Gregorian-like era calendars only. Hijri/Jalali require a separately evidenced
calendar variant and are deliberately not approximated here.
"""
from datetime import date
import re
import unicodedata

_ERA = re.compile(r'(令和|平成|R|H)\s*(元|\d{1,3})\s*(?:年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日|[./-]\s*(\d{1,2})[./-]\s*(\d{1,2}))', re.I)
_ROC = re.compile(r'(?:民國|民国|ROC)\s*(\d{1,3})\s*(?:年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日|[./-]\s*(\d{1,2})[./-]\s*(\d{1,2}))', re.I)
_BE_PREFIX = re.compile(r'(?:พ\.ศ\.|BE|Buddhist Era)\s*(\d{4})[./-]\s*(\d{1,2})[./-]\s*(\d{1,2})', re.I)
_BE_SUFFIX = re.compile(r'(\d{1,2})[./-](\d{1,2})[./-](\d{4})\s*(?:พ\.ศ\.|BE|Buddhist Era)', re.I)
# Shape only. This is used for candidate detection, never as date validation.
CALENDAR_DATE_PATTERN = (
    r'(?:(?:令和|平成|[RrHh])\s*(?:元|\d{1,3})\s*(?:年\s*\d{1,2}\s*月\s*\d{1,2}\s*日|[./-]\s*\d{1,2}[./-]\s*\d{1,2})'
    r'|(?:民國|民国|(?i:ROC))\s*\d{1,3}\s*(?:年\s*\d{1,2}\s*月\s*\d{1,2}\s*日|[./-]\s*\d{1,2}[./-]\s*\d{1,2})'
    r'|(?:พ\.ศ\.|(?i:BE|Buddhist Era))\s*\d{4}[./-]\s*\d{1,2}[./-]\s*\d{1,2}'
    r'|\d{1,2}[./-]\d{1,2}[./-]\d{4}\s*(?:พ\.ศ\.|(?i:BE|Buddhist Era)))'
)

def explicit_calendar_date(text, order='DMY'):
    """Return a proven Gregorian date, or None for an unrecognized notation."""
    era, roc = _ERA.fullmatch(text), _ROC.fullmatch(text)
    prefix, suffix = _BE_PREFIX.fullmatch(text), _BE_SUFFIX.fullmatch(text)
    if not any((era, roc, prefix, suffix)):
        return None
    try:
        if era or roc:
            match = era or roc
            y = match[2] if era else match[1]
            year = 1 if y == '元' else int(y)
            if year < 1:
                raise ValueError('invalid_transaction_date')
            offset = 1 if era else 0
            month, day = (match[2+offset], match[3+offset]) if match[2+offset] else (match[4+offset], match[5+offset])
            reiwa = bool(era and era[1].casefold() in ('r','令和'))
            result = date(year + (2018 if reiwa else 1988 if era else 1911), int(month), int(day))
            if era and not ((date(2019,5,1) <= result) if reiwa else (date(1989,1,8) <= result <= date(2019,4,30))):
                raise ValueError('invalid_transaction_date')
        elif prefix:
            result = date(int(prefix[1])-543, int(prefix[2]), int(prefix[3]))
        else:
            first, second, year = map(int, suffix.groups())
            result = date(year-543, second if order=='DMY' else first, first if order=='DMY' else second)
        if not 1800 <= result.year <= 2200:
            raise ValueError('unsupported_statement_calendar')
        return result
    except ValueError as exc:
        if str(exc) == 'unsupported_statement_calendar':
            raise
        raise ValueError('invalid_transaction_date') from exc


def numeric_order_token(value):
    """Expose numeric order evidence, retaining ambiguity in labelled BE dates."""
    text = unicodedata.normalize('NFKC', str(value or '')).strip()
    text = ''.join(str(unicodedata.decimal(c)) if c.isdecimal() else c for c in text)
    suffix = _BE_SUFFIX.fullmatch(text)
    if suffix:
        return f'{suffix[1]}/{suffix[2]}/{int(suffix[3])-543}'
    return text
