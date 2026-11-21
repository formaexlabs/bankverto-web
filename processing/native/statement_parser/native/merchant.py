import re
import unicodedata
from collections import Counter, defaultdict
from .identity_display import display_identity_name, strip_web_wrapper
from .transaction_semantics import explicit_event, network_identity, network_counterparty


MAX_NAME_LENGTH = 300  # The identity field's limit; action labels have a separate limit.

TRANSACTION_TYPES = {
    "expense", "income", "transfer", "refund", "fee",
    "cash_withdrawal", "cash_deposit", "payment", "other",
}

PAYMENT_RAILS = {
    "upi", "imps", "neft", "nach", "card", "atm", "internet_banking",
    "cheque", "interest", "bank_adjustment", "ach", "wire", "sepa",
    "faster_payments", "bacs", "direct_debit", "standing_order",
    "uae_fts", "other",
}

IDENTITY_TYPES = {"counterparty", "account", "location", "bank_event", "description"}


def _space(value: str | None) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()



_RAIL_ACRONYMS = {
    "U P I": "UPI",
    "I M P S": "IMPS",
    "N E F T": "NEFT",
    "R T G S": "RTGS",
    "N A C H": "NACH",
    "E C S": "ECS",
    "B B P S": "BBPS",
}


def _compact_numeric_reference(match):
    prefix = match.group("prefix")
    reference = re.sub(r"\s+", "", match.group("reference"))
    if not (10 <= len(reference) <= 18 and reference.isdigit()):
        return match.group(0)
    return prefix + reference


def _normalize_rail_syntax(value: str) -> str:
    """Repair only fixed payment-rail syntax; never reconstruct entity letters."""
    text = str(value or "")
    for spaced, compact in _RAIL_ACRONYMS.items():
        pattern = r"(?i)(?<![A-Za-z])" + r"\s+".join(
            map(re.escape, spaced.split())
        ) + r"(?![A-Za-z])"
        text = re.sub(pattern, compact, text)

    # Delimiter whitespace is formatting noise and does not alter evidence.
    text = re.sub(r"\s*([/|:])\s*", r"\1", text)

    # Compact only numeric references tied to an explicit rail/field label.
    labelled = re.compile(
        r"(?i)(?P<prefix>\b(?:UPI|IMPS|RRN)"
        r"(?:\s+(?:REF(?:ERENCE)?|TXN|TRANSACTION|NO|NUMBER))?"
        r"\s*[/|:#-]?\s*)"
        r"(?P<reference>(?:\d\s*){10,18})(?=\b|/|$)"
    )
    text = labelled.sub(_compact_numeric_reference, text)

    # UPI/IMPS exports often place one source-printed entity segment before the
    # numeric reference. Compact only that numeric slash segment.
    slash_reference = re.compile(
        r"(?i)(?P<prefix>\b(?:UPI|IMPS)/[^/\n]{1,64}/)"
        r"(?P<reference>(?:\d\s*){10,18})(?=/|$)"
    )
    text = slash_reference.sub(_compact_numeric_reference, text)
    return text


def normalize_narration(value: str | None) -> str:
    """Cautious derived normalization; raw statement evidence stays separate."""
    text = unicodedata.normalize("NFKC", str(value or ""))
    text = text.replace("\ufffe", " ").replace("\uffff", " ")
    text = re.sub(r"\s+", " ", text).strip()
    text = _normalize_rail_syntax(text)
    repairs = (
        (r"(?i)\bpayme\s+nt\s*for", "Payment for "),
        (r"(?i)\brazo\s+rpay\b", "Razorpay"),
        (r"(?i)\bonlin\s+eord\b", "OnlineOrd"),
    )
    for pattern, replacement in repairs:
        text = re.sub(pattern, replacement, text)
    return _space(text)


