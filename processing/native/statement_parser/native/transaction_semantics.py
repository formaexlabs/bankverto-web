"""Source-led transaction events and payment networks, independent of bank/user.

Network recognition is not verification of a bank's statement layout. A payment
network does not establish income, expense purpose, or a transfer between one's
own accounts. Unrecognized narrations remain intact and reviewable.
"""
from dataclasses import dataclass
import re


@dataclass(frozen=True)
class Network:
    name: str
    pattern: str
    rail: str = "other"
    entity_tail: bool = False


# Require a delimiter or an action after a network name. A business called
# "Pix Bakery" or "Fast Coffee" is not evidence of that payment network.
_NETWORK_CONTEXT = r"(?=\s*[/|:]|\s+(?:TRANSFER|PAYMENT|SENT|RECEIVED|TO|FROM|CREDIT|DEBIT|REFUND|REVERSAL|ENVIADO|RECEBIDO|PAGAMENTO)\b)"
NETWORKS = (
    Network("Pix", r"PIX"),
    Network("SPEI", r"SPEI"),
    Network("Interac e-Transfer", r"INTERAC\s+E[- ]?TRANSFER"),
    Network("PayNow", r"PAYNOW"),
    Network("FAST", r"FAST"),
    Network("PayID", r"PAYID"),
    Network("Osko", r"OSKO"),
    Network("BPAY", r"BPAY"),
    Network("DuitNow", r"DUITNOW"),
    Network("M-PESA", r"M[- ]?PESA"),
    Network("FedNow", r"FEDNOW"),
    Network("Interac Debit", r"INTERAC\s+DEBIT", "card"),
    Network("Card", r"(?:DEBIT\s+CARD\s+PURCHASE|CREDIT\s+CARD\s+PURCHASE|CARD\s+PURCHASE|CARD\s+PAYMENT|POS\s+PURCHASE|CONTACTLESS\s+PAYMENT)", "card", True),
    Network("Direct debit", r"(?:(?:PRE[- ]AUTHORI[ZS]ED|DIRECT)\s+DEBIT)", "direct_debit", True),
    Network("SEPA direct debit", r"SEPA\s+(?:DIRECT\s+DEBIT|DD)", "direct_debit", True),
)
_NETWORK_PATTERNS = tuple((network, re.compile(r"^(?:" + network.pattern + ")" + (r"(?=\s|[/|:]|$)" if network.entity_tail else _NETWORK_CONTEXT), re.I))
                          for network in NETWORKS)


def network_match(raw):
    text = re.sub(r"\s+", " ", str(raw or "")).strip()
    for network, pattern in _NETWORK_PATTERNS:
        match = pattern.match(text)
        if match:
            return network, text[match.end():].strip()
    return None


def network_counterparty(raw):
    """Only a printed entity field or explicit TO/FROM introduces a payee."""
    found = network_match(raw)
    if not found:
        return None
    network, tail = found
    # Delimited exports: NETWORK/<entity>/<reference>. Keep every payee glyph.
    if tail[:1] in {"/", "|", ":"}:
        parts = re.split(r"[/|:]", tail[1:])
        name = parts[0].strip()
        if name and any(char.isalpha() for char in name) and name.upper() not in {
            "TRANSFER", "PAYMENT", "CREDIT", "DEBIT", "REFUND", "REVERSAL",
        }:
            return name
    action_field = re.match(r"(?i)^(?:SENT|RECEIVED|ENVIADO|RECEBIDO|PAGAMENTO)\s*[:/|]\s*([^/|]+)", tail)
    if action_field:
        return action_field[1].strip() or None
    match = re.match(r"(?i)^(?:(?:TRANSFER|PAYMENT|SENT|RECEIVED|CREDIT|DEBIT|REFUND|REVERSAL)\s+)*(?:TO|FROM)\s+(.+)$", tail)
    if match:
        name = re.split(r"(?i)\s+(?:REF(?:ERENCE)?|TXN|TRANSACTION\s+ID)\s*[:#=]?\s*", match[1], maxsplit=1)[0].strip()
        if name and any(char.isalpha() for char in name):
            return name
    if network.entity_tail and tail and tail[:1] not in {"/", "|", ":"}:
        name = re.sub(r"(?i)^(?:TO|FROM)\s+", "", tail)
        name = re.split(r"(?i)\s+(?:REF(?:ERENCE)?|AUTH|TERMINAL)\s*[:#=]?\s*", name, maxsplit=1)[0]
        name = re.sub(r"\s+\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?$", "", name).strip()
        if name and any(char.isalpha() for char in name):
            return name
    return None


