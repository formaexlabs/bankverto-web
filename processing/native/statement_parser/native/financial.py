"""Strict source parsing. Ambiguity is surfaced instead of silently changing money."""
import re
import json
from pathlib import Path
import unicodedata
from datetime import datetime
from decimal import Decimal, InvalidOperation
from dataclasses import dataclass, replace
from contextvars import ContextVar


_CURRENCY_DATA = json.loads(Path(__file__).with_name('currency_data.json').read_text())
_CURRENCY_CODES = tuple(code for code in _CURRENCY_DATA['codes'] if code != 'XXX')
_CURRENCY_CODE_PATTERN = re.compile(r'\b(?:' + '|'.join(_CURRENCY_CODES) + r')\b', re.I)
_CURRENCY_STRIP_PATTERN = re.compile(_CURRENCY_CODE_PATTERN.pattern + r'|\bRs\.?(?=\s|$)|[₹$£€]', re.I)
_ISO4217_DATA = json.loads(Path(__file__).with_name('iso4217_minor_units.json').read_text())
_LOCALE_DATA = json.loads(Path(__file__).with_name('statement_locale_data.json').read_text())
_CURRENCY_EXPONENTS = _ISO4217_DATA['minor_units']
STATEMENT_SCALE = 4
STATEMENT_MAGNITUDE_LIMIT = Decimal("10000000000000000")  # numeric(20,4)
_CANONICAL_MONEY = re.compile(r"-?[0-9]+(?:\.[0-9]{1,4})?")
_CONFIRMED_DECIMAL_SEPARATOR = ContextVar('confirmed_decimal_separator', default=None)
_STATEMENT_INTERPRETATION = ContextVar('statement_interpretation',default={})


def current_statement_interpretation():
    return dict(_STATEMENT_INTERPRETATION.get())


def set_statement_interpretation(value):
    value = dict(value or {})
    if set(value)-{'statement_locale','amount_convention','statement_date_order','statement_currency'}:
        raise ValueError('invalid_statement_interpretation')
    locale=value.get('statement_locale')
    if locale is not None and (not isinstance(locale,str) or locale not in _LOCALE_DATA['languages']):
        raise ValueError('invalid_statement_interpretation')
    if value.get('amount_convention') not in (None,'positive_credit','positive_debit'):
        raise ValueError('invalid_statement_interpretation')
    if value.get('statement_date_order') not in (None,'DMY','MDY'):
        raise ValueError('invalid_statement_interpretation')
    currency=value.get('statement_currency')
    if currency is not None and (not isinstance(currency,str) or _CURRENCY_EXPONENTS.get(currency) is None):
        raise ValueError('invalid_statement_interpretation')
    return _STATEMENT_INTERPRETATION.set({k:v for k,v in value.items() if v is not None})


def reset_statement_interpretation(token):
    _STATEMENT_INTERPRETATION.reset(token)


def set_decimal_separator(separator):
    if separator not in (None, '.', ','):
        raise ValueError('invalid_decimal_separator')
    return _CONFIRMED_DECIMAL_SEPARATOR.set(separator)


def current_decimal_separator():
    return _CONFIRMED_DECIMAL_SEPARATOR.get()


def reset_decimal_separator(token):
    _CONFIRMED_DECIMAL_SEPARATOR.reset(token)


@dataclass(frozen=True)
class MoneyFormatDecision:
    decimal_separator: str | None
    candidates: tuple[str, ...]
    source: str
    requires_confirmation: bool = False

    def evidence(self):
        # No raw money or candidate values are saved as ordinary metadata.
        return {'decimal_separator': self.decimal_separator, 'source': self.source}


class AmbiguousMoneyFormat(ValueError):
    def __init__(self, tokens, decision):
        super().__init__('ambiguous_amount_format')
        self.raw_tokens = tuple(tokens)  # Transient only; original upload is retained.
        self.decision = decision