def _strip_trailing_noise(value: str) -> str:
    text = _space(value)
    patterns = (
        r"\s+[A-Z]{2,8}-?(?=[A-Z0-9]*\d)[A-Z0-9]{8,}$",
        r"\s+[A-Z]{3,8}\d{8,}$",
        r"\s+\d{10,}$",
        r"\s+\d{6}/\d{1,2}:\d{2}$",
        r"\s+\d{6,}$",
    )
    for pattern in patterns:
        text = re.sub(pattern, "", text, flags=re.I)
    return _space(text).strip(" /|:-")


def _display(value: str) -> str:
    value = _space(value).strip(" /|:-")
    if not value:
        return ""
    if value.isupper():
        value = display_identity_name(value)
    return value[:MAX_NAME_LENGTH].strip()


def _entity_key(value: str | None) -> str:
    text = unicodedata.normalize("NFKC", _space(value)).casefold()
    return "".join(char for char in text if unicodedata.category(char)[0] in {"L", "M", "N"})


def loses_identity_letters(source: str | None, candidate: str | None) -> bool:
    """Reject one/two-letter losses within otherwise identical identity words.

    This is not fuzzy name completion: the longer spelling must already exist
    in source evidence. Removing a whole gateway/suffix word stays permitted.
    """
    left = re.findall(r"[^\W\d_]+", _space(source).casefold(), re.UNICODE)
    right = re.findall(r"[^\W\d_]+", _space(candidate).casefold(), re.UNICODE)
    if not left or len(left) != len(right):
        return False
    lost = False
    for original, proposed in zip(left, right):
        if original == proposed:
            continue
        if len(proposed) >= 4 and original.startswith(proposed) and 1 <= len(original) - len(proposed) <= 2:
            lost = True
        else:
            return False
    return lost


def _humanize_person_name(value: str | None) -> str:
    """Improve source-backed personal-name typography without adding letters."""
    text = _display(_space(value))
    if not text:
        return ""
    tokens = text.split()
    honorifics = {
        "prof": "Prof.", "prof.": "Prof.",
        "dr": "Dr.", "dr.": "Dr.",
        "mr": "Mr.", "mr.": "Mr.",
        "mrs": "Mrs.", "mrs.": "Mrs.",
        "ms": "Ms.", "ms.": "Ms.",
    }
    if tokens and tokens[0].casefold() in honorifics:
        tokens[0] = honorifics[tokens[0].casefold()]
    for index, token in enumerate(tokens):
        bare = token.strip(".")
        if len(bare) == 1 and bare.isalpha():
            tokens[index] = bare.upper() + "."
    return " ".join(tokens)[:MAX_NAME_LENGTH]


def _imps_person_style(value: str | None) -> bool:
    text = _space(value)
    if not text:
        return False
    tokens = [re.sub(r"[^A-Za-z]", "", token) for token in text.split()]
    tokens = [token for token in tokens if token]
    if not (2 <= len(tokens) <= 6):
        return False
    if tokens[0].casefold() in {"prof", "dr", "mr", "mrs", "ms"}:
        return True
    return any(len(token) == 1 for token in tokens[:-1])


def _upi_entity(payee: str, note: str = "") -> tuple[str, bool]:
    """Clean a UPI payee and complete it only from text printed in the row."""
    entity = _space(payee)
    evidence_completed = False
    if "@" in entity:
        # UPI/VPA handles are identifiers, not natural-language names. Line
        # wrapping may insert spaces that are not part of the handle.
        entity = re.sub(r"\s+", "", entity)

    # Domain-style wrappers are rail noise rather than part of the entity.
    entity = strip_web_wrapper(entity)

    # Some banks truncate the payee field but repeat the full entity in the UPI
    # note. Accept only an exact alphanumeric prefix extension, never a guess.
    note_text = _space(note)
    generic_note = re.search(
        r"\b(?:SENT USING|PAY FOR|PAYMENT|UPI|REFUND|REWARDED|INTENT|EXPRESS|FEES?)\b",
        note_text,
        re.I,
    )
    entity_key = _entity_key(entity)
    note_key = _entity_key(note_text)
    if (
        not generic_note
        and "@" not in note_text  # A payment address is not a fuller printed name.
        and entity_key
        and note_key.startswith(entity_key)
        and 1 <= len(note_key) - len(entity_key) <= 10
    ):
        suffix = note_key[len(entity_key):]
        if not (len(suffix) == 1 and entity_key.endswith(suffix)):
            entity = note_text if len(note_text.split()) > 1 else entity + suffix.upper()
            evidence_completed = True
    return _display(entity), evidence_completed