def network_identity(raw, direction):
    found = network_match(raw)
    if not found or direction not in {"credit", "debit"}:
        return None
    network, tail = found
    incoming = direction == "credit"
    # Only action-position words qualify; a payee called "Refund Cafe" does not.
    action = "" if tail[:1] in {"/", "|", ":"} else tail
    reversal = re.match(r"(?i)^(?:REFUND|REVERSAL)\b", action)
    transfer = re.match(r"(?i)^TRANSFER\b", action)
    kind = ("refund" if incoming else "other") if reversal else (
        "transfer" if transfer else "other" if incoming else "payment")
    label = (f"{network.name} refund received" if incoming else f"{network.name} reversal debited") if reversal else (
        f"{network.name} {'transfer' if transfer else 'payment'} {'received' if incoming else 'sent'}")
    return {"transaction_type": kind, "payment_rail": network.rail,
            "transaction_label": label, "identity_type": "counterparty" if network_counterparty(raw) else "description"}


@dataclass(frozen=True)
class Event:
    label: str
    kind: str
    category: str
    rail: str = "other"
    review: bool = False
    identity_kind: str = "bank_event"
    preserve_name: bool = False
    purpose_mutable: bool = False

    @property
    def identity(self):
        return {"transaction_type": self.kind, "payment_rail": self.rail,
                "transaction_label": self.label, "identity_type": self.identity_kind}


