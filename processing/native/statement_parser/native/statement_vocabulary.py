"""Shared structural vocabulary for every deterministic statement importer."""
import re
import unicodedata
from difflib import SequenceMatcher

# Keys are canonical parser fields. Values are normalized below, so punctuation,
# spacing and common printed abbreviations do not matter.
_HEADER_ALIASES_RAW = {
    "serial": {
        "s no", "s.no", "sl no", "sl. no", "sr no", "sr. no", "srl no", "serial no",
        "serial number", "txn no", "transaction no", "transaction number",
    },
    "date": {
        "date", "txn date", "transaction date", "txn dt", "transaction dt",
        "tran date", "trans date", "trn date", "tran dt", "trans dt",
        "posting date", "post date", "booking date", "booked date", "entry date", "posted date", "process date", "date of transaction", "date of posting", "operation date", "date operation", "date de operation", "date operation", "fecha", "fecha operacion", "fecha movimiento", "data", "data operacao", "data movimento", "datum", "buchungsdatum", "buchungstag", "buchen am", "取引日", "التاريخ",
    },
    "value_date": {
        "value date", "value dt", "val date", "val dt", "settlement date", "effective date", "date valeur", "valutadatum", "wertstellung", "valuta", "fecha valor", "data valor", "data valuta", "value day",
    },
    "description": {
        "beschreibung",
        "description", "narration", "particulars", "details", "remarks", "activity",
        "transaction details", "txn details", "transaction description",
        "txn description", "transaction remarks", "transaction particulars",
        "particulars narration", "narration description", "description narration", "merchant", "merchant name", "payee", "payee name", "counterparty", "counterparty name", "transaction narrative", "narrative", "payment details", "transaction information", "transaction memo", "memo", "reference description", "libelle", "libellé", "libelle operation", "detail operation", "motif", "verwendungszweck", "buchungstext", "buchungsdetails", "umsatztext", "concepto", "concepto movimiento", "descripcion", "descripción", "descricao", "descrição", "historico", "histórico", "omschrijving", "causale", "摘要", "内容", "البيان", "تفاصيل العملية",
    },
    "reference": {
        "reference", "reference no", "ref no", "ref number", "reference number",
        "chq no", "cheque no", "chq ref no", "cheque ref no", "chq reference no",
        "cheque reference no", "cheque number", "chq number", "instrument id",
        "instrument no", "instrument number", "transaction id", "txn id",
        "tran id", "trans id", "transaction ref no", "txn ref no",
        "ref no cheque no", "reference no cheque no",
        "ref no chq no", "reference no chq no",
        "cheque no ref no", "chq no ref no",
        "utr", "utr no", "rrn", "rrn no", "reference id", "payment reference", "transaction reference", "transaction reference number", "end to end id", "end to end reference", "bank reference", "check number", "check no", "payment id", "confirmation number", "confirmation no",
    },
    "debit": {
        "debit", "dr", "debit dr", "withdrawal", "withdrawals", "withdrawl",
        "withdrawal amt", "withdrawal amount", "withdrawl amt", "withdrawl amount",
        "withdrawal dr", "withdrawl dr", "debit amt", "debit amount",
        "debit inr", "debit amt inr", "withdrawal inr", "withdrawal amt inr", "debit amount", "debits", "debit value", "money out", "paid out", "payments out", "outgoing", "outflow", "withdrawn", "withdrawn amount", "payments", "withdrawal amount", "charges", "money spent", "soll", "lastschrift", "ausgaben", "debit euros", "debito", "débito", "cargo", "cargos", "gastos", "uscite", "af", "出金", "出金額", "مدين",
    },
    "credit": {
        "credit", "cr", "credit cr", "deposit", "deposits",
        "deposit amt", "deposit amount", "deposit cr", "credit amt", "credit amount",
        "credit inr", "credit amt inr", "deposit inr", "deposit amt inr", "credit amount", "credits", "credit value", "money in", "paid in", "payments in", "incoming", "inflow", "received", "receipts", "money received", "haben", "gutschrift", "einnahmen", "credito", "crédito", "abono", "abonos", "ingresos", "entrate", "bij", "入金", "入金額", "دائن",
    },
    "amount": {
        "amount", "txn amount", "transaction amount", "transaction amt",
        "amount inr", "amount rs", "amount in transaction currency", "transaction value", "amount value", "amount signed", "net amount", "amount gbp", "amount usd", "amount eur", "amount aed", "amount cad", "amount aud", "amount jpy", "betrag", "umsatz", "montant", "montant de operation", "importe", "valor", "bedrag", "入出金額", "المبلغ",
    },
    "type": {
        "type",
        "transaction type", "txn type", "debit credit indicator", "credit debit indicator", "debit credit flag", "entry type", "transaction direction", "money direction", "dr cr indicator", "nature de operation",
    },
    "balance": {
        "balance", "bal", "closing balance", "running balance", "available balance",
        "balance amount", "closing bal", "running bal", "balance inr",
        "closing balance inr", "running balance inr", "balance after transaction", "balance after", "account balance", "balance carried forward", "ledger balance", "book balance", "booked balance", "current balance", "balance gbp", "balance usd", "balance eur", "balance aed", "saldo", "solde", "kontostand", "buchsaldo", "saldo disponible", "solde du compte", "残高", "الرصيد",
    },
    # Non-financial geometry anchors. These fields are intentionally omitted
    # from the canonical transaction schema; recognizing them prevents numeric
    # branch/location identifiers from spilling into adjacent financial cells.
    "branch": {
        "branch", "branch name", "branch code", "branch id",
        "init", "init br", "init branch", "br", "sol", "sol id", "bank branch", "branch identifier", "location code",
    },
    "location": {
        "location", "loc", "transaction location", "txn location",
    },
}



