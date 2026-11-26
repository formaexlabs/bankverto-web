"""Convert supported native statement exports into canonical ledger rows."""

from dataclasses import asdict
from datetime import date
from decimal import Decimal

from .financial import reset_decimal_separator, set_decimal_separator
from .financial import reset_statement_interpretation, set_statement_interpretation
from .parser import parse_csv_bytes, validate_extraction_confidence
from .statement_imports import NATIVE_MIMES, parse_native_statement

SUPPORTED_MIMES = frozenset((*NATIVE_MIMES.values(), "text/csv"))


def parse_import(data, filename, mime, inputs):
    order = inputs.get("date_order")
    interpretation = dict(inputs.get("interpretation", {}))
    if order:
        interpretation["statement_date_order"] = order.upper()
    interpretation_token = set_statement_interpretation(interpretation)
    decimal_token = set_decimal_separator(inputs.get("decimal_mark"))
    try:
        if mime == "text/csv":
            rows = validate_extraction_confidence(parse_csv_bytes(data, recover_direction=False))
            kind = "csv"
            metadata = {}
        else:
            rows, metadata = parse_native_statement(data, filename, mime)
            kind = metadata["format"]
    finally:
        reset_decimal_separator(decimal_token)
        reset_statement_interpretation(interpretation_token)

    if not rows or len(rows) > 100_000:
        raise ValueError("transaction_limit_exceeded")
    result = []
    for index, row in enumerate(rows, 1):
        if row.transaction_date is None or row.direction not in ("debit", "credit"):
            raise ValueError("native_transaction_requires_review")
        fields = {
            key: format(value, "f") if isinstance(value, Decimal)
            else value.isoformat() if isinstance(value, date) else value
            for key, value in asdict(row).items()
        }
        fields.update({
            "source_row": row.source_row or index,
            "statement_sequence": index,
            "review_required": True,
            "category_review_required": True,
            "processing_version": "bankverto-native-v1",
            "extraction_pipeline_version": "native-statements-v1",
        })
        result.append(fields)
    return kind, result, metadata.get("balance_evidence", {})
