import csv, io, json, re
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from .financial import parse_money, parse_date, detect_currency, resolve_money_columns, AmbiguousMoneyFormat
from .merchant import normalize_narration, normalized_merchant_name
from .reference_intelligence import infer_bank_reference
from .statement_vocabulary import header_field, normalize_header, has_printed_amount_direction, _HEADER_ALIASES_RAW
from .date_policy import resolve_date_order
from .statement_dates import DATE_TOKEN_PATTERN
from .source_rows import deduplicate_source_rows

@dataclass
class ParsedTransaction:
    transaction_date: date|None
    merchant_raw: str
    merchant_name: str
    description: str
    amount: Decimal
    currency: str
    direction: str|None
    confidence: float
    source_page: int|None
    source_row: int|None
    review_required: bool
    value_date: date|None = None
    transaction_time: str|None = None
    bank_reference: str|None = None
    running_balance: Decimal|None = None
    statement_sequence: int|None = None
    source_serial: str|None = None
    source_bbox: dict|None = None
    extraction_evidence: dict|None = None
    financial_confidence: float|None = None
    narration_confidence: float|None = None
    review_fields: tuple[str, ...] = ()

SERIAL_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["serial"]))
DATE_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["date"]))
VALUE_DATE_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["value_date"]))
DESC_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["description"]))
REFERENCE_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["reference"]))
DEBIT_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["debit"]))
CREDIT_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["credit"]))
AMOUNT_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["amount"]))
TYPE_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["type"]))
COMBINED_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["combined"]))
BALANCE_KEYS = tuple(sorted(_HEADER_ALIASES_RAW["balance"]))

def clean(v): return re.sub(r"\s+"," ",str(v or "")).strip()

def amount(v):
    return parse_money(v)

def tx_date(v):
    return parse_date(clean(v))

def find_col(fields, keys):
    aliases = {normalize_header(key) for key in keys}
    money_roles={header_field(key) for key in keys}.intersection({'amount','debit','credit','balance','combined'})
    matches = [field for field in fields if normalize_header(field) in aliases or money_roles and header_field(field) in money_roles]
    if len(matches) > 1:
        raise ValueError("ambiguous_statement_columns")
    return matches[0] if matches else None

class CsvRows(list):
    currency_context = ""
    column_resolution = None
    section_directions = None


def _decode_csv(data):
    # BOMs take priority: decoding UTF-16 as cp1252 silently creates garbage.
    text = None
    encodings = ('utf-16',) if data.startswith((b'\xff\xfe', b'\xfe\xff')) else ('utf-8-sig', 'cp1252')
    for encoding in encodings:
        try:
            text = data.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    if text is None or '\x00' in text:
        raise ValueError('unsupported_csv_encoding')
    return text


def csv_rows(data, *, source_context='', allow_balance_inference=True):
    text=_decode_csv(data)
    # Excel/bank exports sometimes include an explicit delimiter directive.
    directive = re.match(r'^sep=([,;\t|])\r?\n', text, re.I)
    separator = directive[1] if directive else None
    if directive:
        text = text[directive.end():]
    candidates = []
    for delimiter in ([separator] if separator else [',', ';', '\t', '|']):
        trial = csv.reader(io.StringIO(text), delimiter=delimiter)
        for index, values in enumerate(trial):
            logical = {header_field(value) for value in values}
            if 'date' in logical and logical.intersection({'amount', 'debit', 'credit', 'combined'}):
                candidates.append(delimiter)
                break
            if index >= 49:
                break
    if not candidates:
        from .layout_resolution import inferred_csv_records
        fields,grid,resolution=inferred_csv_records(text,separator,source_context=source_context,allow_balance_inference=allow_balance_inference)
        rows=CsvRows(dict(zip(fields,row)) for row in grid)
        rows.currency_context=text
        rows.column_resolution=resolution
        return rows
    if len(candidates) != 1:
        raise ValueError('statement_columns_not_detected' if not candidates else 'ambiguous_statement_columns')
    reader = csv.reader(io.StringIO(text), delimiter=candidates[0])
    header = None
    rows = CsvRows()
    preamble = []
    from .evidence_policy import section_direction
    section=None
    rows.section_directions=[]
    for index, values in enumerate(reader):
        if index >= 250_050:
            raise ValueError('csv_row_limit_exceeded')
        heading=section_direction(values[0]) if len(values)==1 else None
        if heading:
            section=heading
            if header is None:preamble.append(values[0])
            continue
        if header is None:
            logical = {header_field(value) for value in values}
            if 'date' in logical and logical.intersection({'amount', 'debit', 'credit', 'combined'}):
                header = [value.strip() for value in values]
                if len(set(header)) != len(header):
                    raise ValueError('ambiguous_statement_columns')
            elif index >= 49:
                raise ValueError('statement_columns_not_detected')
            else:
                preamble.append(' '.join(values))
            continue
        if not any(value.strip() for value in values):
            continue
        if [value.strip() for value in values] == header:
            continue  # Exact repeated header, never a partially matching row.
        row = dict(zip(header, values))
        if len(values) > len(header):
            row[None] = values[len(header):]
        rows.append(row)
        rows.section_directions.append(section)
        if len(rows) > 250_000:
            raise ValueError('csv_row_limit_exceeded')
    if header is None:
        raise ValueError('statement_columns_not_detected')
    rows.currency_context = '\n'.join(preamble)
    return rows

