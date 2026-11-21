"""Indian bank-statement format detection and header vocabulary.

Detection is deliberately structural. Bank identity is diagnostic evidence only and is
never used to invent dates, amounts, direction, currency, or balances.
"""
import re
from .statement_vocabulary import (
    _HEADER_ALIASES_RAW, HEADER_ALIASES, HEADER_ALIAS_INDEX, MAX_HEADER_WORDS,
    normalize_header, header_field, detect_header_fields, table_family_from_fields,
)

_IFSC_BANKS = {
    "SBIN": ("SBI", "State Bank of India"),
    "HDFC": ("HDFC", "HDFC Bank"),
    "ICIC": ("ICICI", "ICICI Bank"),
    "UTIB": ("AXIS", "Axis Bank"),
    "KKBK": ("KOTAK", "Kotak Mahindra Bank"),
    "PUNB": ("PNB", "Punjab National Bank"),
    "BARB": ("BOB", "Bank of Baroda"),
    "CNRB": ("CANARA", "Canara Bank"),
    "UBIN": ("UNION", "Union Bank of India"),
    "CBIN": ("CBI", "Central Bank of India"),
    "BKID": ("BOI", "Bank of India"),
    "IDIB": ("INDIAN", "Indian Bank"),
    "IOBA": ("IOB", "Indian Overseas Bank"),
    "IBKL": ("IDBI", "IDBI Bank"),
    "YESB": ("YES", "YES Bank"),
    "INDB": ("INDUSIND", "IndusInd Bank"),
    "FDRL": ("FEDERAL", "Federal Bank"),
    "RATN": ("RBL", "RBL Bank"),
    "BDBL": ("BANDHAN", "Bandhan Bank"),
    "AUBL": ("AU", "AU Small Finance Bank"),
    "UJVN": ("UJJIVAN", "Ujjivan Small Finance Bank"),
    "ESFB": ("EQUITAS", "Equitas Small Finance Bank"),
    "DBSS": ("DBS", "DBS Bank India"),
    "HSBC": ("HSBC", "HSBC India"),
    "SCBL": ("SC", "Standard Chartered Bank"),
    "CITI": ("CITI", "Citibank India"),
}

_BANKS = (
    ("SBI", "State Bank of India", (r"\bstate\s+bank\s+of\s+india\b", r"\bsbi\b(?!\s+cards?\b)")),
    ("HDFC", "HDFC Bank", (r"\bhdfc\s+bank\b",)),
    ("ICICI", "ICICI Bank", (r"\bicici\s+bank\b",)),
    ("AXIS", "Axis Bank", (r"\baxis\s+bank\b",)),
    ("KOTAK", "Kotak Mahindra Bank", (r"\bkotak(?:\s+mahindra)?\s+bank\b",)),
    ("PNB", "Punjab National Bank", (r"\bpunjab\s+national\s+bank\b", r"\bpnb\b")),
    ("BOB", "Bank of Baroda", (r"\bbank\s+of\s+baroda\b",)),
    ("CANARA", "Canara Bank", (r"\bcanara\s+bank\b",)),
    ("UNION", "Union Bank of India", (r"\bunion\s+bank\s+of\s+india\b",)),
    ("CBI", "Central Bank of India", (r"\bcentral\s+bank\s+of\s+india\b",)),
    ("BOI", "Bank of India", (r"\bbank\s+of\s+india\b",)),
    ("INDIAN", "Indian Bank", (r"\bindian\s+bank\b",)),
    ("IOB", "Indian Overseas Bank", (r"\bindian\s+overseas\s+bank\b",)),
    ("IDBI", "IDBI Bank", (r"\bidbi\s+bank\b",)),
    ("YES", "YES Bank", (r"\byes\s+bank\b",)),
    ("INDUSIND", "IndusInd Bank", (r"\bindusind\s+bank\b",)),
    ("FEDERAL", "Federal Bank", (r"\bfederal\s+bank\b",)),
    ("RBL", "RBL Bank", (r"\brbl\s+bank\b",)),
    ("BANDHAN", "Bandhan Bank", (r"\bbandhan\s+bank\b",)),
    ("AU", "AU Small Finance Bank", (r"\bau\s+small\s+finance\s+bank\b",)),
    ("UJJIVAN", "Ujjivan Small Finance Bank", (r"\bujjivan\s+small\s+finance\s+bank\b",)),
    ("EQUITAS", "Equitas Small Finance Bank", (r"\bequitas\s+small\s+finance\s+bank\b",)),
    ("DBS", "DBS Bank India", (r"\bdbs\s+bank(?:\s+india)?\b",)),
    ("HSBC", "HSBC India", (r"\bhsbc(?:\s+bank)?\b",)),
    ("SC", "Standard Chartered Bank", (r"\bstandard\s+chartered(?:\s+bank)?\b",)),
    ("CITI", "Citibank India", (r"\bcitibank\b", r"\bciti\s+bank\b")),
)

