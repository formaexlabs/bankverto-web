"""Deterministic casing for derived identities; never rewrite their spelling."""
import re
import unicodedata


_ACRONYMS = set("""
UPI IMPS NEFT RTGS NACH ECS ACH SEPA BACS ATM UTR RRN IFSC SWIFT IBAN API NPCI BHIM
HSBC HDFC ICICI SBI PNB UBI IDBI RBL DBS NBFC RBI LIC PGI MTNL BSNL GPO NSC
GST TDS VAT EMI SIP ETF EPF PPF NPS ESIC FD RD IPO NSE BSE AMC PAN KYC
AI IT ITI IIT IIM JEE NEET CBSE ICSE NHS HMRC BBC UAE UK US USA EU SA
LLC LLP PLC PC DDA L&T AT&T BP HP IBM TCS HCL ITC IKEA DHL UPS KFC DKNY
INR USD EUR GBP AED AUD CAD CHF SGD JPY CNY
""".split())
_BRAND_CASE = {name.casefold(): name for name in (
    "iPhone", "iPad", "iCloud", "iTunes", "iOS", "eBay", "PayPal", "YouTube",
    "LinkedIn", "OpenAI", "GitHub", "FedEx", "PhonePe", "Paytm", "BigBasket",
    "BookMyShow", "MakeMyTrip", "PharmEasy", "McDonald's", "McDonald’s",
)}
_MINOR_WORDS = {"and", "of", "the", "for", "in", "on", "at", "to", "from", "by", "with", "de", "del", "van", "von"}


def _word_case(word):
    key = word.casefold()
    if key in _BRAND_CASE:
        return _BRAND_CASE[key]
    if word.upper() in _ACRONYMS:
        return word.upper()
    if len(word) == 1:
        return word.upper() if len(word.upper()) == 1 else word
    # Irish Mc names have a stable internal capital. Other unknown camel-case
    # strings are normalized instead of inheriting arbitrary model capitals.
    if key.startswith("mc") and len(word) > 3:
        return "Mc" + word[2].upper() + word[3:].lower()
    return word[0].upper() + word[1:].lower()


def strip_web_wrapper(value):
    """Remove an explicit WWW + domain suffix, across payment rails."""
    text = re.sub(r"\s+", " ", str(value or "")).strip()
    dotted = re.fullmatch(r"(?i)www\.(.+?)\.(?:co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2,})", text)
    spaced = re.fullmatch(r"(?i)www\s+(.+?)\s+(?:co\s+[a-z]{2}|com\s+[a-z]{2}|com|net|org|[a-z]{2})", text)
    match = dotted or spaced
    return match.group(1) if match else text


def _readable_boundaries(text):
    parts = []
    for token in text.split():
        if (token.casefold() in _BRAND_CASE or "@" in token
                or any(char.isdigit() for char in token)):
            parts.append(token)
            continue
        # Require meaningful lower-case runs on both sides. Alternating model
        # capitals, initials, Irish Mc names and structured codes are not words.
        # Unicode case predicates preserve the same evidence-based boundaries
        # for accented Latin, Greek and Cyrillic names as for ASCII names.
        parts.append("".join(
            (" " if index >= 2 and index + 2 < len(token)
             and char.isupper() and token[index-1].islower() and token[index-2].islower()
             and token[index+1].islower() and token[index+2].islower() else "") + char
            for index, char in enumerate(token)
        ))
    return " ".join(parts)


def display_identity_name(value):
    text = _readable_boundaries(strip_web_wrapper(value))
    if not text or "@" in text:
        return text  # VPA/e-mail addresses have their own exact spelling.
    output = []
    for token_index, token in enumerate(text.split(" ")):
        # Account/terminal/reference codes retain their printed casing. A
        # structured identifier must never acquire title-case formatting.
        if any(char.isdigit() for char in token) or token.upper() in _ACRONYMS:
            output.append(token if any(char.isdigit() for char in token) else token.upper())
            continue
        if token.casefold() in _BRAND_CASE:
            output.append(_BRAND_CASE[token.casefold()])
            continue
        if token_index and token.casefold() in _MINOR_WORDS:
            output.append(token.lower())
            continue
        parts = []
        start = 0
        for index, char in enumerate(token + " "):
            if unicodedata.category(char)[0] in {"L", "M"}:
                continue
            word = token[start:index]
            # Apostrophe-s is a possessive suffix, not a capitalized initial.
            possessive = start > 0 and token[start-1] in {"'", "’"} and word.casefold() == "s"
            parts.append(word.lower() if possessive else _word_case(word) if word else "")
            if index < len(token):
                parts.append(char)
            start = index + 1
        output.append("".join(parts))
    result = " ".join(output)
    # Casing may not remove accents, add names or alter punctuation/glyph order.
    return result if result.casefold() == text.casefold() else text


def normalize_automatic_identity_display(rows):
    for row in rows:
        if row.get("merchant_name_source") in {"manual", "merchant_memory", "workspace_rule"}:
            continue
        if row.get("identity_type") not in {"counterparty", "location"}:
            continue
        name = str(row.get("merchant_name") or "")
        # A model may already have flattened source CamelCase. Recover only
        # spacing/casing from the independently parsed printed identity.
        from .merchant import normalized_merchant_name
        source = normalized_merchant_name(row.get("merchant_raw") or "")
        key = lambda value: "".join(char for char in strip_web_wrapper(value).casefold() if char.isalnum())
        if source and key(source) == key(name):
            source = display_identity_name(source)
            candidate = display_identity_name(name)
            # Source boundaries are mandatory; additional source-letter-only
            # model spacing is useful for fused words. Previously replacing the
            # whole candidate with source erased that spacing on every save.
            def boundaries(value):
                offsets, offset = set(), 0
                for char in value:
                    if char.isalnum():
                        offset += len(char.casefold())
                    elif char.isspace():
                        offsets.add(offset)
                return offsets - {0, len(key(value))}
            extra = boundaries(candidate) - boundaries(source)
            name = source
            if (boundaries(source) <= boundaries(candidate)
                    and source.casefold() not in _BRAND_CASE):
                # Only borrow spaces, never model punctuation or replacement
                # glyphs. Printed apostrophes/hyphens and structured codes stay.
                letters, offset = [], 0
                for index, char in enumerate(source):
                    if (offset in extra and index and char.isalpha()
                            and source[index-1].isalpha()):
                        letters.append(" ")
                    letters.append(char)
                    if char.isalnum():
                        offset += len(char.casefold())
                name = "".join(letters)
        row["merchant_name"] = display_identity_name(name)
    return rows
