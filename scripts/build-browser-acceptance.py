"""Independent synthetic inputs for live browser/queue acceptance, no bank data."""
import csv
from datetime import date, timedelta
from decimal import Decimal
import hashlib
import json
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas

OUT = Path(__file__).resolve().parents[1] / "docs/proofs/browser-acceptance-2026-10-21"
OUT.mkdir(parents=True, exist_ok=True)
rows = []
balance = Decimal("100000.00")
for index in range(129):
    direction = "credit" if index % 5 == 0 else "debit"
    amount = Decimal(10000 + index * 17) / 100
    balance += amount if direction == "credit" else -amount
    rows.append({"date":str(date(2026, 1, 1) + timedelta(days=index)),
                 "description":f"SYNTHETIC {'REFUND' if direction == 'credit' else 'SUPPLIER'} {index+1:03}",
                 "amount":str(amount.quantize(Decimal('.01'))), "direction":direction,
                 "balance":str(balance.quantize(Decimal('.01'))),"currency":"INR","source_page":index//19+1})

pdf = OUT / "synthetic-browser-long-129rows-20261021.pdf"
c = Canvas(str(pdf), pagesize=(840, 760), pageCompression=0)
for page in range(7):
    c.setFont("Helvetica", 11)
    c.drawString(30, 730, "SYNTHETIC ACCEPTANCE - NOT A REAL BANK STATEMENT")
    c.drawString(30, 708, "Currency: INR")
    c.drawString(680, 708, f"Page {page+1} of 7")
    if page == 0:
        c.drawString(30, 685, "Opening Balance: INR 100000.00")
    fields = [(30,"#"),(70,"Date"),(185,"Description"),(480,"Debit"),(595,"Credit"),(705,"Balance")]
    for x, text in fields:
        c.drawString(x, 660, text)
    for i, row in enumerate(rows[page*19:(page+1)*19]):
        y = 630 - i*27
        values = {30:str(page*19+i+1),70:row['date'],185:row['description'],705:row['balance'],
                  480 if row['direction']=='debit' else 595:row['amount']}
        for x, text in values.items():
            c.drawString(x, y, text)
    if page == 6:
        c.drawString(30, 80, f"Closing Balance: INR {balance:.2f}")
    c.showPage()
c.save()

cases = [{"file":pdf.name,"rows":rows,"opening_balance":"100000.00","closing_balance":str(balance)}]
for lane in ['personal','ca']:
    file = OUT / f"synthetic-browser-{lane}-4rows-20261021.csv"
    short = [dict(r) for r in rows[:4]]
    with file.open('w',newline='') as f:
        w = csv.writer(f)
        w.writerow(['Date','Description','Debit','Credit','Balance','Currency'])
        for r in short:
            w.writerow([r['date'],r['description'],r['amount'] if r['direction']=='debit' else '',r['amount'] if r['direction']=='credit' else '',r['balance'],r['currency']])
    cases.append({"file":file.name,"rows":short})
for case in cases:
    case['sha256'] = hashlib.sha256((OUT/case['file']).read_bytes()).hexdigest()
(OUT / "expected.json").write_text(json.dumps({"synthetic":True,"cases":cases},indent=2)+'\n')
print(json.dumps({"cases":len(cases),"long_rows":len(rows),"pages":7,"closing_balance":str(balance),"directory":str(OUT)}))