# Diagnostic institution labels; parsing never depends on these identities.
# Match distinctive branded names, not short acronyms or payment-rail tokens.
_GLOBAL_BANKS = (
    ("CHASE", "JPMorgan Chase", (r"\bjpmorgan\s+chase\b", r"\bchase\s+bank\b")),
    ("BOFA", "Bank of America", (r"\bbank\s+of\s+america\b",)),
    ("WELLS", "Wells Fargo", (r"\bwells\s+fargo\b",)),
    ("CAPONE", "Capital One", (r"\bcapital\s+one\s+bank\b",)),
    ("BARCLAYS", "Barclays", (r"\bbarclays\s+(?:bank|plc)\b",)),
    ("LLOYDS", "Lloyds Bank", (r"\blloyds\s+bank\b",)),
    ("NATWEST", "NatWest", (r"\bnatwest\s+(?:bank|group)\b",)),
    ("MONZO", "Monzo Bank", (r"\bmonzo\s+bank\b",)),
    ("STARLING", "Starling Bank", (r"\bstarling\s+bank\b",)),
    ("ING", "ING Bank", (r"\bing\s+bank\b",)),
    ("DEUTSCHE", "Deutsche Bank", (r"\bdeutsche\s+bank\b",)),
    ("COMMERZ", "Commerzbank", (r"\bcommerzbank\b",)),
    ("BNP", "BNP Paribas", (r"\bbnp\s+paribas\b",)),
    ("SANTANDER", "Santander", (r"\bbanco\s+santander\b", r"\bsantander\s+bank\b")),
    ("BBVA", "BBVA", (r"\bbanco\s+bilbao\s+vizcaya\b", r"\bbbva\s+bank\b")),
    ("UNICREDIT", "UniCredit", (r"\bunicredit\s+(?:bank|spa)\b",)),
    ("RABO", "Rabobank", (r"\brabobank\b",)),
    ("ABN", "ABN AMRO", (r"\babn\s+amro\b",)),
    ("UBS", "UBS", (r"\bubs\s+(?:bank|switzerland)\b",)),
    ("NORDEA", "Nordea", (r"\bnordea\s+bank\b",)),
    ("ENBD", "Emirates NBD", (r"\bemirates\s+nbd\b",)),
    ("MASHREQ", "Mashreq Bank", (r"\bmashreq\s+bank\b",)),
    ("ADCB", "Abu Dhabi Commercial Bank", (r"\babu\s+dhabi\s+commercial\s+bank\b",)),
    ("FAB", "First Abu Dhabi Bank", (r"\bfirst\s+abu\s+dhabi\s+bank\b",)),
    ("ALRAJHI", "Al Rajhi Bank", (r"\bal\s+rajhi\s+bank\b",)),
    ("OCBC", "OCBC Bank", (r"\bocbc\s+bank\b",)),
    ("UOB", "United Overseas Bank", (r"\bunited\s+overseas\s+bank\b",)),
    ("MAYBANK", "Maybank", (r"\bmaybank\b",)),
    ("CIMB", "CIMB Bank", (r"\bcimb\s+bank\b",)),
    ("CBA", "Commonwealth Bank of Australia", (r"\bcommonwealth\s+bank\b",)),
    ("WESTPAC", "Westpac", (r"\bwestpac\s+bank\b",)),
    ("ANZ", "ANZ", (r"\baustralia\s+and\s+new\s+zealand\s+banking\b",)),
    ("RBC", "Royal Bank of Canada", (r"\broyal\s+bank\s+of\s+canada\b",)),
    ("SCOTIA", "Scotiabank", (r"\bscotiabank\b",)),
    ("BMO", "Bank of Montreal", (r"\bbank\s+of\s+montreal\b",)),
    ("NUBANK", "Nubank", (r"\bnubank\s+(?:s\.?a\.?|banco)\b",)),
    ("ITAU", "Itaú Unibanco", (r"\bita[uú]\s+unibanco\b",)),
    ("MUFG", "MUFG Bank", (r"\bmufg\s+bank\b",)),
    ("MIZUHO", "Mizuho Bank", (r"\bmizuho\s+bank\b",)),
    ("SMBC", "Sumitomo Mitsui Banking Corporation", (r"\bsumitomo\s+mitsui\s+banking\b",)),
    ("ICBC", "Industrial and Commercial Bank of China", (r"\bindustrial\s+and\s+commercial\s+bank\s+of\s+china\b",)),
    ("ABSA", "Absa Bank", (r"\babsa\s+bank\b",)),
    ("CAPITEC", "Capitec Bank", (r"\bcapitec\s+bank\b",)),
)