def _masked_card(value: str) -> str | None:
    match = re.search(r"(?:CARD\s*(?:NO)?\s*)?([0-9X* -]{8,24})", value, re.I)
    if not match:
        return None
    digits = re.sub(r"\D", "", match.group(1))
    return f"Transfer to card ••••{digits[-4:]}" if len(digits) >= 4 else "Transfer to card"


def _atm_location(value: str) -> str:
    parts = [_space(part) for part in value.split("/")]
    # Bank ATM narrations end with /HH:MM <reference>. The useful evidence is
    # therefore the immediately preceding segment, regardless of how many
    # terminal/acquirer identifiers the bank inserts before it.
    location = parts[-2] if len(parts) >= 3 else ""
    location = re.sub(r"\d{6}$", "", location).lstrip("+").strip()
    return _display(location)


def transaction_identity(raw: str | None, direction: str | None) -> dict[str, str]:
    """Describe a transaction without guessing beyond the printed narration.

    `merchant_name` answers who/what appears in the statement. These fields
    separately answer what happened, through which rail, and what kind of
    identity the cleaned name represents. This makes the ledger useful to both
    a reviewer and a person who does not know banking abbreviations.
    """
    source = _space(raw)
    upper = source.upper()
    incoming = str(direction or "").lower() == "credit"

    event = explicit_event(source, direction)
    if event:
        return event.identity
    network = network_identity(source, direction)
    if network:
        return network

    if re.fullmatch(r"(?:AC|A/C|ACCOUNT)\s+(?:XFR|TRANSFER)\s+FROM\s+GL\s+\d+\s+TO\s+\d+", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "internet_banking",
                "transaction_label": "Internal ledger transfer", "identity_type": "account"}
    if incoming and re.match(r"^CASH[ /_-]*DEPOSIT\b", source, re.I):
        return {"transaction_type": "cash_deposit", "payment_rail": "other",
                "transaction_label": "Cash deposit", "identity_type": "bank_event"}
    if not incoming and re.match(r"^CASH[ /_-]*WITHDRAW(?:AL|N)?\b", source, re.I):
        return {"transaction_type": "cash_withdrawal", "payment_rail": "other",
                "transaction_label": "Cash withdrawal", "identity_type": "bank_event"}

    if upper.startswith("UPI_CRADJ"):
        return {"transaction_type": "refund", "payment_rail": "bank_adjustment",
                "transaction_label": "UPI reversal credited", "identity_type": "bank_event"}
    if re.match(r"^INT\.?\s*PD\s*:", source, re.I):
        return {"transaction_type": "income", "payment_rail": "interest",
                "transaction_label": "Bank interest credited", "identity_type": "bank_event"}
    if re.match(r"^BY\s+CLG\s+INST", source, re.I):
        return {"transaction_type": "cash_deposit", "payment_rail": "cheque",
                "transaction_label": "Cheque deposited", "identity_type": "bank_event"}
    if re.match(r"^O/W\s+RTN", source, re.I):
        return {"transaction_type": "other", "payment_rail": "cheque",
                "transaction_label": "Cheque returned unpaid", "identity_type": "bank_event"}
    if re.match(r"^(?:ATL|ATW|ATM)/|^ATM\s+.*\bWITHDRAWAL\b", source, re.I):
        return {"transaction_type": "cash_withdrawal", "payment_rail": "atm",
                "transaction_label": "Cash withdrawn at ATM", "identity_type": "location"}
    if re.match(r"^(?:PCD|POS)/", source, re.I):
        return {"transaction_type": "payment", "payment_rail": "card",
                "transaction_label": "Card payment", "identity_type": "counterparty"}
    if re.search(r"\bI\.?B\.?\s+TRF\s+TO\s+CARD", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "internet_banking",
                "transaction_label": "Transfer to card", "identity_type": "account"}
    if re.match(r"^UPI(?:[/\s-])", source, re.I):
        is_refund = bool(re.search(r"(?:^|[/\s])REFUND(?:[/\s]|$)", source, re.I))
        if incoming and is_refund:
            label, tx_type = "UPI refund received", "refund"
        elif incoming:
            label, tx_type = "Money received by UPI", "transfer"
        else:
            label, tx_type = "UPI payment", "payment"
        return {"transaction_type": tx_type, "payment_rail": "upi",
                "transaction_label": label, "identity_type": "counterparty"}
    if re.search(r"(?:RECD|RECEIVED)\s*:?\s*IMPS|\bIMPS/", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "imps",
                "transaction_label": "IMPS transfer received" if incoming else "IMPS transfer sent",
                "identity_type": "counterparty"}
    if re.search(r"(?:^|\b)SENT\s*IMPS", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "imps",
                "transaction_label": "IMPS transfer sent", "identity_type": "counterparty"}
    if re.search(r"(?:^|\b)NEFT\b", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "neft",
                "transaction_label": "NEFT transfer received" if incoming else "NEFT transfer sent",
                "identity_type": "counterparty"}
    if re.search(r"(?:^|\b)RTGS\b", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "wire",
                "transaction_label": "RTGS transfer received" if incoming else "RTGS transfer sent",
                "identity_type": "counterparty"}
    if re.match(r"^NACH(?:[-/ ])", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "nach",
                "transaction_label": "NACH credit received" if incoming else "NACH automatic debit",
                "identity_type": "counterparty"}
    if re.match(r"^I\.?B\.?:", source, re.I):
        own_account = bool(re.search(r"OWN\s+A/?C|OWN\s+ACCOUNT", source, re.I))
        education_fee = bool(
            not incoming
            and re.search(r"\b(?:FEE|FEES)\b", source, re.I)
            and re.search(r"\b(?:JEE|TUITION|SCHOOL|COLLEGE|UNIVERSITY|EDUCATION)\b", source, re.I)
        )
        explicit_payment = bool(
            not incoming
            and not own_account
            and re.search(
                r"\b(?:FEE|FEES|TUITION|SCHOOL|COLLEGE|UNIVERSITY|EDUCATION|RENT|INSURANCE|PREMIUM|BILL|INVOICE|PURCHASE|RECHARGE|SUBSCRIPTION|TAX)\b",
                source,
                re.I,
            )
        )
        if explicit_payment:
            return {
                "transaction_type": "payment",
                "payment_rail": "internet_banking",
                "transaction_label": "Education fee payment" if education_fee else "Online payment",
                "identity_type": "counterparty",
            }
        label = "Transfer from own account" if incoming and own_account else (
            "Online transfer received" if incoming else "Online bank transfer"
        )
        return {"transaction_type": "transfer", "payment_rail": "internet_banking",
                "transaction_label": label,
                "identity_type": "account" if own_account else "description"}

    if re.search(r"\bSEPA\b.*\b(?:DIRECT\s+DEBIT|DD)\b|\bSEPA\s+DD\b", source, re.I):
        return {"transaction_type": "payment" if not incoming else "other", "payment_rail": "direct_debit",
                "transaction_label": "SEPA direct debit" if not incoming else "SEPA direct debit credit",
                "identity_type": "counterparty"}
    if re.search(r"\bSEPA\b", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "sepa",
                "transaction_label": "SEPA transfer received" if incoming else "SEPA transfer sent",
                "identity_type": "counterparty"}
    if re.search(r"\b(?:DIRECT\s+DEBIT|AUTODEBIT)\b", source, re.I):
        return {"transaction_type": "payment" if not incoming else "other", "payment_rail": "direct_debit",
                "transaction_label": "Direct debit" if not incoming else "Direct debit credit",
                "identity_type": "counterparty"}
    if re.search(r"\bSTANDING\s+ORDER\b", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "standing_order",
                "transaction_label": "Standing order received" if incoming else "Standing order sent",
                "identity_type": "counterparty"}
    if re.search(r"\b(?:FASTER\s+PAYMENTS?|FPS)\b", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "faster_payments",
                "transaction_label": "Faster Payment received" if incoming else "Faster Payment sent",
                "identity_type": "counterparty"}
    if re.search(r"\bBACS\b", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "bacs",
                "transaction_label": "BACS credit received" if incoming else "BACS payment",
                "identity_type": "counterparty"}
    if re.search(r"\bACH\b", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "ach",
                "transaction_label": "ACH credit received" if incoming else "ACH debit",
                "identity_type": "counterparty"}
    if re.search(r"\b(?:UAEFTS|UAE\s*FTS|FTS)\b", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "uae_fts",
                "transaction_label": "UAE FTS transfer received" if incoming else "UAE FTS transfer sent",
                "identity_type": "counterparty"}
    if re.search(r"\b(?:WIRE|SWIFT|CHAPS)\b", source, re.I):
        return {"transaction_type": "transfer", "payment_rail": "wire",
                "transaction_label": "Wire transfer received" if incoming else "Wire transfer sent",
                "identity_type": "counterparty"}
    if re.search(r"\bREFUND\b", source, re.I) and incoming:
        return {"transaction_type": "refund", "payment_rail": "other",
                "transaction_label": "Refund received", "identity_type": "counterparty"}

    return {"transaction_type": "other", "payment_rail": "other",
            "transaction_label": "Money received" if incoming else "Money paid",
            "identity_type": "description"}