# Rules describe explicit statement actions, never person/merchant dictionaries.
# Format: source action, credit event, debit event. A contradictory direction
# remains reviewable instead of turning a reversal/loan/deposit into income.
_EVENT_RULES = (
    (r"REFUND(?:\s+(?:RECEIVED|CREDITED))?\s*$", Event("Refund received", "refund", "Refunds & Reversals", review=True),
     Event("Refund paid", "refund", "Refunds & Reversals", review=True)),
    (r"UPI_CRADJ\b", Event("UPI reversal credited", "refund", "Refunds & Reversals", "bank_adjustment"),
     Event("UPI adjustment debited", "other", "Refunds & Reversals", "bank_adjustment", True)),
    (r"(?:CARD|POS)\s+REFUND\b", Event("Card refund received", "refund", "Refunds & Reversals", "card"), None),
    (r"(?:PAYMENT|CARD|ACH|SEPA|DIRECT DEBIT)\s+(?:REVERSAL|REVERSED)\b|CHARGEBACK\b",
     Event("Payment reversal credited", "refund", "Refunds & Reversals", "bank_adjustment"),
     Event("Payment reversal debited", "other", "Refunds & Reversals", "bank_adjustment", True)),
    (r"(?:BANK\s+(?:FEE|CHARGE)S?|(?:MONTHLY\s+)?ACCOUNT\s+MAINTENANCE\s+FEES?|MONTHLY\s+MAINT(?:ENANCE)?\s+FEES?|OVERDRAFT\s+FEES?|NSF\s+FEES?|ATM\s+FEES?|WIRE\s+FEES?|FOREIGN\s+TRANSACTION\s+FEES?|FX\s+FEES?)\b",
     Event("Bank fee refunded", "refund", "Refunds & Reversals"), Event("Bank fee charged", "fee", "Fees & Charges")),
    (r"(?:CREDIT\s+INTEREST|DEBIT\s+INTEREST|INTEREST\s+(?:PAID|EARNED|CREDITED|CHARGED)|SAVINGS\s+INTEREST)\b|INT\.?\s*PD\s*:",
     Event("Bank interest credited", "income", "Income", "interest"), Event("Bank interest charged", "expense", "Other", "interest", True)),
    (r"(?:MOBILE\s+)?(?:CHEQUE|CHECK)\s+DEPOSIT\b|BY\s+CLG\s+INST\b",
     Event("Cheque deposited", "transfer", "Transfers", "cheque"), None),
    (r"(?:CHEQUE|CHECK)\s+(?:PAID|PAYMENT|PRESENTED)\b", None,
     Event("Cheque payment", "payment", "Other", "cheque", True)),
    (r"(?:RETURNED\s+(?:CHEQUE|CHECK)|(?:CHEQUE|CHECK)\s+RETURNED|O/W\s+RTN)\b",
     Event("Cheque return credited", "other", "Refunds & Reversals", "cheque", True),
     Event("Cheque returned unpaid", "other", "Refunds & Reversals", "cheque", True)),
    (r"(?:CASH\s+DEPOSIT|CASH\s+PAID\s+IN)\b", Event("Cash deposit", "cash_deposit", "Transfers"), None),
    (r"CASH\s+(?:WITHDRAWAL|WITHDRAWN|WDL)\b", None, Event("Cash withdrawal", "cash_withdrawal", "Cash & ATM")),
    (r"(?:TRANSFER\s+(?:TO|FROM)\s+OWN\s+ACCOUNT|OWN\s+ACCOUNT\s+TRANSFER|INTERNAL\s+TRANSFER)\b",
     Event("Internal account transfer received", "transfer", "Transfers"), Event("Internal account transfer sent", "transfer", "Transfers")),
    (r"(?:FX\s+CONVERSION|CURRENCY\s+(?:EXCHANGE|CONVERSION)|FOREIGN\s+EXCHANGE\s+CONVERSION)\b",
     Event("Currency conversion credited", "transfer", "Transfers"), Event("Currency conversion debited", "transfer", "Transfers")),
    (r"LOAN\s+(?:DISBURSEMENT|PROCEEDS|DISBURSAL)\b", Event("Loan proceeds received", "transfer", "Transfers", review=True), None),
    (r"(?:LOAN\s+REPAYMENT|MORTGAGE\s+PAYMENT)\b", None, Event("Loan repayment", "transfer", "Transfers", review=True)),
    (r"(?:SECURITIES|SHARE|SHARES|ETF|MUTUAL\s+FUND)\s+PURCHASE\b", None,
     Event("Investment purchase", "transfer", "Investments", review=True)),
    (r"(?:FIXED\s+DEPOSIT\s+MATURITY|BOND\s+REDEMPTION|MUTUAL\s+FUND\s+REDEMPTION|SECURITIES\s+SALE)\b",
     Event("Investment proceeds received", "transfer", "Investments", review=True), None),
    (r"(?:SALARY\s+(?:CREDIT|PAYMENT)|PAYROLL\s+(?:CREDIT|PAYMENT)|WAGES\s+(?:CREDIT|PAYMENT))\b",
     Event("Salary received", "income", "Income"), Event("Salary paid", "expense", "Other", review=True)),
    (r"PENSION\s+(?:CREDIT|PAYMENT)\b", Event("Pension received", "income", "Income"), None),
    (r"DIVIDEND\s+(?:CREDIT|PAYMENT)\b", Event("Dividend received", "income", "Income"), None),
    (r"(?:TAX|INCOME\s+TAX|VAT|GST)\s+REFUND\b", Event("Tax refund received", "refund", "Refunds & Reversals"), None),
    (r"(?:INCOME\s+TAX|PROPERTY\s+TAX|VAT|GST)\s+PAYMENT\b", None, Event("Tax payment", "payment", "Taxes & Government")),
    (r"(?:EXPENSE\s+)?REIMBURSEMENT\b", Event("Reimbursement received", "other", "Other", review=True),
     Event("Reimbursement paid", "payment", "Other", review=True)),
    (r"CASHBACK\s+(?:CREDIT|RECEIVED|REWARD)\b", Event("Cashback received", "other", "Other", review=True), None),
    (r"(?:MERCHANT|CARD)\s+SETTLEMENT\b", Event("Merchant settlement received", "other", "Other", review=True), None),
)
_COMPILED_EVENTS = tuple((re.compile(r"^(?:" + pattern + ")", re.I), credit, debit)
                         for pattern, credit, debit in _EVENT_RULES)