def _parse_csv_bytes(data, *, source_context="", allow_partial=False, manual_dates=None,
                    decimal_separator=None, money_formats=None, recover_direction=True, section_directions=None):
    rows = csv_rows(data,source_context=source_context,allow_balance_inference=recover_direction)
    if len(rows) > 250_000:
        raise ValueError("csv_row_limit_exceeded")
    if not rows:
        return []
    fields = list(rows[0].keys())
    # Use exactly the same semantic header detector as native PDF, OpenDataLoader
    # and raster OCR; localized labels must not be misclassified by substring
    # matches (e.g. 'Value Date' becoming the booking date).
    from .layout_resolution import resolve_columns
    from .statement_dates import parse_source_date
    resolution=getattr(rows,'column_resolution',None) or resolve_columns(fields,[[row.get(c,'') for c in fields] for row in rows],context=source_context+'\n'+getattr(rows,'currency_context',''),allow_balance_inference=recover_direction)
    selected = {}
    logical_fields = {fields[index]:role for role,index in resolution.roles.items()}
    for logical_field in ("date", "value_date", "description", "reference", "serial", "debit", "credit", "amount", "type", "balance", "currency"):
        matching = [field for field in fields if logical_fields.get(field) == logical_field]
        if len(matching) > 1:
            raise ValueError("ambiguous_statement_columns")
        selected[logical_field] = matching[0] if matching else None
    if resolution.description_columns:
        for row in rows:
            row['__inferred_description']=' '.join(str(row.get(fields[c]) or '') for c in resolution.description_columns).strip()
        selected['description']='__inferred_description'
    if resolution.directions:
        for row,direction in zip(rows,resolution.directions):
            row['__inferred_direction']=direction
        selected['type']='__inferred_direction'
    dcol, value_date_col = selected["date"], selected["value_date"]
    desccol, reference_col = selected["description"], selected["reference"]
    serial_col = selected["serial"]
    debit, credit = selected["debit"], selected["credit"]
    acol, tcol, balance_col = selected["amount"], selected["type"], selected["balance"]
    currency_col = selected["currency"]
    if not dcol or not (debit or credit or acol):
        raise ValueError("statement_columns_not_detected")
    date_context = source_context + "\n" + getattr(rows, "currency_context", "") + " " + " ".join(fields) + " " + " ".join(
        str(value or "") for row in rows for value in row.values()
    )
    date_policy = resolve_date_order(
        [clean(row.get(dcol)) for row in rows],
        value_dates=[clean(row.get(value_date_col)) for row in rows] if value_date_col else (),
        context=date_context,
        bank_context=source_context or getattr(rows, "currency_context", ""),
    )
    date_order = date_policy.order
    currency_evidence = getattr(rows, "currency_context", "") + " " + " ".join(fields) + " " + " ".join(
        str(value or "") for row in rows for value in row.values()
    )
    file_currency = detect_currency(source_context+' '+currency_evidence)
    row_currencies = [clean(row.get(currency_col)).upper() if currency_col else file_currency for row in rows]
    money_columns = {name: [row.get(column) for row in rows]
                     for name, column in selected.items()
                     if name in ('debit', 'credit', 'amount', 'balance') and column}
    # Running balance is optional on the native import path. Never let an
    # unreadable balance select the format of, or reject, actual posted amounts.
    optional_balances=money_columns.pop('balance',None) if not recover_direction else None
    # Resolve full columns before converting any row. One unambiguous column
    # may corroborate the common table format; balanced rescaling cannot.
    try:
        money_decisions = resolve_money_columns(money_columns, currency=row_currencies,
            decimal_separator=decimal_separator, formats=money_formats)
    except ValueError as exc:
        raise ValueError('incomplete_extraction:invalid_money_column') from None
    for name, decision in money_decisions.items():
        if decision.requires_confirmation:
            raise AmbiguousMoneyFormat(money_columns[name], decision)

    if optional_balances is not None:
        try:
            optional_decision=resolve_money_columns({'balance':optional_balances},currency=row_currencies,decimal_separator=decimal_separator,formats=money_formats)['balance']
            if not optional_decision.requires_confirmation:money_decisions['balance']=optional_decision
        except ValueError:
            pass

    def money(value, column, **kwargs):
        return parse_money(value, money_decisions[column].decimal_separator, **kwargs)
    numeric_signs=bool(acol and any(re.search(r'(^|\s)[−-]\s*\d|\d\s*-$|^\s*\(',str(row.get(acol) or '')) for row in rows))
    out, rejected = [], 0
    partial_rows = []
    manual_dates = manual_dates or {}
    rejected_types = {}
    rejected_date_shapes = {}
    # Fixed allowlist: never retain raw bank values or raw exception messages.
    safe_rejections = {
        "invalid_transaction_row", "contradictory_amount_direction",
        "conflicting_debit_credit", "invalid_direction", "missing_amount",
        "invalid_currency", "invalid_date", "invalid_transaction_date", "invalid_money",
        "invalid_amount", "invalid_date_format", "invalid_date_order", "amount_direction_requires_review",
    }
    for n, row in enumerate(rows, 1):
        if all(not clean(v) for v in row.values()):
            continue
        try:
            phase = "description"
            raw = str(row.get(desccol) or "") if desccol else ""
            description = normalize_narration(raw)
            if not description or None in row:
                raise ValueError("invalid_transaction_row")
            phase = "currency"
            currency = clean(row.get(currency_col)).upper() if currency_col else detect_currency(
                " ".join(str(row.get(col) or "") for col in (desccol, debit, credit, acol, balance_col) if col),
                file_currency,
            )
            if not re.fullmatch(r"[A-Z]{3}", currency):
                raise ValueError("invalid_currency")
            # A printed CR/DR suffix must agree with its labelled money column.
            # Refuse contradictory source evidence rather than flipping direction.
            for column, opposite in ((debit, "CR"), (credit, "DR")):
                if column and re.search(
                    r"(?i)(?<=\d)\s*\(?" + opposite + r"\.?\)?\s*$",
                    clean(row.get(column)),
                ):
                    raise ValueError("contradictory_amount_direction")
            phase = "debit"
            dr = money(row[debit], 'debit', currency=currency) if debit and clean(row.get(debit)) not in ("", "-", "—") else Decimal(0)
            phase = "credit"
            cr = money(row[credit], 'credit', currency=currency) if credit and clean(row.get(credit)) not in ("", "-", "—") else Decimal(0)
            if dr and cr:
                raise ValueError("conflicting_debit_credit")
            if dr or cr:
                val, direction = (dr, "debit") if dr else (cr, "credit")
            elif acol:
                token = clean(row.get(acol))
                phase = "amount"
                val = money(token, 'amount', currency=currency)
                kind = clean(row.get(tcol)).lower() if tcol else ""
                from .financial import current_statement_interpretation
                convention=current_statement_interpretation().get('amount_convention')
                from .statement_directions import DEBIT_TYPES, CREDIT_TYPES
                debit_types = DEBIT_TYPES
                credit_types = CREDIT_TYPES
                if kind not in ("", *debit_types, *credit_types):
                    raise ValueError("invalid_direction")
                section=(section_directions or getattr(rows,'section_directions',None) or [None]*len(rows))[n-1]
                direction = 'debit' if kind in debit_types else 'credit' if kind in credit_types else None
                direction_source='printed_type' if kind else 'missing'
                if not kind and re.search(r'(?i)\b[CD]R\b',token):
                    direction='debit' if val<0 else 'credit';direction_source='printed_marker'
                elif not kind and section:
                    direction=section if val>=0 else 'credit' if section=='debit' else 'debit'
                    direction_source='printed_section'
                elif not kind and (numeric_signs or has_printed_amount_direction(token) or convention):
                    direction='debit' if val<0 else 'credit';direction_source='user_confirmation' if convention else 'printed_sign_convention'
                if not kind and convention=='positive_debit' and not re.search(r'(?i)\b[CD]R\b',token):
                    if not section:direction='credit' if val<0 else 'debit'
                if kind:
                    # A separate direction column cannot override a printed
                    # sign or CR/DR marker in the original amount cell.
                    expected=direction
                    if convention=='positive_debit' and not re.search(r'(?i)\b[CD]R\b',token):
                        expected='credit' if direction=='debit' else 'debit'
                    money(token, 'amount', expected_direction=expected, currency=currency)
            else:
                raise ValueError("missing_amount")
            phase = "balance"
            balance = None
            if balance_col and clean(row.get(balance_col)):
                if recover_direction:
                    balance=money(row[balance_col], 'balance', currency=currency)
                else:
                    try:
                        balance=money(row[balance_col], 'balance', currency=currency) if 'balance' in money_decisions else parse_money(row[balance_col],currency=currency)
                    except ValueError:
                        pass
            value_date = None
            unverified_value_date = None
            if value_date_col and clean(row.get(value_date_col)):
                phase = "value_date"
                try:value_date = parse_source_date(row[value_date_col], date_order, date_context)
                except ValueError as exc:
                    if str(exc)!="statement_year_requires_review":raise
                    unverified_value_date=clean(row[value_date_col])
            bank_reference = clean(row.get(reference_col)) if reference_col else None
            bank_reference = (
                bank_reference
                or infer_bank_reference(description)
                or infer_bank_reference(raw)
            )
            source_serial = clean(row.get(serial_col)) if serial_col else None
            from .financial import current_statement_interpretation
            statement_locale=current_statement_interpretation().get('statement_locale')
            review_fields=(('value_date',) if unverified_value_date else ())+(('date_order',) if date_policy.requires_review else ())+(('inferred_column',) if resolution.inferred and resolution.balance_links<2 else ())+(('description',) if resolution.text_proposal else ())
            row_data = dict(merchant_raw=raw, merchant_name=normalized_merchant_name(description),
                description=description, amount=val.copy_abs(), currency=currency, direction=direction,
                confidence=.80, source_page=None, source_row=n, review_required=True,
                value_date=value_date, bank_reference=bank_reference or None,
                running_balance=balance, statement_sequence=n, source_serial=source_serial or None,
                extraction_evidence={"date_order_source": date_policy.source,
                    **({'printed_value_date':unverified_value_date} if unverified_value_date else {}),
                    'narration_source':'lossless_csv_cells' if not source_context else 'engine_cells',
                    'direction_source':direction_source if acol and not (dr or cr) else 'printed_debit_credit_column',
                    **({'statement_locale':statement_locale,'date_locale_source':'user_confirmation'} if statement_locale else {}),
                    **({'amount_convention':convention,'amount_convention_source':'user_confirmation'} if acol and not (dr or cr) and convention else {}),
                    'column_resolution':resolution.evidence(),
                    **({'auxiliary_source_text':{str(c):str(row.get(fields[c]) or '') for c in resolution.auxiliary_columns}} if resolution.auxiliary_columns else {}),
                    'money_format': {name: decision.evidence() for name,decision in money_decisions.items()},
                    **({'source_row_count':len(rows),'source_row_count_method':'csv_source_records'} if not source_context else {})},
                review_fields=review_fields)
            explicit_direction = bool(dr or cr) and cr >= 0
            if not (dr or cr) and acol:
                explicit_direction = bool(kind) or has_printed_amount_direction(token)
            phase = "transaction_date"
            try:
                parsed_date = parse_source_date(row[dcol], date_order, date_context)
            except ValueError as date_error:
                if str(date_error)=='statement_year_requires_review' and n not in manual_dates:
                    row_data['review_fields']=tuple(dict.fromkeys((*row_data['review_fields'],'transaction_date')))
                    row_data['extraction_evidence']['printed_transaction_date']=clean(row.get(dcol))
                    row_data['extraction_evidence']['missing_checks']=['transaction_year']
                    out.append(ParsedTransaction(transaction_date=None,**row_data))
                    continue
                if str(date_error) in ('ambiguous_date_locale','unsupported_statement_calendar'):
                    raise date_error
                if n not in manual_dates:
                    if allow_partial:
                        partial_rows.append({**row_data, "transaction_date": None, "explicit_direction": explicit_direction})
                    raise
                replacement = manual_dates[n]
                if not isinstance(replacement, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", replacement):
                    raise ValueError("invalid_manual_date")
                parsed_date = date.fromisoformat(replacement)
                row_data["extraction_evidence"] = {**row_data["extraction_evidence"], "transaction_date_source": "audited_manual_completion"}
                row_data["review_fields"] = tuple(dict.fromkeys((*row_data["review_fields"], "transaction_date")))
            else:
                if n in manual_dates:
                    raise ValueError("manual_date_overwrites_printed_date")
            out.append(ParsedTransaction(transaction_date=parsed_date, **row_data))
            if allow_partial:
                partial_rows.append({**row_data, "transaction_date": parsed_date, "explicit_direction": explicit_direction})
        except ValueError as exc:
            if str(exc) in ('ambiguous_date_locale','statement_year_requires_review','unsupported_statement_calendar'):
                raise
            rejected += 1
            code = str(exc).split(":", 1)[0]
            code = code if code in safe_rejections else "other_" + phase
            if code in ("contradictory_amount_direction","conflicting_debit_credit"):
                from .layout_diagnostics import record_layout_check
                record_layout_check("direction_evidence",found=("amount","debit","credit"))
            rejected_types[code] = rejected_types.get(code, 0) + 1
            if code == "invalid_transaction_date" and phase == "transaction_date":
                # Diagnostic-only character classes, never the actual date or
                # statement value. E.g. 23-Oct-2026 becomes 99-AAA-9999.
                date_text = clean(row.get(dcol))
                shape = "".join(
                    "9" if char.isdecimal()
                    else "A" if char.isalpha()
                    else char if char in "/.-, :()"
                    else "?"
                    for char in date_text[:32]
                )
                if len(date_text) > 32:
                    shape += "+"
                rejected_date_shapes[shape] = rejected_date_shapes.get(shape, 0) + 1
    if rejected:
        error = ValueError(f"incomplete_extraction:{rejected}_rows_require_review")
        error.rejection_types = rejected_types
        error.rejected_date_shapes = rejected_date_shapes
        if allow_partial and len(partial_rows) == len(rows):
            from .partial_salvage import verified_date_draft
            error.partial_draft = verified_date_draft(partial_rows, getattr(rows, "currency_context", ""))
        raise error
    if set(manual_dates) - {row.source_row for row in out}:
        raise ValueError("invalid_manual_date_position")
    if not out:
        raise ValueError("no_transactions_detected")
    from .evidence_policy import recover_directions
    if recover_direction:recover_directions(out,date_context)
    from .evidence_policy import missing_fields
    for item in out:
        missing=missing_fields(item)
        item.extraction_evidence={**(item.extraction_evidence or {}),'missing_fields':missing}
        item.review_fields=tuple(dict.fromkeys((*item.review_fields,*missing)))
    return out

def _transaction_amount(tail, decimal_separator=None, currency=None, *, token_only=False):
    pattern = re.compile(
        r"(?<![A-Za-z0-9/])(?P<sign>[+\-\u2212])?\s*"
        r"(?P<currency>₹|\$|£|€|INR|USD|GBP|EUR|AED|JPY|CAD|AUD|CHF|"
        r"SAR|KWD|BHD|OMR|SGD|HKD|NZD|CNY|QAR|ZAR|Rs\.?\s*)?"
        r"(?P<number>\(?\d[\d,.\u066b\u066c]*\)?)"
        r"\s*(?P<marker>CR\.?|DR\.?|\((?:CR|DR)\.?\))?(?![A-Za-z0-9/])",
        re.I,
    )
    candidates = []
    for match in pattern.finditer(tail):
        raw = match.group(0).strip()
        number = match.group("number") or ""
        digits = "".join(char for char in number if char.isdecimal())
        punctuated = any(separator in number for separator in ".,\u066b\u066c")
        compact_signed = raw.startswith(("+", "-", "\u2212")) and not re.match(
            r"^[+\-\u2212]\s+", raw
        )
        strong = bool(
            match.group("currency")
            or match.group("marker")
            or punctuated
            or compact_signed
        )
        if len(digits) > 7 and not (
            match.group("currency") or match.group("marker") or punctuated
        ):
            continue
        candidates.append((match, strong))

    if not candidates:
        raise ValueError("invalid_amount")

    explicit = [
        item[0] for item in candidates
        if item[1] and (
            item[0].group("sign")
            or item[0].group("marker")
            or item[0].group("currency")
        )
    ]
    if explicit:
        selected = explicit[0]
    else:
        monetary = [item[0] for item in candidates if item[1]]
        selected = (
            monetary[-2]
            if len(monetary) >= 2
            else (monetary[-1] if monetary else candidates[-1][0])
        )

    token = selected.group(0).strip()
    sign = selected.group("sign")
    marker = re.sub(r"[^A-Z]", "", (selected.group("marker") or "").upper())
    direction = "credit" if sign == "+" or marker == "CR" else "debit"
    if token_only:
        return token
    return parse_money(token, decimal_separator, currency=currency), direction, selected.start()


def _repair_markdown_date_overlap(record, headers):
    """Remove duplicated narration fragments from an adjacent date cell.

    Some PDF table extractors include a boundary glyph in both cells. Repair
    only an exact narration-prefix overlap; never discard an unexplained date
    suffix or move money, value dates or balances between rows.
    """
    date_col = find_col(headers, DATE_KEYS)
    desc_col = find_col(headers, DESC_KEYS)
    if not date_col or not desc_col:
        return
    value = record.get(date_col, "")
    description = record.get(desc_col, "")
    if not value or not description:
        return
    date_pattern = (
        r"(?:\d{4}[./-]\d{1,2}[./-]\d{1,2}|"
        r"\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|"
        r"\d{1,2}[ .-]?[^\W\d_]{3,15}\.?[ .-]?\d{2,4})"
    )
    match = re.fullmatch(r"(" + date_pattern + r")\s+(\S{1,8})", value)
    if match and description.startswith(match.group(2)):
        record[date_col] = match.group(1)
        return
    # Wrapped narration/reference lines may have the same duplicated glyph.
    # A line containing any financial/date/type/serial value is not a wrap.
    reference_col = find_col(headers, REFERENCE_KEYS)
    allowed = {date_col, desc_col, reference_col}
    if (len(value) <= 8 and description.startswith(value)
            and not re.search(date_pattern, value)
            and all(not cell or column in allowed for column, cell in record.items())):
        record[date_col] = ""


def _labelled_markdown_rows(text):
    """Parse header-labelled tables without guessing debit/credit column positions."""
    headers=None
    collected=[]
    page=None
    saw_table=False
    for line_number,line in enumerate(text.splitlines(),1):
        marker=re.match(r"^---\s*Page\s+(\d+)\s*---$",line.strip(),re.I)
        if marker: page=int(marker[1]);continue
        if "|" not in line: continue
        table_line = line.strip()
        # Remove only actual outer delimiters. strip('|') also removes empty
        # financial cells from unwrapped tables and silently drops wrap rows.
        if table_line.startswith('|'):
            table_line = table_line[1:]
            if table_line.endswith('|'):
                table_line = table_line[:-1]
        cells=[clean(re.sub(r"\*\*|__", "", c)) for c in table_line.split('|')]
        if all(re.fullmatch(r"[:\- ]*",c) for c in cells): continue
        if find_col(cells,DATE_KEYS) and (find_col(cells,AMOUNT_KEYS) or find_col(cells,DEBIT_KEYS) or find_col(cells,CREDIT_KEYS) or find_col(cells,COMBINED_KEYS)):
            headers=cells;saw_table=True;continue
        if not headers: continue
        if len(cells)!=len(headers):
            if re.search(r"\d{1,4}[./-]\d{1,2}[./-]\d{1,4}",line): raise ValueError("incomplete_table_row")
            continue
        record=dict(zip(headers,cells))
        _repair_markdown_date_overlap(record, headers)
        date_col=find_col(headers,DATE_KEYS)
        desc_col=find_col(headers,DESC_KEYS)
        reference_col=find_col(headers,REFERENCE_KEYS)
        if not record.get(date_col):
            if re.search(r"(?i)opening|closing|brought forward|carried forward|total",' '.join(cells)):continue
            # A blank date is allowed only for wrapped textual evidence. Never
            # attach money, type, balance, or another date to a previous row.
            continuation_cols={col for col in (desc_col,reference_col) if col}
            if collected and continuation_cols and any(record.get(col) for col in continuation_cols) and all(
                not value or key in continuation_cols for key,value in record.items()
            ):
                for col in continuation_cols:
                    if record.get(col):
                        collected[-1][0][col]=" ".join(
                            part for part in (collected[-1][0].get(col,""),record[col]) if part
                        )
                continue
            if any(cells):raise ValueError("undated_table_row")
            continue
        collected.append((record,page,line_number))
    if not saw_table:return None
    if not collected:raise ValueError("empty_transaction_table")
    # Grouping through a single canonical header lets date-order inference use all pages.
    standard=[]
    for record,source_page,source_row in collected:
        h=list(record)
        mapped={}
        for name,keys in [
            ('serial',SERIAL_KEYS),('date',DATE_KEYS),('value_date',VALUE_DATE_KEYS),('description',DESC_KEYS),
            ('reference',REFERENCE_KEYS),('debit',DEBIT_KEYS),('credit',CREDIT_KEYS),
            ('amount',AMOUNT_KEYS),('type',TYPE_KEYS),('combined',COMBINED_KEYS),('balance',BALANCE_KEYS),
            ('currency',('currency','ccy'))
        ]:
            col=find_col(h,keys)
            if col:
                mapped[name]=record.get(col,'')
        mapped['currency']=mapped.get('currency') or detect_currency(text)
        standard.append(mapped)
    buffer=io.StringIO();writer=csv.DictWriter(buffer,fieldnames=list(dict.fromkeys(key for row in standard for key in row)));writer.writeheader();writer.writerows(standard)
    result=parse_csv_bytes(buffer.getvalue().encode(), source_context=text)
    for row,(record,source_page,source_row) in zip(result,collected):
        row.source_page=source_page
        row.source_row=source_row
        serial_col=find_col(list(record),SERIAL_KEYS)
        row.source_serial=clean(record.get(serial_col)) if serial_col else row.source_serial
    return result


def _markdown_rows(text):
    """Adapt unfamiliar rectangular markdown tables to the shared resolver.

    The mature labelled path retains its strict wrapping rules. Unknown tables
    preserve every cell/row; a second dated table cannot be silently discarded.
    """
    blocks=[];block=[];page=None
    for line_number,line in enumerate(text.splitlines(),1):
        marker=re.match(r'^---\s*Page\s+(\d+)\s*---$',line.strip(),re.I)
        if marker:
            page=int(marker[1])
        if '|' not in line:
            if block: blocks.append(block);block=[]
            continue
        raw=line.strip()
        if raw.startswith('|'):
            raw=raw[1:]
            if raw.endswith('|'):raw=raw[:-1]
        cells=[clean(re.sub(r'\*\*|__','',c)) for c in raw.split('|')]
        if all(re.fullmatch(r'[:\- ]*',c) for c in cells):continue
        block.append((cells,page,line_number))
    if block:blocks.append(block)
    # A recognised schema must never use inference to bypass a row rejection.
    for block in blocks:
        for cells,_,_ in block:
            roles={header_field(c) for c in cells}
            if {'date','description'}.issubset(roles) and roles.intersection({'amount','debit','credit','combined'}):
                return _labelled_markdown_rows(text)
    from .layout_resolution import date_cell
    from .statement_metadata import balance_evidence
    result=[]
    for block in blocks:
        if not any(any(date_cell(c,text) for c in cells) for cells,_,_ in block):
            continue  # Non-dated account-summary boxes are not transaction tables.
        stream=io.StringIO();writer=csv.writer(stream)
        for cells,_,_ in block:writer.writerow(cells)
        parsed=parse_csv_bytes(stream.getvalue().encode(),source_context=text)
        source=[(cells,page,line) for cells,page,line in block
                if any(date_cell(c,text) for c in cells) and not balance_evidence(' '.join(cells))]
        if len(source)!=len(parsed):raise ValueError('incomplete_table_row')
        for row,(_,page,line) in zip(parsed,source):
            row.source_page=page;row.source_row=line
            row.statement_sequence=len(result)+1;result.append(row)
    return result or None



def _repair_chunk_local_sequences(rows):
    """Re-index canonical rows when one-page extraction chunks reset numbering."""
    if len(rows) < 2:
        return rows
    sequences = [row.statement_sequence for row in rows]
    if any(value is None for value in sequences):
        return rows
    if any(current <= previous for previous, current in zip(sequences, sequences[1:])):
        for index, row in enumerate(rows, 1):
            row.statement_sequence = index
    return rows


def _parse_statement_text(text):
    text = "\n".join(
        line for line in str(text or "").splitlines()
        if not line.startswith("@@STATEMENT_PROFILE\t")
    )
    out = []
    canonical_json_lines = [line for line in text.splitlines() if line.startswith("@@TXNJSON\t")]
    if canonical_json_lines:
        rejected = 0
        currency_context = detect_currency(text)
        for line in text.splitlines():
            if line.startswith("@@PAGE_CONTINUATION\t"):
                if not out:
                    # A page checkpoint is also parsed in isolation. The
                    # verified marker is applied when its preceding page joins.
                    continue
                previous = out[-1]
                try:
                    item = json.loads(line.split("\t", 1)[1])
                    if (not isinstance(item, dict)
                            or str(previous.source_serial) != item["previous_source_serial"]
                            or str(previous.running_balance) != item["previous_running_balance"]):
                        raise ValueError('invalid_continuation')
                    if 'previous_row_digest' in item:
                        from .source_rows import continuation_row_digest
                        if item['previous_row_digest']!=continuation_row_digest(previous):
                            raise ValueError('invalid_continuation')
                except (ValueError, KeyError, TypeError):
                    from .layout_diagnostics import record_layout_check
                    record_layout_check('page_continuation')
                    raise ValueError("incomplete_structured_extraction") from None
                suffix = clean(item.get("description"))
                if suffix:
                    previous.merchant_raw = normalize_narration(previous.merchant_raw + " " + suffix)
                    previous.description = normalize_narration(previous.description + " " + suffix)
                    previous.merchant_name = normalized_merchant_name(previous.description)
                reference = clean(item.get("reference"))
                if reference:
                    previous.bank_reference = clean((previous.bank_reference or "") + " " + reference)
                if item.get('binding')=='ruled_cells_and_preceding_row_digest':
                    previous.review_required=True
                    previous.review_fields=tuple(dict.fromkeys((*previous.review_fields,'page_continuation')))
                previous.extraction_evidence = {
                    **(previous.extraction_evidence or {}),
                    "page_continuation": {
                        "source_page": item.get("source_page"),
                        "fields": [key for key in ("description", "reference") if item.get(key)],
                    },
                }
                continue
            if not line.startswith("@@TXNJSON\t"):
                continue
            field = 'geometry_cells'
            try:
                item = json.loads(line.split("\t", 1)[1])
                if not isinstance(item, dict):
                    raise ValueError('invalid_canonical_row')
                field = 'description'
                raw = str(item.get("merchant_raw") or "")
                description = normalize_narration(str(item.get("description") or raw))
                if not description:
                    raise ValueError('invalid_canonical_row')
                pending_fields=(item.get('extraction_evidence') or {}).get('missing_fields',[])
                field = 'date'
                transaction_date = date.fromisoformat(item["transaction_date"]) if item.get('transaction_date') else None
                if transaction_date is None and 'transaction_date' not in pending_fields:raise ValueError('invalid_canonical_row')
                value_date = date.fromisoformat(item["value_date"]) if item.get("value_date") else None
                field = 'amount'
                amount_value = Decimal(str(item["amount"])).copy_abs()
                if not amount_value.is_finite():
                    raise ValueError('invalid_canonical_row')
                field = 'type'
                direction = clean(item.get("direction")).lower() or None
                if not amount_value.is_finite() or not description or (direction not in ("debit", "credit") and not(direction is None and 'direction' in pending_fields)):
                    raise ValueError("invalid_canonical_row")
                transaction_time = clean(item.get("transaction_time")).upper() or None
                if transaction_time and not re.fullmatch(r"\d{1,2}:\d{2}\s*(?:AM|PM)", transaction_time, re.I):
                    transaction_time = None
                field = 'serial'
                source_page = int(item["source_page"]) if item.get("source_page") is not None else None
                sequence = int(item.get("statement_sequence") or (len(out) + 1))
                field = 'balance'
                running_balance = parse_money(item["running_balance"], '.') if item.get("running_balance") not in (None, "") else None
                currency = str(item.get("currency") or currency_context or "XXX")
                bank_reference = (
                    clean(item.get("bank_reference"))
                    or infer_bank_reference(description)
                    or infer_bank_reference(raw)
                    or None
                )
                source_bbox = item.get("source_bbox")
                if source_bbox is not None and not isinstance(source_bbox, dict):
                    source_bbox = None
                extraction_evidence = item.get("extraction_evidence")
                if extraction_evidence is not None and not isinstance(extraction_evidence, dict):
                    extraction_evidence = None
                if currency == "XXX" and currency_context != "XXX":
                    currency = currency_context
                    extraction_evidence = {
                        **(extraction_evidence or {}),
                        "currency_source": "single_explicit_statement_currency",
                    }
                out.append(ParsedTransaction(
                    transaction_date,
                    raw,
                    normalized_merchant_name(description),
                    description,
                    amount_value,
                    currency,
                    direction,
                    .97,
                    source_page,
                    sequence,
                    bool((extraction_evidence or {}).get('column_resolution',{}).get('text_role_proposal')),
                    value_date,
                    transaction_time,
                    bank_reference,
                    running_balance,
                    sequence,
                    source_serial=clean(item.get("source_serial")) or None,
                    source_bbox=source_bbox,
                    extraction_evidence=extraction_evidence,
                    review_fields=tuple(dict.fromkeys([*pending_fields,*(field for field, needed in (("date_order", (extraction_evidence or {}).get("date_order_source") == "indian_default"), ("endpoint_corroboration", (extraction_evidence or {}).get("endpoint_corroboration") == "not_independently_corroborated"),('inferred_column',bool((extraction_evidence or {}).get('column_resolution',{}).get('inferred_fields')) and (extraction_evidence or {}).get('column_resolution',{}).get('balance_links_checked',0)<2),('description', bool((extraction_evidence or {}).get('column_resolution',{}).get('text_role_proposal')))) if needed)])),
                ))
            except (ValueError, KeyError, TypeError, InvalidOperation, json.JSONDecodeError):
                from .layout_diagnostics import record_layout_check
                record_layout_check('canonical_row', missing=(field,))
                rejected += 1
        if rejected:
            raise ValueError("incomplete_structured_extraction")
        out = deduplicate_source_rows(out)
        _repair_chunk_local_sequences(out)
        remainder = "\n".join(
            line for line in text.splitlines()
            if not line.startswith("@@TXNJSON\t")
        )
        if remainder.strip():
            out.extend(parse_statement_text(remainder))
        return out

    canonical_lines = [line for line in text.splitlines() if line.startswith("@@TXN\t")]
    if canonical_lines:
        rejected = 0
        for line in canonical_lines:
            fields = line.split("\t")
            if len(fields) != 11:
                rejected += 1
                continue
            try:
                transaction_date = date.fromisoformat(fields[1])
                value_date = date.fromisoformat(fields[3]) if fields[3] else None
                raw = fields[4]
                description = normalize_narration(raw)
                val = Decimal(fields[6]).copy_abs()
                direction = clean(fields[7]).lower()
                if not val.is_finite() or val < 0 or not description or direction not in ("debit", "credit"):
                    raise ValueError("invalid_canonical_row")
                transaction_time = clean(fields[2]).upper() or None
                if transaction_time and not re.fullmatch(r"\d{1,2}:\d{2}\s*(?:AM|PM)", transaction_time, re.I):
                    transaction_time = None
                source_page = int(fields[9]) if fields[9] else None
                sequence = int(fields[10]) if fields[10] else len(out) + 1
                out.append(ParsedTransaction(
                    transaction_date,
                    raw,
                    normalized_merchant_name(description),
                    description,
                    val,
                    detect_currency(text),
                    direction,
                    .96,
                    source_page,
                    sequence,
                    False,
                    value_date,
                    transaction_time,
                    clean(fields[5]) or infer_bank_reference(description) or infer_bank_reference(raw) or None,
                    parse_money(fields[8], '.') if fields[8] else None,
                    sequence,
                ))
            except (ValueError, InvalidOperation):
                rejected += 1
        if rejected:
            raise ValueError("incomplete_structured_extraction")
        out = deduplicate_source_rows(out)
        _repair_chunk_local_sequences(out)
        remainder = "\n".join(line for line in text.splitlines() if not line.startswith("@@TXN\t"))
        if remainder.strip():
            out.extend(parse_statement_text(remainder))
        return out

    table_rows = _markdown_rows(text)
    if table_rows is not None:
        return table_rows
    page = None
    page_pat = re.compile(r"^---\s*Page\s+(\d+)\s*---$", re.I)
    row_pat = re.compile(r"^(" + DATE_TOKEN_PATTERN + r")\s+(.*)$")
    current = None
    rejected = 0
    date_cells = [match.group(1) for line in text.splitlines()
                  if (match := row_pat.match(clean(line)))]
    date_policy = resolve_date_order(date_cells, context=text)
    date_order = date_policy.order
    from .financial import resolve_money_column
    money_tokens = []
    for line in text.splitlines():
        match = row_pat.match(clean(line))
        if match:
            try:
                money_tokens.append(_transaction_amount(match[2], token_only=True))
            except ValueError:
                pass
    money_decision = resolve_money_column(money_tokens,currency=detect_currency(text))
    if money_decision.requires_confirmation:
        raise AmbiguousMoneyFormat(money_tokens,money_decision)

    def finish(block):
        nonlocal rejected
        if not block:
            return
        d, parts, source_page, source_row = block
        tail = "\n".join(parts)
        try:
            val, direction, amount_start = _transaction_amount(tail,money_decision.decimal_separator,currency=detect_currency(text))
        except ValueError:
            rejected += 1
            return
        raw = re.sub(r"\s*\|\s*", " ", tail[:amount_start]).strip(" |-")
        description = normalize_narration(raw)
        if len(description) < 2 or re.fullmatch(r"[-\d,./ ]+", description):
            rejected += 1
            return
        out.append(ParsedTransaction(
            d,
            raw,
            normalized_merchant_name(description),
            description,
            val.copy_abs(),
            detect_currency(text),
            direction,
            .68,
            source_page,
            source_row,
            True,
            bank_reference=(
                infer_bank_reference(description)
                or infer_bank_reference(raw)
                or None
            ),
            extraction_evidence={"date_order_source": date_policy.source},
            review_fields=("date_order",) if date_policy.requires_review else (),
        ))

    for n, raw_line in enumerate(text.splitlines(), 1):
        line = clean(raw_line)
        if not line:
            continue
        page_match = page_pat.match(line)
        if page_match:
            finish(current)
            current = None
            page = int(page_match.group(1))
            continue
        match = row_pat.match(line)
        if match:
            finish(current)
            try:
                parsed_date = parse_date(match.group(1),date_order)
            except ValueError:
                rejected += 1
                current = None
                continue
            current = (parsed_date, [match.group(2)], page, n)
        elif current:
            current[1].append(str(raw_line).strip())

    finish(current)
    if rejected: raise ValueError(f"incomplete_extraction:{rejected}_rows_require_review")
    return out


def validate_extraction_confidence(rows):
    """Validate storage-safe amounts only. No balance-derived direction or confidence."""
    for row in rows:
        if not row.amount.is_finite() or row.amount < 0:
            raise ValueError("invalid_transaction_amount")
        row.confidence = min(row.confidence, .90)
        row.review_required = True
    return rows


def _confirm_source_currency(rows, source_text):
    from .financial import current_statement_interpretation,currency_evidence_codes,_CURRENCY_EXPONENTS
    chosen=current_statement_interpretation().get('statement_currency')
    if not chosen:
        return rows
    codes=currency_evidence_codes(source_text)
    if codes and codes!={chosen}:
        raise ValueError('contradictory_amount_currency')
    for row in rows:
        evidence=row.extraction_evidence or {}
        original=set(evidence.get('source_currency_candidates') or ())
        if original and original!={chosen} or row.currency not in ('XXX',chosen):
            raise ValueError('contradictory_amount_currency')
        if row.currency=='XXX':
            for number in (row.amount,row.running_balance):
                if number is not None and max(0,-number.normalize().as_tuple().exponent)>_CURRENCY_EXPONENTS[chosen]:
                    raise ValueError('invalid_amount_precision')
            row.currency=chosen
            row.review_fields=tuple(field for field in row.review_fields if field!='currency')
            row.extraction_evidence={**evidence,'currency_source':'user_confirmation','statement_currency':chosen}
    return rows


def parse_csv_bytes(data, *, source_context='', **kwargs):
    # Source evidence is checked on the original text, not only canonical rows.
    from .financial import currency_evidence_codes,current_statement_interpretation
    if not current_statement_interpretation().get('statement_currency'):
        return _parse_csv_bytes(data,source_context=source_context,**kwargs)
    text=_decode_csv(data)
    codes=currency_evidence_codes(source_context+'\n'+text)
    chosen=current_statement_interpretation()['statement_currency']
    if codes and codes!={chosen}:raise ValueError('contradictory_amount_currency')
    rows=_parse_csv_bytes(data,source_context=source_context,**kwargs)
    return _confirm_source_currency(rows,source_context+'\n'+text)


def parse_statement_text(text):
    return _confirm_source_currency(_parse_statement_text(text),text)


def positioned_transaction_analysis(analysis, decimal_mark):
    """Send positioned PDF/OCR evidence to the geometry reader without a header gate."""
    from .layout_resolution import recover_positioned_columns

    return recover_positioned_columns(analysis, decimal_mark)