# These labels alone cannot distinguish signed amounts from direction flags.
_HEADER_ALIASES_RAW["combined"] = {"combined", "debit credit", "credit debit", "dr cr", "cr dr", "d c", "dc"}
_HEADER_ALIASES_RAW["currency"] = {"currency", "ccy", "currency code", "account currency", "iso currency", "currency of account", "valuta monetaria", "devise", "moneda", "wahrung", "währung", "moeda"}
_HEADER_ALIASES_RAW["serial"].update(("#","sl","serial"))
_HEADER_ALIASES_RAW["reference"].add("chq ref")

def normalize_header(value: str) -> str:
    """Accent-insensitive Latin labels, with other scripts preserved verbatim.

    Currency qualifiers such as 'Debit (EUR)' or 'Balance (₹)' carry units,
    not a different financial column. Only remove bounded, explicit suffixes.
    """
    if str(value or "").strip() == "#":
        return "#"
    source = unicodedata.normalize("NFKD", str(value or "")).casefold()
    normalized = []
    latin_base = False
    for char in source:
        if unicodedata.category(char).startswith("M"):
            if not latin_base:
                normalized.append(char)
        else:
            latin_base = "LATIN" in unicodedata.name(char, "")
            normalized.append(char)
    source = "".join(normalized)
    source = re.sub(
        r"(?i)\s*\((?:INR|USD|GBP|EUR|AED|JPY|CAD|AUD|CHF|SAR|SGD|HKD|CNY|ZAR|PKR|BDT|LKR|KWD|BHD|OMR|THB|KRW|TWD|IDR|MYR|PHP|BRL|MXN|QAR|₹|[$£€])\)\s*$", "", source
    )
    return "".join(char for char in source if char.isalnum() or unicodedata.category(char).startswith("M"))


# One vocabulary owns structured-import aliases. Layout metadata must not load
# files at import time or inject a second, conflicting source of header rules.
_HEADER_ALIASES_RAW['date'].update(('दिनांक', 'तारीख'))
_HEADER_ALIASES_RAW['description'].update(('विवरण', 'लेनदेन विवरण'))
_HEADER_ALIASES_RAW['debit'].update(('नामे', 'निकासी'))
_HEADER_ALIASES_RAW['credit'].add('जमा')
_HEADER_ALIASES_RAW['balance'].update(('शेष', 'शेष राशि'))
_HEADER_ALIASES_RAW['reference'].update(('Ref/Cheque No', 'Ref/Chq No'))


