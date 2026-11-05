export type PublicProductPage={slug:string;name:string;title:string;description:string;intro:string;sections:string[][]};
export const publicProductPages:PublicProductPage[]=[
  {
    "slug": "bank-statement-converter",
    "name": "Bank Statement Converter",
    "title": "Bank Statement Converter to Excel, CSV & JSON",
    "description": "Convert PDF and image bank statements to Excel, CSV or JSON with Bankverto. Review transactions in Personal and CA workspaces before exporting.",
    "intro": "Convert bank statement files into structured transaction records. Upload a supported source, review the extracted rows and download the export format included in your workspace plan.",
    "sections": [
      [
        "Start with your bank statement",
        "Bankverto accepts supported PDF, JPG and PNG statements alongside spreadsheet and native bank exports. Use your bank's original digital download when possible. This is a financial statement workflow, rather than a general converter for every document type."
      ],
      [
        "Choose Excel, CSV or JSON",
        "Excel provides a workbook for reviewing and filtering transactions. CSV provides a plain table for compatible imports. JSON provides structured transaction objects for data workflows. Each export format is subject to the selected workspace's plan."
      ],
      [
        "Personal records or client accounting",
        "Use Personal Finance to explore your own spending and budgets. Use a CA Workspace to keep client statements and reviews in the right practice context. Compare totals and uncertain rows with the source before using a conversion for accounting."
      ]
    ]
  },
  {
    "slug": "pdf-to-excel",
    "name": "PDF to Excel",
    "title": "Bank Statement PDF to Excel Converter",
    "description": "Convert bank statement PDFs to Excel, review extracted transaction rows and download a workbook for analysis or accounting in your Bankverto workspace.",
    "intro": "Turn a bank statement PDF into a spreadsheet you can sort, filter and review. Bankverto extracts transaction rows into a workspace before you download Excel on an eligible plan.",
    "sections": [
      [
        "Digital PDFs and scanned statements",
        "Use the original PDF downloaded from your bank when possible. Scanned pages require OCR, so clear text, complete column headings and correct page order matter. Password-protected PDFs use the upload password prompt."
      ],
      [
        "What belongs in your spreadsheet",
        "Check dates, original narration, debit and credit direction, amounts and balances against your original. A statement table is different from a PDF containing invoices or arbitrary document layouts; this workflow is designed for bank statements."
      ],
      [
        "Prepare an Excel workbook for accounting",
        "Finish reviewing uncertain rows before exporting. Choose the intended statement or date range and confirm totals in the downloaded workbook. Your accounting application may require column mapping before import."
      ]
    ]
  },
  {
    "slug": "pdf-to-csv",
    "name": "PDF to CSV",
    "title": "Bank Statement PDF to CSV Converter",
    "description": "Extract bank statement PDF transactions to CSV. Check dates, narration and amounts before downloading structured records for spreadsheets and accounting.",
    "intro": "Convert statement transactions from a PDF into a plain CSV table. Use the reviewed rows in a spreadsheet, reporting workflow or a compatible accounting import.",
    "sections": [
      [
        "CSV is a table, not a workbook",
        "CSV stores column headers and rows without Excel formatting, formulas or multiple sheets. Select UTF-8 when opening it, and check the date and decimal conventions expected by your destination application."
      ],
      [
        "Avoid duplicate imports",
        "Choose one statement or a clear date range. Compare the transaction count and totals against the original, then test a small import before adding an entire accounting period. Overlapping statements can contain the same transactions."
      ],
      [
        "Choose the right conversion source",
        "Bankverto processes bank statements rather than all PDF document types. Original digital PDFs usually provide clearer text; scanned pages depend on legibility. Export availability and upload allowances depend on your plan."
      ]
    ]
  },
  {
    "slug": "pdf-to-json",
    "name": "PDF to JSON",
    "title": "Bank Statement PDF to JSON Converter",
    "description": "Convert bank statement PDFs to structured JSON transaction records. Review extracted data first and export JSON on a plan that includes JSON export.",
    "intro": "Take reviewed bank statement transactions into a structured JSON file for your own data workflow. JSON export is available only when included in the selected workspace plan.",
    "sections": [
      [
        "A structured transaction export",
        "The JSON download contains workspaceId and a transactions array. Each transaction uses export column headers as object keys. This is a download of reviewed workspace records, rather than a public document-conversion API."
      ],
      [
        "Validate before building a data pipeline",
        "Inspect the downloaded keys, date strings, currencies and amount values with a small sample. Preserve original narration and references where supplied. Never assume that a successful JSON parse proves the extraction is financially correct."
      ],
      [
        "From PDF to checked records",
        "Sign in, upload a bank statement, review flagged rows and choose JSON in the available export options. Keep your original statement for comparison. Arbitrary PDFs such as contracts and invoices are outside this statement workflow."
      ]
    ]
  },
  {
    "slug": "image-to-excel",
    "name": "Image to Excel",
    "title": "Bank Statement Image to Excel Converter",
    "description": "Convert JPG and PNG bank statement images to Excel. Review OCR results, transaction dates and amounts before exporting on an eligible Bankverto plan.",
    "intro": "Use a clear JPG or PNG bank statement image to prepare an Excel workbook for sorting and review. Check the OCR results against every source image before exporting.",
    "sections": [
      [
        "Prepare an image that can become a worksheet",
        "Capture a straight, well-lit image that includes bank column headings, complete dates, amounts and the statement period. Avoid glare, clipped rows or tilted pages. Where possible, prefer the bank's original digital PDF to reduce OCR errors."
      ],
      [
        "Review spreadsheet values against the image",
        "Compare extracted spreadsheet cells with the original statement image, especially dates, decimal points, negative amounts and debit or credit direction. Check for repeated rows across images and confirm totals before using the Excel workbook."
      ],
      [
        "Work with an Excel workbook",
        "Use the downloaded workbook to sort and filter reviewed transactions. Confirm the date range, totals and currency before sharing it for bookkeeping. Excel export depends on the selected plan."
      ]
    ]
  },
  {
    "slug": "image-to-csv",
    "name": "Image to CSV",
    "title": "Bank Statement Image to CSV Converter",
    "description": "Convert JPG and PNG bank statement images to CSV. Review OCR results, transaction dates and amounts before exporting on an eligible Bankverto plan.",
    "intro": "Turn a readable JPG or PNG statement into a CSV table for spreadsheets or accounting imports. Verify the OCR rows, date formats and amount direction before using the file.",
    "sections": [
      [
        "Prepare a complete statement image for CSV",
        "Include the full bank transaction table, date range, column labels and any running balances in readable JPG or PNG images. Keep the page sequence intact. Cropped headings, missing pages or poor contrast can produce incomplete CSV rows."
      ],
      [
        "Protect CSV accuracy after OCR",
        "Check extracted dates, signs and decimal separators before importing your CSV. Compare credits and debits with the image and look for duplicate rows from overlapping photos. CSV is plain text, so the receiving application may interpret dates or amounts differently."
      ],
      [
        "Import a CSV table",
        "Open the file with UTF-8 and check date and decimal formats. CSV has no workbook styling or formulas. Test the receiving application's column mapping and duplicate handling before importing."
      ]
    ]
  },
  {
    "slug": "image-to-json",
    "name": "Image to JSON",
    "title": "Bank Statement Image to JSON Converter",
    "description": "Convert JPG and PNG bank statement images to JSON. Review OCR results, transaction dates and amounts before exporting on an eligible Bankverto plan.",
    "intro": "Review bank statement rows extracted from readable JPG or PNG images, then export structured JSON on an eligible plan. Validate the source values before building data transformations.",
    "sections": [
      [
        "Capture source details for structured records",
        "Provide legible JPG or PNG images with the original bank headings, date range and complete transaction lines. Preserve page order and statement references so the extracted fields can be checked against their source. A digital PDF is preferable when available."
      ],
      [
        "Verify OCR values before mapping JSON",
        "Inspect OCR-extracted dates, numeric signs, transaction references and original narration before exporting JSON. A valid JSON file does not prove the scanned statement was read correctly; verify amounts and keys with a sample before using them in code."
      ],
      [
        "Use JSON in your data workflow",
        "JSON export requires a plan that includes it. The file contains workspaceId and a transactions array keyed by the transaction export headers. Inspect a sample before writing transformations; this is a statement export, not a general image-to-JSON API."
      ]
    ]
  },
  {
    "slug": "personal-finance",
    "name": "Personal Finance",
    "title": "Personal Finance & Expense Tracking Workspace",
    "description": "Organise bank statements, review spending and track personal finances with Bankverto. Connect your records with budgeting and manual net worth planning.",
    "intro": "Bring your statement transactions into one Personal workspace. Review spending categories, explore financial activity and keep budgeting and planning grounded in the records you have checked.",
    "sections": [
      [
        "Understand your expenses",
        "Import supported statements, review categories and compare spending over time. Analytics lets you choose a particular financial account or a consolidated view. Check source currencies and date filters before comparing totals."
      ],
      [
        "Connect spending with your budget",
        "Set monthly limits and compare them with categorised transactions. Confirmed transfers and card repayments are excluded from spending, while linked purchase refunds reduce spending when received."
      ],
      [
        "Plan with dated balances",
        "Net worth planning uses asset and liability balances that you enter as snapshots. It does not fetch live market valuations or automatically turn every statement balance into your total wealth. Features and history limits depend on your plan."
      ]
    ]
  },
  {
    "slug": "budget-tracker",
    "name": "Budget & Expense Tracker",
    "title": "Budget Tracker & Expense Tracking from Bank Statements",
    "description": "Track monthly budgets against categorised statement spending. Review expenses, compare limits and keep budget totals separated by currency with Bankverto.",
    "intro": "Set a monthly spending limit, choose a category and compare your budget with reviewed statement transactions. Keep your expense tracking connected to the same records you use for analysis.",
    "sections": [
      [
        "Build a monthly budget",
        "Choose a name, currency and monthly limit. Budget a specific expense category or all expenses. Current plan limits control how many active budgets you can create and whether rollover is available."
      ],
      [
        "Understand the spending figure",
        "Confirmed transfers between your accounts and card repayments are excluded from spending. Linked refunds reduce spending when received. Check transaction categories and links when your budget differs from your expected total."
      ],
      [
        "Keep currencies separate",
        "Budget totals stay in each budget's currency. An INR limit and a USD limit are not added into a misleading single figure. Review the current month, remaining allowance and past source transactions before adjusting your limits."
      ]
    ]
  },
  {
    "slug": "net-worth-tracker",
    "name": "Net Worth Tracker",
    "title": "Net Worth Tracker for Assets, Liabilities & Debt",
    "description": "Track manual asset and liability snapshots in Bankverto. See net worth by currency and use entered balances for personal finance and debt planning.",
    "intro": "Record the assets you own and the liabilities you owe as dated snapshots. Bankverto calculates net worth from those planning records and keeps totals separated by currency.",
    "sections": [
      [
        "Enter a balance and valuation date",
        "Add an asset such as savings or property, or a liability such as a loan. Enter its currency, current value or outstanding balance, and the date the balance applies to. Update snapshots as your situation changes."
      ],
      [
        "Know what the total includes",
        "Net worth includes the manual asset and liability records in this planning area. It excludes savings goals to avoid counting the same money twice. It is not a live aggregation of every bank account or investment."
      ],
      [
        "Explore debt estimates",
        "Optional annual interest rates and monthly payments support debt projections. Estimates assume fixed payments and monthly interest; fees, changing rates and lender-specific schedules are excluded. Check repayment terms with your lender."
      ]
    ]
  },
  {
    "slug": "accountant-workspace",
    "name": "CA Workspace",
    "title": "CA Workspace & Bank Statement Tools for Chartered Accountants",
    "description": "Organise client bank statements in Bankverto's CA workspace. Review transactions, keep clients separate and prepare exports for accounting on eligible plans.",
    "intro": "A dedicated workspace for chartered accountants, bookkeepers and accounting practices working with client bank statements. Keep records in the correct client context from upload through transaction review and export.",
    "sections": [
      [
        "Keep each client's work together",
        "Choose the right practice workspace and client before uploading. Keep statement periods organised and review one client at a time. Client and workspace limits depend on the subscription assigned to that workspace."
      ],
      [
        "Review the evidence behind transaction rows",
        "Compare dates, amounts, debit and credit direction and the original narration. Review uncertain rows before using records for reconciliation or bookkeeping. Conversion supports professional judgement; it does not certify the records or file a tax return."
      ],
      [
        "Prepare accounting exports",
        "Export reviewed transactions in formats included in your plan. Check the destination application's required columns and date formats before import. Excel and CSV downloads are manual exports, rather than direct QuickBooks or Xero integrations."
      ]
    ]
  }
];