_TRANSPORT_PREFIX = re.compile(r"(?i)^(?:ACH(?:\s+(?:CREDIT|DEBIT))?|BACS(?:\s+CREDIT)?|SEPA(?:\s+CREDIT\s+TRANSFER)?|WIRE(?:\s+TRANSFER)?|PIX|SPEI|PAYNOW|PAYID|OSKO|DUITNOW|FEDNOW)\s+")


def explicit_event(raw, direction):
    if direction not in {"credit", "debit"}:
        return None
    source = re.sub(r"\s+", " ", str(raw or "")).strip()
    # Keep the original rail/event wording available before trying a purpose
    # immediately after an explicit transport prefix (ACH CREDIT SALARY CREDIT).
    candidates = (source, _TRANSPORT_PREFIX.sub("", source, count=1))
    for candidate in candidates:
        for pattern, credit, debit in _COMPILED_EVENTS:
            if pattern.match(candidate):
                event = credit if direction == "credit" else debit
                if event:
                    if event.kind == "income" and re.search(r"(?i)\b(?:refund|reversal|reversed|returned|loan|reimbursement)\b", candidate):
                        return None
                    return event
                return Event("Credit requires review" if direction == "credit" else "Debit requires review",
                             "other", "Other", review=True)
    return None


def source_event(raw, direction, evidence=None):
    """Use OFX's printed transaction code instead of discarding native semantics.

    Generic CREDIT/DEBIT/OTHER codes establish no purpose. Amount sign remains
    authoritative, and native card credits/direct deposits never imply refunds
    or salary. See FDX OFX Banking 2.3, section 11.4.4.3.
    """
    printed = explicit_event(raw, direction)
    hint = (evidence or {}).get("native_transaction_type", {}) if isinstance(evidence, dict) else {}
    if not isinstance(hint, dict) or hint.get("standard") != "ofx" or direction not in {"credit", "debit"}:
        return printed
    code = hint.get("code")
    incoming = direction == "credit"
    native = None
    if code in {"INT", "DIV"}:
        native = Event("Bank interest credited" if code == "INT" and incoming else
                       "Bank interest charged" if code == "INT" else "Dividend received" if incoming else "Dividend debit requires review",
                       "income" if incoming else "expense" if code == "INT" else "other",
                       "Income" if incoming else "Other", "interest" if code == "INT" else "other", not incoming, preserve_name=True)
    elif code in {"FEE", "SRVCHG"}:
        native = Event("Fee refunded" if incoming else "Fee charged", "refund" if incoming else "fee",
                       "Refunds & Reversals" if incoming else "Fees & Charges", preserve_name=True)
    elif code in {"XFER", "DEP", "DIRECTDEP"}:
        native = Event("Transfer received" if incoming else "Transfer sent", "transfer", "Transfers",
                       review=code != "XFER", identity_kind="counterparty", preserve_name=True,
                       purpose_mutable=code == "XFER")
    elif code in {"ATM", "CASH"}:
        native = Event("Cash credit requires review" if incoming else "Cash withdrawal", "other" if incoming else "cash_withdrawal",
                       "Other" if incoming else "Cash & ATM", "atm" if code == "ATM" else "other", incoming,
                       identity_kind="location", preserve_name=True)
    elif code in {"POS", "PAYMENT", "DIRECTDEBIT", "REPEATPMT", "CHECK"}:
        rail = {"POS": "card", "DIRECTDEBIT": "direct_debit", "REPEATPMT": "standing_order", "CHECK": "cheque"}.get(code, "other")
        native = Event("Payment credit received" if incoming else "Cheque payment" if code == "CHECK" else "Payment sent",
                       "other" if incoming else "payment", "Other", rail, True,
                       identity_kind="counterparty", preserve_name=True, purpose_mutable=not incoming)
    if printed and native and code in {"INT", "DIV", "FEE", "SRVCHG"} and printed.kind != native.kind:
        return Event("Transaction type requires review", "other", "Other", review=True, preserve_name=True)
    return printed or native
