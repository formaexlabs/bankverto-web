"""Deterministic date order from date cells; defaults remain reviewable."""
import re
from dataclasses import dataclass
from datetime import date

from .financial import parse_date, normalize_numeric_date_token, current_statement_interpretation
from .statement_calendars import numeric_order_token


@dataclass(frozen=True)
class DateOrder:
    order: str
    source: str

    @property
    def requires_review(self):
        return self.source == "indian_default"


def resolve_date_order(transaction_dates, *, value_dates=(), context="", period=None, bank_context=None):
    """Narration and metadata dates never vote on numeric date order.

    Chronology alone cannot establish a locale: a labelled period must also
    uniquely constrain it. Monetary reconciliation remains a separate gate.
    """
    confirmed=current_statement_interpretation().get('statement_date_order')
    transaction_dates = list(transaction_dates)
    value_dates = list(value_dates)
    cells = [*transaction_dates, *value_dates]
    dmy = mdy = ambiguous = False
    for cell in cells:
        match = re.fullmatch(r"\s*(\d{1,2})[./-](\d{1,2})[./-]\d{2,4}\s*", str(normalize_numeric_date_token(numeric_order_token(cell))))
        if not match:
            continue
        first, second = int(match[1]), int(match[2])
        dmy |= first > 12 and 1 <= second <= 12
        mdy |= second > 12 and 1 <= first <= 12
        ambiguous |= 1 <= first <= 12 and 1 <= second <= 12 and first != second
    if dmy and mdy:
        raise ValueError("inconsistent_date_order")
    if confirmed and (dmy and confirmed!='DMY' or mdy and confirmed!='MDY'):
        raise ValueError('inconsistent_date_order')
    if dmy or mdy:
        return DateOrder("MDY" if mdy else "DMY", "numeric_evidence")
    if not ambiguous:
        return DateOrder("DMY", "explicit_date_shape")
    if period is None:
        from .statement_metadata import statement_period_evidence
        period = statement_period_evidence(context)
    if period.get("period_source") == "statement_label":
        start, end = date.fromisoformat(period["period_start"]), date.fromisoformat(period["period_end"])
        candidates = []
        for order in ("DMY", "MDY"):
            try:
                dates = [parse_date(cell, order) for cell in transaction_dates]
                values = [parse_date(cell, order) for cell in value_dates if cell]
            except ValueError:
                continue
            monotonic = (all(a <= b for a, b in zip(dates, dates[1:]))
                         or all(a >= b for a, b in zip(dates, dates[1:])))
            if dates and monotonic and all(start <= item <= end for item in [*dates, *values]):
                candidates.append(order)
        if len(candidates) == 1:
            if confirmed and candidates[0]!=confirmed:
                raise ValueError('inconsistent_date_order')
            return DateOrder(candidates[0], "chronology")
    if confirmed:
        return DateOrder(confirmed,'user_confirmation')
    from .indian_statements import detect_bank, _IFSC_BANKS
    domestic_codes = {code for code, _name in _IFSC_BANKS.values()} - {"HSBC", "SC", "DBS", "CITI"}
    indian_bank = detect_bank(context if bank_context is None else bank_context)["bank_code"] in domestic_codes
    if indian_bank or re.search(r"₹|\b(?:INR|UPI|NEFT|IMPS|RTGS)\b|\b[A-Z]{4}0[A-Z0-9]{6}\b", context, re.I):
        return DateOrder("DMY", "indian_default")
    raise ValueError("ambiguous_date_order")