# Shared printed labels, independent of institution identity and coordinates.
# These are lexical candidates; source coverage and ledger checks still decide.
_GLOBAL_HEADERS = {
    'date': 'Дата|Датум|Күні|Сана|Огноо|交易日期|交易日|お取引日|거래일시|거래일자|วันที่|تاریخ|تاريخ|تاریخ لین دین|תאריך|তারিখ|தேதி|తేదీ|તારીખ|ದಿನಾಂಕ|തീയതി|දිනය|ວັນທີ|កាលបរិច្ឆេទ|ရက်စွဲ|თარიღი|Ամսաթիվ|ቀን|Tanggal|Tarikh|Ngày GD|Ngày giao dịch|Tarih|Dátum|Dată|Tarehe',
    'description': 'Описание|Операция|Опис|Опис операції|Назначение платежа|Сипаттама|摘要|交易说明|交易說明|お取引内容|거래내용|적요|รายการ|شرح|تفاصيل|التفاصيل|תיאור|বিবরণ|விவரம்|వివరణ|વિગત|ವಿವರಣೆ|വിവരണം|විස්තරය|ລາຍການ|បរិយាយ|ဖော်ပြချက်|აღწერა|Նկարագրություն|መግለጫ|Keterangan|Butir-butir|Nội dung|Diễn giải|Açıklama|Opis|Popis|Közlemény|Descriere|Maelezo',
    'debit': 'Расход|Списание|Дебет|Витрати|Zaduženje|支出|借方|お支払金額|출금|찾으신 금액|ถอน|بدهکار|חובה|ডেবিট|பற்று|డెబిట్|ઉપાડ|ಡೆಬಿಟ್|ഡെബിറ്റ്|හර|Debet|Nợ|Borç|Obciążenie|Wypłata|Terhelés|Retragere|Kutolewa',
    'credit': 'Приход|Зачисление|Кредит|Надходження|Odobrenje|收入|贷方|貸方|お預り金額|입금|맡기신 금액|ฝาก|بستانکار|זכות|ক্রেডিট|வரவு|క్రెడిట్|જમા|ಕ್ರೆಡಿಟ್|ക്രെഡിറ്റ്|බැර|Kredit|Có|Alacak|Uznanie|Wpłata|Jóváírás|Depunere|Kuingia',
    'balance': 'Остаток|Баланс|Залишок|Стање|余额|餘額|差引残高|잔액|ยอดคงเหลือ|مانده|יתרה|ব্যালেন্স|இருப்பு|నిల్వ|બેલેન્સ|ಬಾಕಿ|നീക്കിയിരിപ്പ്|ශේෂය|ຍອດເຫຼືອ|សមតុល្យ|လက်ကျန်|ნაშთი|Մնացորդ|ቀሪ ሂሳብ|Baki|Số dư|Bakiye|Zůstatek|Zostatok|Egyenleg|Sold|Salio',
    'amount': 'Сумма|Сума|金额|金額|거래금액|จำนวนเงิน|مبلغ|סכום|পরিমাণ|தொகை|మొత్తం|રકમ|ಮೊತ್ತ|തുക|මුදල|Mutasi|Tutar|Kwota|Částka|Összeg|Suma|Kiasi',
    'type': 'Тип|Тип операції|收支|借貸|区分|구분|ประเภทรายการ|Jenis|İşlem türü|Rodzaj|Sens|S H|Soll Haben',
}
for _field, _labels in _GLOBAL_HEADERS.items():
    _HEADER_ALIASES_RAW[_field].update(_labels.split('|'))

HEADER_ALIASES = {
    field: {normalize_header(alias) for alias in aliases}
    for field, aliases in _HEADER_ALIASES_RAW.items()
}
HEADER_ALIAS_INDEX = {
    alias: field for field, aliases in HEADER_ALIASES.items() for alias in aliases
}
# SequenceMatcher's maximum possible ratio is 2*min(a,b)/(a+b).
# Length buckets exclude impossible matches without retaining customer strings.
_FUZZY_LENGTH_BUCKETS = {}
for _alias, _role in HEADER_ALIAS_INDEX.items():
    if len(_alias) >= 8:
        _FUZZY_LENGTH_BUCKETS.setdefault(len(_alias), []).append((_alias, _role))
_HEADER_PHRASES = tuple((field, re.compile(r'(?<![A-Za-z0-9])(?:' + '|'.join(re.escape(alias) for alias in sorted(aliases) if alias) + r')(?![A-Za-z0-9])', re.I)) for field, aliases in HEADER_ALIASES.items())
MAX_HEADER_WORDS = max(
    len(re.findall(r"\w+", alias, re.UNICODE))
    for aliases in _HEADER_ALIASES_RAW.values() for alias in aliases
)