def normalized_merchant_name(raw: str | None) -> str:
    """Return a conservative, evidence-backed merchant/entity label.

    The function intentionally does not consult a merchant catalogue or language model.
    It removes payment-rail metadata while preserving the entity text printed by the bank.
    """
    source = _space(raw)
    if not source:
        return ""

    network_name = network_counterparty(source)
    if network_name:
        return _display(network_name)

    if re.match(r"^CASH[ /_-]*DEPOSIT\b", source, re.I):
        return "Cash deposit"
    if re.match(r"^CASH[ /_-]*WITHDRAW(?:AL|N)?\b", source, re.I):
        return "Cash withdrawal"

    # UPI/<payee>/<reference>/<note>. The first segment is the bank's payee evidence.
    match = re.search(r"(?:^|\b)UPI/([^/]+)(?:/[^/]*)?(?:/([^/]+))?", source, re.I)
    if match:
        name, _ = _upi_entity(match.group(1), match.group(2) or "")
        return name or source[:MAX_NAME_LENGTH]

    # Received IMPS: reference, beneficiary/remitter, bank code, account fragment, note.
    match = re.search(r"(?:RECD|RECEIVED)\s*:?\s*IMPS/\d{6,}/([^/]+)", source, re.I)
    if match:
        return _humanize_person_name(match.group(1)) or source[:MAX_NAME_LENGTH]

    # Sent IMPS exports often join the reference and beneficiary without a delimiter.
    match = re.search(r"(?:^|\b)SENT\s*IMPS\s*\d{10,16}\s*([^/]+)", source, re.I)
    if match:
        return _humanize_person_name(match.group(1)) or source[:MAX_NAME_LENGTH]

    # Common slash-delimited IMPS alternative: IMPS/<ref>/<entity>/...
    match = re.search(r"(?:^|\b)IMPS/\d{6,}/([^/]+)", source, re.I)
    if match:
        return _humanize_person_name(match.group(1)) or source[:MAX_NAME_LENGTH]

    # NEFT/RTGS slash exports put the printed counterparty after the UTR.
    # Require a long reference containing digits; plain narration is not a UTR.
    match = re.search(r"(?:^|\b)(?:NEFT|RTGS)/(?=[A-Z0-9]*\d)[A-Z0-9]{10,}/([^/]+)(?:/|$)", source, re.I)
    if match:
        return _display(match.group(1)) or source[:MAX_NAME_LENGTH]

    # NEFT/RTGS <UTR> <entity> <IFSC/bank code>. Keep the printed entity.
    match = re.search(r"(?:^|\b)(?:NEFT|RTGS)\s+(?=[A-Z0-9]*\d)[A-Z0-9]{10,}\s+(.+?)\s+[A-Z]{4}(?=[A-Z0-9]*\d)[A-Z0-9]{5,}(?:\s|$)", source, re.I)
    if match:
        return _display(match.group(1)) or source[:MAX_NAME_LENGTH]

    # Card/POS rails: remove terminal/acquirer and processor prefixes, keep merchant text.
    match = re.search(r"(?:^|\b)(?:PCD|POS)/[^/]*/([^/]+)", source, re.I)
    if match:
        name = re.sub(r"^(?:IND|RAZ|PAY|WWW|ECOM|VISA|MASTERCARD)[*:-]", "", match.group(1), flags=re.I)
        return _display(strip_web_wrapper(name)) or source[:MAX_NAME_LENGTH]

    # ATM rails contain a location before the final time/reference segment.
    if re.match(r"^(?:ATL|ATW|ATM)/", source, re.I):
        return _atm_location(source) or "ATM location not identified"

    if re.search(r"\bI\.?B\.?\s+TRF\s+TO\s+CARD", source, re.I):
        return _masked_card(source) or "Transfer to card"

    # Internet banking narration is often the only available description. Keep it.
    match = re.search(r"(?:^|\b)I\.?B\.?\s*:\s*(.+)$", source, re.I)
    if match:
        name = _strip_trailing_noise(match.group(1))
        name = re.sub(r"\b(?:A/C|ACCT|ACCOUNT)\s*\d{6,}\b", "account", name, flags=re.I)
        return _display(name) or source[:MAX_NAME_LENGTH]

    # NACH-<batch>-<CR|DR>-<entity>-<mandate id>. Do not consume entity words
    # (for example a city) as if they were additional rail markers.
    match = re.search(r"^NACH(?:-\d+)?-(?:CR|DR)-(.+?)(?:-\s*[A-Z]?\d{10,}|\s+NACH[A-Z0-9-]+|$)", source, re.I)
    if not match:
        match = re.search(r"^NACH[/ -]+(.+?)(?:/\s*[A-Z0-9]{8,}|\s+NACH[A-Z0-9-]+|$)", source, re.I)
    if match:
        return _display(match.group(1)) or source[:MAX_NAME_LENGTH]

    if re.match(r"^INT\.?\s*PD\s*:", source, re.I):
        return "Interest paid"

    if re.match(r"^UPI_CRADJ", source, re.I):
        return "UPI credit adjustment"

    if re.match(r"^BY\s+CLG\s+INST", source, re.I):
        parts = [p for p in source.split("/") if p and not re.fullmatch(r"\d{1,2}-\d{1,2}-\d{2,4}", p)]
        place = re.sub(r"\s*#+\s*$", "", " ".join(parts[2:]) if len(parts) > 2 else "")
        return _display(f"Cheque deposit {place}".strip())

    if re.match(r"^O/W\s+RTN", source, re.I):
        reason = source.split(":")[-1] if ":" in source else source
        return _display(f"Returned cheque {reason}".strip())

    fallback = _strip_trailing_noise(source)
    fallback = re.sub(r"\b[A-Z]{2,8}-?(?=[A-Z0-9]*\d)[A-Z0-9]{8,}\b", "", fallback, flags=re.I)
    fallback = re.sub(r"\b\d{10,}\b", "", fallback)
    return _display(_space(fallback)) or source[:MAX_NAME_LENGTH]