def resolve_money_column(tokens, *, currency=None, decimal_separator=None):
    """Intersect strict interpretations across a complete source money column.

    Currency exponents constrain candidates, never supply a bank/country locale.
    A three-place KWD column can remain uniformly rescalable; balancing that
    same ledger does not constitute independent evidence for either scale.
    """
    tokens = list(tokens)
    currencies = list(currency) if isinstance(currency, (list, tuple)) else [currency] * len(tokens)
    if len(currencies) != len(tokens):
        raise ValueError('invalid_currency')
    if decimal_separator not in (None, '.', ','):
        raise ValueError('invalid_decimal_separator')
    explicit = decimal_separator or current_decimal_separator()
    if explicit not in (None, '.', ','):
        raise ValueError('invalid_decimal_separator')
    if explicit:
        return MoneyFormatDecision(explicit, (explicit,), 'user_confirmation')
    possible = {'.', ','}
    values = {'.': [], ',': []}
    any_values = False
    for raw, code in zip(tokens, currencies):
        if str(raw or '').strip() in ('', '-', '—'):
            continue
        code = code or detect_currency(raw)
        valid = {}
        syntactic = False
        for separator in ('.', ','):
            try:
                value = parse_money(raw, separator, currency=code)
                syntactic = True
                # Arabic decimal/grouping characters are explicit format evidence.
                if ('\u066b' in str(raw) or '\u066c' in str(raw)) and separator != '.':
                    continue
                exponent = _CURRENCY_EXPONENTS.get(code)
                if exponent is None:
                    # Historic/unknown codes and ISO N.A. entries do not carry
                    # a known minor-unit constraint. Keep ambiguity explicit.
                    exponent = STATEMENT_SCALE
                # Extra printed zeroes do not change a currency's exact value.
                fractional = max(0, -value.normalize().as_tuple().exponent) if value else 0
                if fractional <= exponent:
                    valid[separator] = value
            except ValueError:
                continue
        if not valid:
            if syntactic:
                raise ValueError('invalid_amount_precision')
            # Malformed cells are rejected by their original row parser, never
            # silently dropped; do not let them supply formatting evidence.
            continue
        any_values = True
        possible.intersection_update(valid)
        for separator, value in valid.items():
            values[separator].append(value)
    if not possible:
        raise ValueError('inconsistent_amount_format')
    if not any_values or (len(possible) == 2 and values['.'] == values[',']):
        return MoneyFormatDecision('.', ('.', ','), 'separator_neutral')
    if len(possible) == 1:
        separator = next(iter(possible))
        return MoneyFormatDecision(separator, (separator,), 'column_tokens')
    return MoneyFormatDecision(None, ('.', ','), 'ambiguous_column', True)


def resolve_money_columns(columns, *, currency=None, decimal_separator=None, formats=None):
    decisions = {name: resolve_money_column(values, currency=currency,
                 decimal_separator=(formats or {}).get(name, decimal_separator))
                 for name, values in columns.items()}
    witnesses = {d.decimal_separator for d in decisions.values()
                 if not d.requires_confirmation and d.source != 'separator_neutral'}
    if len(witnesses) == 1:
        witness = next(iter(witnesses))
        for name, decision in decisions.items():
            if decision.requires_confirmation and witness in decision.candidates:
                decisions[name] = replace(decision, decimal_separator=witness,
                    candidates=(witness,), source='table_column_witness', requires_confirmation=False)
    return decisions


def validate_financial_rows(rows, *, allow_review=False):
    """The SQL persistence contract, checked before any paid enrichment work.

    No float conversion or rounding: strings are the canonical JSON wire type.
    Unknown source currency (XXX) remains available for explicit review.
    """
    for row in rows:
        pending=row.get('review_pending_fields') or []
        missing_direction=allow_review and isinstance(pending,list) and 'direction' in pending and row.get('direction') is None
        if row.get("currency") not in _CURRENCY_DATA["codes"] or (row.get("direction") not in ("debit", "credit") and not missing_direction):
            raise ValueError("invalid_financial_fields")
        for field in ("amount", "running_balance"):
            value = row.get(field)
            if field == "running_balance" and value is None:
                continue
            if not isinstance(value, str) or len(value) > 22 or not _CANONICAL_MONEY.fullmatch(value):
                raise ValueError("invalid_financial_fields")
            number = Decimal(value)
            if abs(number) >= STATEMENT_MAGNITUDE_LIMIT or (field == "amount" and value.startswith("-")):
                raise ValueError("invalid_financial_fields")
