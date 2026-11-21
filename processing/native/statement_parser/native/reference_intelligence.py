"""Conservative Indian payment-rail and bank-reference extraction.

Only identifiers that are explicitly labelled or structurally tied to a payment
rail are returned. Bare long numbers are deliberately ignored because they may be
account numbers, customer IDs, phone numbers or unrelated statement metadata.
"""
from __future__ import annotations

import re
import unicodedata


def _normalize_reference_text(value: str) -> str:
    output = []
    for char in unicodedata.normalize("NFKC", str(value or "")):
        try:
            output.append(str(unicodedata.decimal(char)))
        except (TypeError, ValueError):
            output.append(char)
    return "".join(output)


def _compact(value: str) -> str:
    return re.sub(r"\s+", "", str(value or "")).strip(" /|:-")


def _has_digit(value: str) -> bool:
    return bool(re.search(r"\d", value))


# Numeric references are accepted only with explicit rail/field context.
_NUMERIC_CONTEXT = (
    (
        "upi",
        (
            re.compile(
                r"(?i)\bUPI\b\s*(?:REF(?:ERENCE)?|TXN|TRANSACTION|RRN)?"
                r"\s*[/|:#-]?\s*([0-9]{10,18})\b"
            ),
            re.compile(
                r"(?i)\bUPI\s*/\s*[^/\n]{1,64}\s*/\s*([0-9]{10,18})\b"
            ),
            # Union Bank exports use UPIAB/UPIAR immediately before the
            # source transaction reference. Accept only these exact printed
            # prefixes; a bare long number remains intentionally unsupported.
            re.compile(
                r"(?i)\bUPI(?:AB|AR)\s*[/|:#-]\s*([0-9]{10,18})\b"
            ),
        ),
    ),
    (
        "imps",
        (
            re.compile(
                r"(?i)\bIMPS\b\s*(?:REF(?:ERENCE)?|TXN|TRANSACTION)?"
                r"\s*[/|:#-]?\s*([0-9]{10,18})\b"
            ),
            re.compile(
                r"(?i)\b(?:RECD|RECEIVED|SENT)\s*:?[ ]*IMPS"
                r"\s*[/|:#-]?\s*([0-9]{10,18})\b"
            ),
        ),
    ),
    (
        "rrn",
        (
            re.compile(
                r"(?i)\bRRN(?:\s*(?:NO|NUMBER|#))?\s*[/|:#-]?\s*"
                r"([0-9]{10,18})\b"
            ),
        ),
    ),
)

# UTRs are alphanumeric and must contain at least one digit. Explicit UTR labels
# work globally; NEFT/RTGS contexts accept the immediately following token.
_UTR_EXPLICIT = re.compile(
    r"(?i)\bUTR(?:\s*(?:NO|NUMBER|#))?\s*[/|:#-]?\s*"
    r"((?=[A-Z0-9]{10,30}\b)(?=[A-Z0-9]*[0-9])[A-Z0-9]{10,30})\b"
)
_RAIL_UTR = re.compile(
    r"(?i)\b(?:NEFT|RTGS)\b\s*[/|:#-]?\s*"
    r"((?=[A-Z0-9]{10,30}\b)(?=[A-Z0-9]*[0-9])[A-Z0-9]{10,30})\b"
)

_NACH = re.compile(
    r"(?i)\b(NACH(?:[/|:#-]?[A-Z0-9]){8,48})\b"
)
_ECS = re.compile(
    r"(?i)\b(ECS(?:[/|:#-]?[A-Z0-9]){6,48})\b"
)
_BBPS = re.compile(
    r"(?i)\bBBPS\b\s*(?:REF(?:ERENCE)?|TXN|TRANSACTION)?"
    r"\s*[/|:#-]?\s*"
    r"((?=[A-Z0-9]{8,30}\b)(?=[A-Z0-9]*[0-9])[A-Z0-9]{8,30})\b"
)
_CHEQUE = re.compile(
    r"(?i)\b(?:CHQ|CHEQUE)(?:\s*(?:NO|NUMBER|#))?[- /:]*"
    r"(\d{4,12})\b"
)
_CARD_AUTH = re.compile(
    r"(?i)\b(?:AUTH|APPROVAL)(?:\s*(?:NO|CODE|#))?[- /:]*"
    r"(\d{4,12})\b"
)


def reference_evidence(text: str):
    source = _normalize_reference_text(text)
    found = []
    seen = set()

    def add(kind, value):
        compact = _compact(value)
        key = (kind, compact.casefold())
        if compact and key not in seen:
            seen.add(key)
            found.append({"kind": kind, "value": compact})

    for kind, patterns in _NUMERIC_CONTEXT:
        for pattern in patterns:
            for match in pattern.finditer(source):
                add(kind, match.group(1))

    for match in _UTR_EXPLICIT.finditer(source):
        value = match.group(1)
        if _has_digit(value):
            add("utr", value)
    for match in _RAIL_UTR.finditer(source):
        value = match.group(1)
        if _has_digit(value):
            add("utr", value)

    for kind, pattern in (
        ("nach", _NACH),
        ("ecs", _ECS),
        ("bbps", _BBPS),
        ("cheque", _CHEQUE),
        ("card_auth", _CARD_AUTH),
    ):
        for match in pattern.finditer(source):
            add(kind, match.group(1))

    return found


def infer_bank_reference(text: str):
    """Return one source-backed identifier only when the printed value is unique."""
    evidence = reference_evidence(text)
    values = {item["value"] for item in evidence}
    return next(iter(values)) if len(values) == 1 else None


def rail_from_reference(text: str):
    evidence = reference_evidence(text)
    rails = {item["kind"] for item in evidence}
    return next(iter(rails)) if len(rails) == 1 else None
