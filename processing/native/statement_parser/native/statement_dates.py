"""Shared date shapes for structural detection, never date interpretation.

A match is a candidate only. Canonical dates still require parse_date validation
and the existing date-order and ledger checks.
"""
import re
from .statement_calendars import CALENDAR_DATE_PATTERN

DATE_TOKEN_PATTERN = (
    r"(?:\d{4}[ \t]*[./-][ \t]*\d{1,2}[ \t]*[./-][ \t]*\d{1,2}"
    r"|\d{4}\s*(?:年\s*\d{1,2}\s*月\s*\d{1,2}\s*日|년\s*\d{1,2}\s*월\s*\d{1,2}\s*일)"
    r"|\d{1,2}[ \t]*[./-][ \t]*\d{1,2}[ \t]*[./-][ \t]*\d{2,4}"
    r"|\d{1,2}\s+(?i:de)\s+[^\W\d_]{3,15}\.?\s+(?i:de)\s+\d{2,4}"
    r"|\d{1,2}[ .-]?[^\W\d_]{3,15}\.?[,]?[ .-]?\d{2,4}"
    r"|[^\W\d_]{3,15}\.?\s+\d{1,2},?\s+\d{4})"
)
# Yearless cells are candidates only; parse_source_date requires a labelled period.
YEARLESS_DATE_PATTERN=r'\d{1,2}[ .\/-]+[^\W\d_][\w.\u0300-\u036f]*(?:\s+[^\W\d_][\w.\u0300-\u036f]*){0,2}'
YEARLESS_NUMERIC_DATE_PATTERN=r'\d{1,2}[/-]\d{1,2}'
DATE_TOKEN_PATTERN='(?:'+CALENDAR_DATE_PATTERN+'|'+DATE_TOKEN_PATTERN+'|'+YEARLESS_DATE_PATTERN+'|'+YEARLESS_NUMERIC_DATE_PATTERN+')'
DATE_CELL = re.compile(r"^(?:" + DATE_TOKEN_PATTERN + r")$")
DATE_PREFIX = re.compile(r"^(?:" + DATE_TOKEN_PATTERN + r")\b")
DATE_CANDIDATE = re.compile(r"(?<!\w)" + DATE_TOKEN_PATTERN + r"(?!\w)")


def parse_source_date(value, order='DMY', context='', period=None):
    """A missing year is permitted only when a labelled period proves one date."""
    from .financial import parse_date, _LOCALE_DATA
    try:
        return parse_date(value,order)
    except ValueError as original:
        match=re.fullmatch(r'\s*\d{1,2}[ .\/-]+(.{1,40}?)\s*',str(value),re.UNICODE)
        import unicodedata
        month=''.join(c for c in unicodedata.normalize('NFKD',match[1].casefold()) if c.isalnum()) if match else ''
        numeric=re.fullmatch(YEARLESS_NUMERIC_DATE_PATTERN,str(value).strip())
        if month not in _LOCALE_DATA['months'] and not numeric:
            raise original
        if numeric and not any(_valid_yearless_numeric(str(value),candidate_order) for candidate_order in ('DMY','MDY')):
            raise original
        from .statement_metadata import statement_period_evidence
        from datetime import date
        period=period or statement_period_evidence(context)
        if period.get('period_source')!='statement_label':
            raise ValueError('statement_year_requires_review') from None
        start,end=date.fromisoformat(period['period_start']),date.fromisoformat(period['period_end'])
        candidates=set()
        for year in range(start.year,end.year+1):
            for candidate_order in (('DMY','MDY') if numeric else (order,)):
                try:
                    text=(str(value).strip().replace('-','/')+'/'+str(year)) if numeric else f'{str(value).strip()} {year}'
                    candidate=parse_date(text,candidate_order)
                    if start<=candidate<=end:
                        candidates.add(candidate)
                except ValueError as exc:
                    if str(exc)=='ambiguous_date_locale':raise
        if len(candidates)!=1:
            raise ValueError('statement_year_requires_review')
        return next(iter(candidates))



def _valid_yearless_numeric(value,order):
    # A fixed leap year checks calendar shape only; it never becomes source data.
    from .financial import parse_date
    try:parse_date(value.strip().replace('-','/')+'/2000',order);return True
    except ValueError:return False