# Currency codes can also be bank references, branch labels or ordinary words.
# Require accounting context rather than interpreting every three-letter token.
_QUALIFIED_SYMBOLS = {'US$':'USD', 'CA$':'CAD', 'AU$':'AUD', 'A$':'AUD',
                      'NZ$':'NZD', 'HK$':'HKD', 'SG$':'SGD', 'S$':'SGD', 'NT$':'TWD',
                      'R$':'BRL', 'CN¥':'CNY', 'JP¥':'JPY'}
_SYMBOL_PATTERN = re.compile('|'.join(re.escape(symbol) for symbol in sorted(_QUALIFIED_SYMBOLS, key=len, reverse=True)))



def _normalize_decimal_digits(value):
    """Normalize Unicode decimal digits without transliterating arbitrary text."""
    output = []
    for char in str(value or ""):
        try:
            output.append(str(unicodedata.decimal(char)))
        except (TypeError, ValueError):
            output.append(char)
    return "".join(output)


def parse_money(value, decimal_separator=None, *, expected_direction=None, currency=None):
    source = unicodedata.normalize("NFKC", _normalize_decimal_digits(value))
    source = (
        source.strip()
        .replace("\u2212", "-")
        .replace("\u00a0", " ")
        .replace("\u202f", " ")
        .replace("\u066b", ".")
        .replace("\u066c", ",")
    )
    explicit_codes = set(_CURRENCY_CODE_PATTERN.findall(source.upper()))
    explicit_codes.update(_QUALIFIED_SYMBOLS[match.group()] for match in _SYMBOL_PATTERN.finditer(source))
    if currency is not None:
        if currency not in (*_CURRENCY_CODES, 'XXX'):
            raise ValueError('invalid_currency')
        if explicit_codes and currency != 'XXX' and explicit_codes != {currency}:
            raise ValueError('contradictory_amount_currency')
        if currency != 'XXX':
            explicit_codes.add(currency)
    text = source
    text = _SYMBOL_PATTERN.sub('', text)
    text = _CURRENCY_STRIP_PATTERN.sub("", text).strip()
    from .statement_directions import canonical_money_markers
    text = canonical_money_markers(text)

    # Indian statements commonly print whole-rupee notation as "1,234.00/-".
    # The slash is essential evidence that this trailing minus is typography,
    # not a debit sign. Strip only that exact terminal form.
    exact_rupee_suffix = bool(re.search(r"/\s*-\s*$", text))
    if exact_rupee_suffix:
        text = re.sub(r"/\s*-\s*$", "", text).strip()

    # Several Indian core-banking exports, including Union Bank layouts,
    # print direction as a terminal parenthesized marker: "300.00 (Dr)".
    # Treat only a terminal CR/DR token as direction evidence; arbitrary
    # parenthesized text remains invalid amount syntax below.
    parenthesized_marker_match = re.search(r"(?i)\s*\((CR|DR)\.?\)\s*$", text)
    parenthesized_marker = (
        parenthesized_marker_match.group(1).upper()
        if parenthesized_marker_match else None
    )
    if parenthesized_marker_match:
        text = text[:parenthesized_marker_match.start()].strip()

    prefix_match = re.match(r"(?i)^\s*(CR|DR)\.?\s+", text)
    suffix_match = re.search(r"(?i)\s+(CR|DR)\.?\s*$", text)
    prefix_marker = prefix_match.group(1).upper() if prefix_match else None
    suffix_marker = suffix_match.group(1).upper() if suffix_match else None
    markers = {
        value for value in (prefix_marker, suffix_marker, parenthesized_marker)
        if value
    }
    if len(markers) > 1:
        raise ValueError("contradictory_amount_direction")
    marker = next(iter(markers), None)
    if prefix_match:
        text = text[prefix_match.end():].strip()
    if suffix_match:
        # Re-evaluate against the prefix-stripped text so indices cannot be
        # reused after mutation.
        trailing = re.search(r"(?i)\s+(CR|DR)\.?\s*$", text)
        if trailing:
            text = text[:trailing.start()].strip()

    if text.count("(") > 1 or text.count(")") > 1:
        raise ValueError("invalid_amount")
    paren_negative = text.startswith("(") and text.endswith(")")
    if ("(" in text or ")" in text) and not paren_negative:
        raise ValueError("invalid_amount")
    if paren_negative:
        text = text[1:-1].strip()

    leading = text[0] if text[:1] in ("+", "-") else None
    trailing = text[-1] if text[-1:] in ("+", "-") else None
    if leading and trailing:
        raise ValueError("invalid_amount")
    explicit_sign = leading or trailing
    if leading:
        text = text[1:].strip()
    elif trailing:
        text = text[:-1].strip()
    if re.search(r"[+-]", text):
        raise ValueError("invalid_amount")

    if exact_rupee_suffix and explicit_sign:
        raise ValueError("contradictory_amount_direction")
    if marker == "CR" and (paren_negative or explicit_sign == "-"):
        raise ValueError("contradictory_amount_direction")
    if marker == "DR" and explicit_sign == "+":
        raise ValueError("contradictory_amount_direction")
    negative = paren_negative or explicit_sign == "-" or marker == "DR"
    if expected_direction is not None:
        if expected_direction not in ("credit", "debit"):
            raise ValueError("invalid_direction")
        if (paren_negative or explicit_sign or marker) and (
            ("debit" if negative else "credit") != expected_direction
        ):
            raise ValueError("contradictory_amount_direction")

    if re.search(r"(?<=\d)[ '\u2019](?=\d)", text):
        whole = re.split(r"[.,]", text, maxsplit=1)[0]
        sep = r"[ '\u2019]"
        if not (
            re.fullmatch(r"\d{1,3}(?:" + sep + r"\d{3})+", whole)
            or re.fullmatch(r"\d{1,2}(?:" + sep + r"\d{2})*" + sep + r"\d{3}", whole)
        ):
            raise ValueError("invalid_amount_grouping")
    text = re.sub(r"(?<=\d)[ '\u2019](?=\d)", "", text)

    if not re.fullmatch(r"\d+(?:[.,]\d+)*", text):
        raise ValueError("invalid_amount")
    if decimal_separator not in (None, ".", ","):
        raise ValueError("invalid_decimal_separator")
    if decimal_separator is None:
        decision = resolve_money_column([value], currency=currency)
        if decision.requires_confirmation:
            raise AmbiguousMoneyFormat([value], decision)
        decimal_separator = decision.decimal_separator

    grouping = "," if decimal_separator == "." else "."
    whole, separator, fraction = text.rpartition(decimal_separator)
    if not separator:
        whole, fraction = text, ""
    if grouping in whole and not (
        re.fullmatch(r"\d{1,3}(?:" + re.escape(grouping) + r"\d{3})+", whole)
        or re.fullmatch(r"\d{1,2}(?:" + re.escape(grouping) + r"\d{2})*" + re.escape(grouping) + r"\d{3}", whole)
    ):
        raise ValueError("invalid_amount_grouping")
    if separator and (not fraction.isdigit() or len(fraction) > STATEMENT_SCALE):
        raise ValueError("invalid_amount_precision")

    try:
        number = Decimal(whole.replace(grouping, "") + ("." + fraction if separator else ""))
    except InvalidOperation as exc:
        raise ValueError("invalid_amount") from exc
    if not number.is_finite() or number >= STATEMENT_MAGNITUDE_LIMIT:
        raise ValueError("invalid_amount")
    return -number if negative else number



