export const statementConversionGuides = [
 {
  slug: 'pdf-bank-statement-converter',
  path: '/features/pdf-bank-statement-converter',
  title: 'PDF Bank Statement to Excel, CSV or JSON',
  description: 'Convert supported PDF bank statements to Excel, CSV or plan-enabled JSON. Compare dates, amounts and original bank narration before exporting.',
  intro: 'Turn a supported PDF bank statement into transaction rows you can review and export. Start with the PDF downloaded from your bank and include all statement pages.',
  sections: [
   ['Upload the complete PDF', 'Choose the correct workspace and account. If your PDF is password-protected, follow the upload prompt to unlock it. For scanned PDFs, check that the date and amount columns are legible on every page.'],
   ['Check debits, credits and balances', 'Compare the extracted dates, amounts and original descriptions with your PDF. Pay special attention to rows that span two lines, statement page breaks and the closing balance.'],
   ['Export the reviewed transactions', 'Choose Excel (.xlsx) for a workbook you can sort and filter, or CSV for software that imports tabular records. JSON provides structured transaction data on eligible plans. Check the receiving software’s column and date requirements before importing.'],
  ],
 },
 {
  slug: 'image-bank-statement-converter',
  path: '/features/image-bank-statement-converter',
  title: 'Bank Statement Image to Excel, CSV or JSON',
  description: 'Extract transactions from supported JPG and PNG bank statement images. Review the extracted rows and export to Excel, CSV or eligible JSON.',
  intro: 'Use a clear JPG or PNG photo or scan of a bank statement to create a transaction table for review. The result can be exported to Excel, CSV or plan-enabled JSON.',
  sections: [
   ['Capture the full statement page', 'Keep the page flat and use even lighting. Include the transaction dates, debit and credit columns and balances. If glare or cropping hides a column, retake the photo before uploading.'],
   ['Check the fields most affected by image quality', 'Compare decimal points, minus signs, dates and wrapped descriptions with the image. Where a page is missing, obtain it from your bank before relying on the totals.'],
   ['Choose an output for your next step', 'Use Excel for manual review or CSV for a compatible import. Choose JSON on eligible plans if a data tool needs structured records. Exports contain transaction data extracted from the image.'],
  ],
 },
 {
  slug: 'bank-export-converter',
  path: '/features/bank-export-converter',
  title: 'Convert OFX, QFX, MT940 and Bank XML to Excel or CSV',
  description: 'Import supported OFX, QFX, MT940, camt.053 XML, CSV or Excel bank exports, review transactions and download Excel, CSV or eligible JSON.',
  intro: 'When your bank offers a structured export, upload that file to Bankverto to review and export the transaction records. Supported inputs include OFX, QFX, MT940, camt.053 XML, CSV and Excel bank statements.',
  sections: [
   ['Choose the source file from your bank', 'OFX and QFX are structured financial exports. MT940 and camt.053 carry bank statement records. For CSV or Excel, keep the original headers and transaction rows so you can compare the imported fields against the bank file.'],
   ['Verify the account, currency and date range', 'Check which account and dates the export covers before sorting or combining records. Compare debits and credits with the source, especially if the bank presents them as signed amounts.'],
   ['Download rows in the format you need', 'Use Excel for review, CSV for compatible accounting or spreadsheet imports, and JSON on eligible plans for structured data. For accounting imports, verify the destination application’s field mapping.'],
  ],
 },
 {
  slug: 'bank-statement-to-tally-xml',
  path: '/features/bank-statement-to-tally-xml',
  title: 'Bank Statement to Tally XML',
  description: 'Prepare Tally XML vouchers from a completed client bank statement in Bankverto’s CA Workspace. Preview voucher mappings before downloading.',
  intro: 'Prepare Tally XML vouchers from a completed statement in your CA Workspace. Select one client, the Tally company and the bank ledger before previewing the export.',
  sections: [
   ['Choose one client statement', 'Open the client in the correct practice workspace, then choose a completed statement. Accounting exports require CA Solo or higher and the appropriate workspace permissions.'],
   ['Review the voucher preview', 'Inspect the proposed vouchers and resolve flagged transaction issues. Check that the bank ledger and accounting mappings match the company’s books.'],
   ['Download the XML for import', 'Save the voucher XML and check the import in the intended Tally company. Compare the posted transactions against the statement and verify the totals before relying on the entries.'],
  ],
 },
 {
  slug: 'password-protected-bank-statement-converter',
  path: '/features/password-protected-bank-statement-converter',
  title: 'Password-Protected Bank Statement PDF to Excel and CSV',
  description: 'Convert a bank PDF you can unlock into reviewable Excel and CSV transaction rows. Learn how to handle protected statements and check the results.',
  intro: 'If your bank issued an encrypted statement, you do not need to create an unprotected copy first. Upload the original PDF and enter its correct password when prompted. Only convert statements you are authorized to access.',
  sections: [
   ['Find the correct PDF password', 'Check the instructions in the original statement delivery email or your bank’s official help. Password conventions vary by bank, product and delivery method. Bankverto does not recover or bypass unknown passwords.'],
   ['Supply the password when requested', 'Upload the complete PDF in your chosen account. The processing prompt accepts the password needed to open that document. Do not share banking login credentials or one-time passcodes.'],
   ['Review transaction rows and download', 'Check the extracted dates, original narration, debit or credit direction and amounts against the source. Resolve any missing fields only when you can verify the original. Download Excel or CSV when you are satisfied with the available rows.'],
  ],
 },
 {
  slug: 'credit-card-statement-converter',
  path: '/features/credit-card-statement-converter',
  title: 'Credit Card Statement PDF to Excel and CSV',
  description: 'Turn supported credit card statement PDFs into transaction rows for Excel and CSV review. Separate purchases, refunds and card payments.',
  intro: 'A card statement may present purchases, refunds, interest and repayments differently from a current account. Convert the original statement into transaction rows before deciding how to classify them.',
  sections: [
   ['Start with the correct statement period', 'Upload the complete statement for the relevant card account, including all transaction pages. Do not use a screenshot of your available credit or payment summary instead of the statement itself.'],
   ['Distinguish purchases from card payments', 'Compare the debit and credit direction with the printed transaction fields. A card repayment is not a second purchase in a combined account view. Preserve the original reference and review any ambiguous amount or date.'],
   ['Review the numeric spreadsheet', 'Open Excel and verify amount cells, currency and transaction dates. Filter refunds, fees and interest separately. Review the original if the statement groups installment balances or pending authorization amounts with posted transactions.'],
  ],
 },
] as const;
