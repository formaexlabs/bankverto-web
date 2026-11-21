"""Deduplicate exact repeated physical row evidence, never equal-valued rows."""
import json
import math


def continuation_row_digest(row):
    """Bind a source continuation to its exact preceding canonical row."""
    import hashlib
    fields=[row.transaction_date.isoformat() if row.transaction_date else None,
            row.value_date.isoformat() if row.value_date else None,row.currency,
            str(row.amount),row.direction,str(row.running_balance),row.description,
            row.bank_reference,row.source_serial]
    return hashlib.sha256(json.dumps(fields,ensure_ascii=True,separators=(',',':')).encode()).hexdigest()


def source_row_anchor(row):
    box = row.source_bbox
    if row.source_page is None or not isinstance(box, dict):
        return None
    try:
        y = float(box['y0'])
    except (KeyError, TypeError, ValueError):
        return None
    if not math.isfinite(y) or y < 0:
        return None
    # Transient key only. Never log, persist as telemetry, or expose its values.
    return (row.source_page, round(y, 1), row.transaction_date,
            row.amount, row.running_balance)


def deduplicate_source_rows(rows):
    output = []
    seen = set()
    for row in rows:
        anchor = source_row_anchor(row)
        if anchor is not None:
            signature = (anchor, row.direction, row.currency, row.value_date,
                row.transaction_time, row.merchant_raw, row.description,
                row.bank_reference, row.source_serial, row.review_required,
                tuple(row.review_fields or ()), json.dumps(row.source_bbox, sort_keys=True),
                json.dumps(row.extraction_evidence, sort_keys=True, default=str))
            if signature in seen:
                continue
            seen.add(signature)
        output.append(row)
    return output


def spatial_row_evidence(words, index):
    """Retain original geometry and OCR evidence while using normalized working boxes."""
    return {
        "source_row_index": index,
        "evidence_token_ids": [word.id for word in words],
        "raw_text": " ".join(word.text for word in words),
        "bbox": [min(word.box[0] for word in words), min(word.box[1] for word in words),
                 max(word.box[2] for word in words), max(word.box[3] for word in words)],
        "confidence": min((word.confidence for word in words if word.confidence is not None),
                          default=100) / 100,
    }