# Apply explicit printed-month equivalents to whole date tokens only.
# This never changes a slash-date order or the underlying source narration.
_PRINTED_MONTHS = {
    # French
    "janvier":"Jan", "janv":"Jan", "fevrier":"Feb", "fevr":"Feb",
    "mars":"Mar", "avril":"Apr", "avr":"Apr", "mai":"May",
    "juin":"Jun", "juillet":"Jul", "juil":"Jul", "aout":"Aug",
    "septembre":"Sep", "sept":"Sep", "octobre":"Oct",
    "novembre":"Nov", "decembre":"Dec",
    # German
    "januar":"Jan", "februar":"Feb", "marz":"Mar", "maerz":"Mar",
    "juni":"Jun", "juli":"Jul", "oktober":"Oct", "okt":"Oct",
    "dezember":"Dec", "dez":"Dec",
    # Spanish
    "enero":"Jan", "ene":"Jan", "febrero":"Feb", "marzo":"Mar",
    "abril":"Apr", "abr":"Apr", "mayo":"May", "junio":"Jun",
    "julio":"Jul", "agosto":"Aug", "ago":"Aug", "setiembre":"Sep",
    "set":"Sep", "octubre":"Oct", "noviembre":"Nov",
    "diciembre":"Dec", "dic":"Dec",
    # Portuguese
    "janeiro":"Jan", "fevereiro":"Feb", "marco":"Mar",
    "maio":"May", "junho":"Jun", "julho":"Jul",
    "setembro":"Sep", "outubro":"Oct", "dezembro":"Dec",
    # Italian
    "gennaio":"Jan", "gen":"Jan", "febbraio":"Feb",
    "maggio":"May", "mag":"May", "giugno":"Jun", "giu":"Jun",
    "luglio":"Jul", "lug":"Jul", "settembre":"Sep", "ottobre":"Oct", "ott":"Oct",
    "dicembre":"Dec",
    # Dutch
    "januari":"Jan", "februari":"Feb", "maart":"Mar",
    "mrt":"Mar", "mei":"May", "augustus":"Aug",
}
_PRINTED_DATE = re.compile(
    r"^(\d{1,2})[ .\/-]+([^\W\d_]{3,15})\.?[ .\/-]+(\d{2,4})$",
    re.UNICODE,
)