def canonical_merchant_key(value: str | None) -> str:
    text = unicodedata.normalize("NFKD", _space(value)).encode("ascii", "ignore").decode("ascii").casefold()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


_TRUNCATED_ENDING = re.compile(
    r"\b(?:homeopa|educ|educatio|corporat|corporati|marketpla|technolo|payme|imag|prepaid\s+rec|choudh|sol)\.?$",
    re.I,
)



_DETERMINISTIC_COMMERCIAL_COMPLETIONS = (
    (re.compile(r"(?i)\bmarketpla$"), "Marketplace"),
    (re.compile(r"(?i)\bcorporati$"), "Corporation"),
    (re.compile(r"(?i)\bprepaid\s+rec$"), "Prepaid Recharge"),
    (re.compile(r"(?i)\bdairy\s+far$"), "Dairy Farm"),
    (re.compile(r"(?i)\bhealth\s+sol$"), "Health Solutions"),
    (re.compile(r"(?i)\bhomeopa$"), "Homeopathy"),
    (re.compile(r"(?i)\b(?:directorate|director?te)\s+of\s+educ$"), "Directorate of Education"),
)


def deterministic_commercial_completion(name: str | None, identity_type: str | None = None) -> tuple[str, bool]:
    """Complete only high-certainty generic commercial/public-service truncations."""
    text = _space(name)
    if not text or identity_type not in {"counterparty", "location"}:
        return text, False
    if "@" in text:
        return text, False
    if len(text.split()) >= 2 and re.search(r"(?i)\bpayme$", text):
        # A trailing truncated "payment" token is transaction-purpose noise,
        # not part of the commercial identity.
        completed = re.sub(r"(?i)\s+payme$", "", text).strip()
        return _display(completed), completed != text
    for pattern, replacement in _DETERMINISTIC_COMMERCIAL_COMPLETIONS:
        if pattern.search(text):
            completed = pattern.sub(replacement, text)
            return _display(completed), completed != text
    return text, False