def detect_bank(text: str):
    """Return a diagnostic bank hint without changing financial interpretation."""
    # Stop identity evidence at the transaction header. A beneficiary name in
    # a ledger is not evidence about the issuing bank, even on a short page.
    header_lines = []
    for line in str(text or "")[:2500].splitlines():
        normalized = normalize_header(line)
        starts_with_column = any(
            normalized.startswith(alias)
            for alias in HEADER_ALIASES["date"] | HEADER_ALIASES["serial"]
        )
        if starts_with_column and table_family_from_fields(detect_header_fields(line)):
            break
        header_lines.append(line)
    header = "\n".join(header_lines)
    for code, name, patterns in (*_BANKS, *_GLOBAL_BANKS):
        if any(re.search(pattern, header, re.I) for pattern in patterns):
            return {"bank_code": code, "bank_name": name}

    # Some exported statements omit the bank name in their text layer but keep
    # the account-header IFSC. Restrict fallback detection to an early header
    # region and require an explicit IFSC label plus a valid 11-character code.
    # Transaction narrations containing beneficiary IFSCs therefore cannot
    # override an already-detected bank name and are unlikely to enter this path.
    matches = re.findall(
        r"(?i)\bIFSC(?:\s+CODE)?\s*[:\-]?\s*([A-Z]{4}0[A-Z0-9]{6})\b",
        header,
    )
    prefixes = {
        match[:4].upper()
        for match in matches
        if match[:4].upper() in _IFSC_BANKS
    }
    if len(prefixes) == 1:
        code, name = _IFSC_BANKS[next(iter(prefixes))]
        return {"bank_code": code, "bank_name": name}
    return {"bank_code": None, "bank_name": None}



def detect_statement_profile(text: str):
    from .layout_registry import profile_for_fields
    bank = detect_bank(text)
    fields = detect_header_fields(text)
    family = table_family_from_fields(fields)
    source = str(text or "")
    domestic_bank_codes = {
        code for code, _name, _patterns in _BANKS
    } - {"HSBC", "SC", "DBS", "CITI"}
    india_rail_or_currency = re.search(
        r"(?i)(?:\bINR\b|₹|\bIFSC\b|\bUPI\b|\bNEFT\b|\bRTGS\b|\bIMPS\b)",
        source,
    )
    indian_evidence = bool(
        bank["bank_code"] in domestic_bank_codes or india_rail_or_currency
    )
    return {
        **bank,
        "is_indian_statement": bool(indian_evidence and family),
        **profile_for_fields(fields),
        "table_family": family,
        "header_fields": sorted(fields),
    }


def looks_like_statement_table(text: str) -> bool:
    """Detect complete or visibly damaged financial tables.

    A partial labelled table must route to geometry/recovery rather than fall
    through to unlabelled text parsing, which cannot preserve empty money cells.
    """
    fields = detect_header_fields(text)
    return (
        {"date", "description"}.issubset(fields)
        and bool(fields.intersection({"debit", "credit", "amount", "type", "balance"}))
    )