def _normalize_printed_month_date(value,locale=None):
    # Spanish and Portuguese long-form dates use a grammatical connector
    # around the month. Normalize only this complete, anchored form.
    connector = re.fullmatch(
        r"(\d{1,2})\s+de\s+([^\W\d_]{3,15})\.?\s+de\s+(\d{2,4})",
        value,
        re.IGNORECASE | re.UNICODE,
    )
    if connector:
        value = f"{connector[1]} {connector[2]} {connector[3]}"
    # CLDR format + stand-alone forms include inflected and non-Latin months.
    # A cross-language collision remains ambiguous instead of picking a locale.
    for pattern in (r'^(\d{1,2})[ .\/-]+(.+?)[ .\/-]+(\d{2,4})$',
                    r'^(.+?)\s+(\d{1,2}),?\s+(\d{4})$'):
        match=re.fullmatch(pattern,value)
        if not match:
            continue
        day,name,year=match.groups() if pattern.startswith(r'^(\d') else (match[2],match[1],match[3])
        key=''.join(c for c in unicodedata.normalize('NFKD',name.casefold()) if c.isalnum())
        months=(_LOCALE_DATA['months'] if locale=='und' else
                _LOCALE_DATA['months_by_language'].get(locale.split('-')[0].lower(),{}) if locale else
                _LOCALE_DATA['months_by_language']['en'] if key in _LOCALE_DATA['months_by_language']['en'] else _LOCALE_DATA['months']).get(key,[])
        if len(months)==1:
            return f'{year}-{months[0]:02d}-{int(day):02d}' if len(year)==4 else f'{day} {datetime(2000,months[0],1).strftime("%b")} {year}'
        if len(months)>1:
            raise ValueError('ambiguous_date_locale')
    folded = unicodedata.normalize("NFKD", value.casefold())
    folded = "".join(char for char in folded if not unicodedata.combining(char))
    match = _PRINTED_DATE.fullmatch(folded)
    if not match:
        return value
    day, name, year = match.groups()
    english_month = _PRINTED_MONTHS.get(name)
    return f"{day} {english_month} {year}" if english_month else value


def normalize_numeric_date_token(value):
    """Remove only whitespace around repeated separators of a complete date.

    Geometry engines can emit adjacent date glyph groups as separate tokens.
    No missing digit, separator, year or order is supplied by this normalization.
    """
    match = re.fullmatch(r"(\d{1,4})[ \t]*([./-])[ \t]*(\d{1,2})[ \t]*\2[ \t]*(\d{1,4})", str(value))
    return match[2].join((match[1], match[3], match[4])) if match else value