def merchant_name_metadata(raw: str | None, name: str | None) -> dict:
    """Describe name completeness/provenance separately from row confidence."""
    source = normalize_narration(raw)
    cleaned = _space(name)
    evidence = cleaned or source[:MAX_NAME_LENGTH]
    incomplete = bool(_TRUNCATED_ENDING.search(cleaned))
    if re.search(r"(?:RECD|RECEIVED)\s*:?\s*IMPS|(?:^|\b)SENT\s*IMPS|(?:^|\b)IMPS/", source, re.I) and _imps_person_style(cleaned):
        incomplete = False

    upi = re.search(r"(?:^|\b)UPI/([^/]+)(?:/[^/]*)?(?:/([^/]+))?", source, re.I)
    if upi:
        payee = _space(upi.group(1))
        evidence = payee
        if "@" in payee:
            incomplete = False
            evidence = re.sub(r"\s+", "", payee)
        else:
            tokens = re.findall(r"[A-Za-z]+", payee)
            safe_short_suffixes = {
                "co", "in", "sa", "uk", "us", "ua", "ae",
            }
            if (
                len(tokens) >= 2
                and 1 <= len(tokens[-1]) <= 2
                and tokens[-1].casefold() not in safe_short_suffixes
            ):
                incomplete = True

    if re.match(r"^(?:ATL|ATW|ATM)/", source, re.I) and re.search(r"[a-z][A-Z]{2,}", cleaned):
        incomplete = True

    source_type = "source_fragment" if incomplete else "statement_evidence"
    score = .72 if incomplete else (.98 if upi and "@" in _space(upi.group(1)) else .90)

    if upi:
        completed_name, completed = _upi_entity(upi.group(1), upi.group(2) or "")
        if completed and canonical_merchant_key(completed_name) == canonical_merchant_key(cleaned):
            source_type, score, incomplete = "row_corroboration", .98, False
            evidence = _space(upi.group(1)) + " | " + _space(upi.group(2) or "")

    return {
        "merchant_name_source": source_type,
        "merchant_name_confidence": score,
        "merchant_name_incomplete": incomplete,
        "merchant_name_evidence": evidence[:500],
    }