def combined_column_field(values):
    from .financial import parse_money
    cells = [str(value or "").strip() for value in values if str(value or "").strip() not in ("", "-", "—")]
    if not cells:
        return None
    from .statement_directions import DEBIT_TYPES, CREDIT_TYPES
    if all(cell.casefold() in DEBIT_TYPES | CREDIT_TYPES for cell in cells):
        return "type"
    try:
        for cell in cells:
            parse_money(cell)
    except ValueError as exc:
        raise ValueError("ambiguous_statement_columns") from exc
    return "amount"


def header_field(value: str, values=None):
    field = HEADER_ALIAS_INDEX.get(normalize_header(value))
    if not field:
        qualified=re.fullmatch(r'\s*(.*?)\s*(?:\(([^()]*)\)|\[([^\[\]]*)\])\s*',str(value or ''))
        if qualified:
            base=HEADER_ALIAS_INDEX.get(normalize_header(qualified[1]))
            suffix=(qualified[2] or qualified[3] or '').strip()
            if base in ('amount','debit','credit','balance','combined'):
                from .financial import detect_currency
                if suffix in ('Rs.','Rs','₹','$','£','€') or detect_currency(suffix)!='XXX':
                    field=base
    return combined_column_field(values) if field == "combined" and values is not None else field


def fuzzy_header_field(value: str):
    """Propose a role for a near-match OCR header; callers must verify data.

    Long labels only, with a clear winning role. This does not interpret values
    or issuer identity; any proposed financial role still goes through the full
    shared ledger resolver and its exact financial consistency checks.
    """
    if not isinstance(value, str) or len(value) > 128:
        return None  # Bound fuzzy work on untrusted CSV/PDF cell contents.
    normalized = normalize_header(value)
    if len(normalized) < 8 or normalized in HEADER_ALIAS_INDEX:
        return None
    matches = []
    for length, candidates in _FUZZY_LENGTH_BUCKETS.items():
        if 2 * min(length, len(normalized)) / (length + len(normalized)) < 0.90:
            continue
        for alias, role in candidates:
            score = SequenceMatcher(None, normalized, alias, autojunk=False).ratio()
            if score >= 0.90:
                matches.append((score, role))
    if not matches:
        return None
    matches.sort(reverse=True)
    best_score, best_role = matches[0]
    competing = [score for score, role in matches[1:] if role != best_role]
    if competing and best_score - max(competing) < 0.08:
        return None
    return best_role


def has_printed_amount_direction(value):
    from .statement_directions import canonical_money_markers
    token = canonical_money_markers(str(value or "").strip())
    if re.search(r"/\s*-\s*$", token):
        return False
    return bool(re.search(
        r"(?i)(?:^[+−-]\s*\d|\d\s*[+-]$|^(?:CR|DR)\.?\s+\d"
        r"|\d\s*(?:CR|DR)\.?\s*$|\d\s*\((?:CR|DR)\.?\)\s*$|^\(.*\)$)", token))


def detect_header_fields(text: str):
    fields = set()
    source = str(text or "")
    # Normalize once, and reuse compiled patterns rather than rebuilding every
    # alias regex for every page/header candidate.
    compact_source = normalize_header(source)
    for field, pattern in _HEADER_PHRASES:
        if pattern.search(compact_source):
            fields.add(field)
    # Cell-wise exact matching preserves compact labels such as DR / CR / BAL
    # without letting their two-letter tokens trigger inside narration text.
    for line in source.splitlines():
        cells = re.split(r"\s*\|\s*|\t+|\s{2,}", line)
        for cell in cells:
            exact = HEADER_ALIAS_INDEX.get(normalize_header(cell))
            if exact:
                fields.add(exact)

        # Normalized-line matching catches punctuation-heavy multi-word forms
        # such as "Chq./Ref.No." and "Withdrawal Amt.".
        compact = normalize_header(line)
        for field, aliases in HEADER_ALIASES.items():
            if any(alias in compact for alias in aliases if len(alias) >= 4):
                fields.add(field)
    return fields


def table_family_from_fields(fields):
    fields = set(fields)
    if not {"date", "description"}.issubset(fields):
        return None
    if {"debit", "credit"}.issubset(fields):
        return "split_debit_credit"
    if "amount" in fields and "type" in fields:
        return "amount_direction"
    if "amount" in fields or "combined" in fields:
        return "signed_amount"
    return None