def parse_date(value, order="DMY", *, locale=None):
    if order not in ("DMY", "MDY"):
        raise ValueError("invalid_date_order")
    text = re.sub(r"\s+", " ", unicodedata.normalize("NFKC", _normalize_decimal_digits(value))).strip()
    text = normalize_numeric_date_token(text)
    from .statement_calendars import explicit_calendar_date
    explicit = explicit_calendar_date(text, order)
    if explicit is not None:
        return explicit
    # Printed East Asian dates specify year/month/day without locale inference.
    cjk = re.fullmatch(r"(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日", text)
    korean = re.fullmatch(r"(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일", text)
    if cjk or korean:
        try:
            year, month, day = (cjk or korean).groups()
            result=datetime(int(year), int(month), int(day)).date()
            if not 1800<=result.year<=2200:
                raise ValueError('unsupported_statement_calendar')
            return result
        except ValueError as exc:
            if str(exc)=='unsupported_statement_calendar':raise
            raise ValueError("invalid_transaction_date") from exc
    text = _normalize_printed_month_date(text,locale or _STATEMENT_INTERPRETATION.get().get('statement_locale'))
    text = re.sub(r"(?i)(\d[ -]?)Sept(?=[ -]?\d)", r"\1Sep", text)
    formats = [
        "%Y-%m-%d", "%Y/%m/%d", "%Y.%m.%d", "%d %b %Y", "%d %B %Y",
        "%d-%b-%Y", "%d-%B-%Y", "%d%b%Y", "%d%B%Y",
        "%d %b %y", "%d %B %y", "%d-%b-%y", "%d-%B-%y", "%d%b%y", "%d%B%y",
        "%b %d, %Y", "%B %d, %Y", "%b %d %Y", "%B %d %Y",
        "%d %b, %Y", "%d %B, %Y",
    ]
    prefix = "%m/%d/" if order == "MDY" else "%d/%m/"
    formats += [
        prefix + "%Y", prefix + "%y",
        (prefix + "%Y").replace("/", "-"),
        (prefix + "%y").replace("/", "-"),
        (prefix + "%Y").replace("/", "."),
        (prefix + "%y").replace("/", "."),
    ]
    for fmt in formats:
        try:
            result=datetime.strptime(text, fmt).date()
        except ValueError:
            continue
        if not 1800<=result.year<=2200:
            raise ValueError('unsupported_statement_calendar')
        return result
    raise ValueError("invalid_transaction_date")


def currency_evidence_codes(text):
    source = str(text or "")
    codes = set()
    for match in _CURRENCY_CODE_PATTERN.finditer(source.upper()):
        code = match.group()
        before = source[max(0, match.start()-40):match.start()]
        after = source[match.end():match.end()+24]
        labelled = re.search(r'(?i)(?:currency|ccy|devise|moneda|w[aä]hrung|moeda)\s*[:=|]?\s*$', before)
        header = re.search(r'(?i)(?:amount|balance|debit|credit|withdrawals?|deposits?)\s*[\[(]\s*$', before)
        line_start = source.rfind('\n', 0, match.start()) + 1
        standalone = (not source[line_start:match.start()].strip()
                      and re.match(r'[ \t]*(?:\r?\n|$)', source[match.end():]))
        # Explicit conjunction with the supported full currency name is also
        # evidence of a competing currency, rather than permission to ignore it.
        labelled_pair = re.search(r'(?i)(?:currenc(?:y|ies)|ccy|amount|balance)\s*[:=|\[(]?\s*[A-Z]{3}(?:\s*(?:and|or|/|,|&)\s*[A-Z]{3})*\s*(?:and|or|/|,|&)\s*$', before)
        named_pair = re.search(r'(?i)\bindian\s+rupees?\s*(?:and|or|/|,|&)\s*$', before)
        # A reference such as BRB-001527549753 is not a currency amount.
        adjacent = re.match(r'\s+[+−-]?\d', after) or re.search(r'\d(?:[.,]\d+)?\s+$', before)
        if not (labelled or header or adjacent or standalone or named_pair or labelled_pair):
            continue
        codes.add(code)
    codes.update(_QUALIFIED_SYMBOLS[match.group()] for match in _SYMBOL_PATTERN.finditer(source))
    # An explicitly printed full currency name is evidence; a bank/country
    # name or the ambiguous word "rupee" alone is not.
    if re.search(r"(?i)\bindian\s+rupees?\b", source):
        codes.add("INR")
    for symbol, code in (("₹", "INR"), ("£", "GBP"), ("€", "EUR")):
        if symbol in source:
            codes.add(code)
    # A bare '$' is deliberately unresolved; USD/CAD/AUD/NZD/SGD/HKD and
    # others use dollar signs, so country inference alone is not accounting evidence.
    return codes


def detect_currency(text, fallback="XXX"):
    codes=currency_evidence_codes(text)
    return next(iter(codes)) if len(codes)==1 else fallback