def stabilize_merchant_names(rows: list[dict]) -> list[dict]:
    """Use stronger variants already printed elsewhere in the same document."""
    # Build a document vocabulary from repeated standalone words. It can repair
    # fused ATM locations such as CHOWKMUMBAI only when MUMBAI is independently
    # printed elsewhere in the same statement.
    vocabulary = Counter()
    for row in rows:
        for token in re.findall(r"\b[A-Z]{5,}\b", str(row.get("merchant_raw") or "")):
            vocabulary[token.casefold()] += 1
    evidence_terms = {term for term, count in vocabulary.items() if count >= 2}
    for row in rows:
        if row.get("identity_type") != "location":
            continue
        name = _space(row.get("merchant_name"))
        changed = False
        for term in sorted(evidence_terms, key=len, reverse=True):
            pattern = re.compile(rf"(?i)(?<=[A-Za-z])({re.escape(term)})|({re.escape(term)})(?=[A-Za-z])")
            updated = pattern.sub(lambda match: " " + (match.group(1) or match.group(2)).title() + " ", name)
            if updated != name:
                name, changed = _space(updated), True
        if changed:
            normalized_location = _display(name.upper())
            # Some ATM exports append a one-letter terminal/zone marker after a
            # city token that is independently corroborated elsewhere.
            normalized_location = re.sub(
                r"(?i)\b(Mumbai|Delhi|Chennai|Kolkata|Pune|Hyderabad|Bengaluru|Bangalore)\s+[A-Z]$",
                r"\1",
                normalized_location,
            )
            row["merchant_name"] = normalized_location
            row["merchant_name_source"] = "document_evidence"
            row["merchant_name_confidence"] = .98
            row["merchant_name_incomplete"] = False

    grouped_names: dict[tuple[str, str], set[str]] = defaultdict(set)
    for row in rows:
        name = _space(row.get("merchant_name"))
        if name:
            grouped_names[
                (str(row.get("identity_type") or ""), str(row.get("payment_rail") or ""))
            ].add(name)

    extensions = {}
    for context, context_names in grouped_names.items():
        names = sorted(context_names, key=len)
        for short in names:
            short_key = _entity_key(short)
            if len(short_key) < 6:
                continue
            candidates = {
                long for long in names
                if len(long) > len(short)
                and _entity_key(long).startswith(short_key)
                and len(_entity_key(long)) - len(short_key) <= 15
            }
            if len(candidates) == 1:
                extensions[(context, short)] = next(iter(candidates))

    for row in rows:
        current = _space(row.get("merchant_name"))
        context = (
            str(row.get("identity_type") or ""),
            str(row.get("payment_rail") or ""),
        )
        extension = extensions.get((context, current))
        if extension and row.get("merchant_name_incomplete") and row.get("identity_type") == "counterparty":
            row["merchant_name"] = extension
            still_incomplete = bool(_TRUNCATED_ENDING.search(extension))
            row["merchant_name_source"] = "document_evidence"
            row["merchant_name_confidence"] = .85 if still_incomplete else .98
            row["merchant_name_incomplete"] = still_incomplete
            row["merchant_name_evidence"] = ("same-document: " + extension)[:500]

    # Use one display variant for otherwise identical normalized identities.
    variants: dict[str, Counter] = defaultdict(Counter)
    for row in rows:
        name = _space(row.get("merchant_name"))
        key = _entity_key(name)
        if key and name:
            variants[key][name] += 1
    chosen = {
        key: sorted(counts.items(), key=lambda item: (-item[1], len(item[0]), item[0].casefold()))[0][0]
        for key, counts in variants.items()
    }
    for row in rows:
        key = _entity_key(row.get("merchant_name"))
        if key in chosen:
            row["merchant_name"] = chosen[key]
        if row.get("merchant_name_incomplete"):
            row["review_required"] = True
    return rows
