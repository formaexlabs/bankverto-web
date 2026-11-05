import PublicProductGuide from '../components/PublicProductGuide';
import type {PublicProductPage} from '@/lib/public-product-pages';
import {publicPageMetadata} from '@/lib/seo';

export const metadata=publicPageMetadata({
 path:'/bank-statement-to-excel',
 title:'Convert Bank Statements to Excel & CSV | Bankverto',
 description:'Convert PDF bank statements to Excel or CSV. Learn how to check dates, debit and credit amounts, review bank narration and prepare records for accounting.',
});

const guide:PublicProductPage={
 slug:'bank-statement-to-excel',
 name:'Bank Statement to Excel',
 title:'Convert Bank Statements to Excel & CSV',
 description:'Convert PDF bank statements to Excel or CSV. Learn how to check dates, debit and credit amounts, review bank narration and prepare records for accounting.',
 intro:'Convert a bank statement into reviewable transaction rows, compare them with the original, and download Excel or CSV. Bankverto keeps Personal and CA records in their intended account or client context.',
 sections:[
  ['Start with the best available source',
   'Download the original statement from your bank when possible. A digital PDF usually contains clearer text than a screenshot of a printed statement. CSV and supported native statement files can also avoid OCR errors. Scanned PDFs and JPG or PNG images depend on the quality and legibility of the source. Keep page order intact and include the full transaction table, column headings, opening balances and date range. If a PDF requires a password, use the upload password prompt. Never provide a banking login or OTP.'],
  ['Choose the correct workspace',
   'Sign in before uploading. Choose the financial account in your Personal workspace, or the intended client in your CA workspace. This keeps transaction review, exports and usage associated with the right records. Upload limits and available features depend on the plan assigned to the workspace.'],
  ['Review the extracted transactions',
   'Check the first and last transaction dates, transaction count, debit and credit direction, amounts and running balances where available. Review flagged or uncertain rows and compare the cleaned description with the original bank narration. A spreadsheet that opens successfully is not proof that every transaction was extracted correctly. Look for missing pages, repeated rows, foreign-currency entries and transactions split across page boundaries. Correct uncertain values before reconciliation, tax work or bookkeeping.'],
  ['Choose Excel or CSV',
   'Excel is useful for filtering, sorting and reviewing transactions in a workbook. CSV is a plain table without workbook formatting, formulas or multiple sheets. When importing CSV, select UTF-8 and check date and decimal conventions. Download from the statement or transaction view after review. Confirm that the export covers the correct date range and totals. Accounting imports may require separate column mapping; downloading a file does not automatically sync transactions to external accounting software.'],
  ['Understand privacy and source retention',
   'Bankverto stores uploaded statements privately and removes successful source documents after processing. Extracted records remain available for review and export. Failed processing may retain a source for recovery. Keep your own original for future checks, and read the Privacy Policy and service provider information before uploading sensitive financial records.'],
  ['For accountants and CA practices',
   'Work with one client and period at a time, reconcile the exported totals, and check the destination application’s import requirements. Before importing an entire accounting file, test a small sample and check duplicate-import behaviour. Conversion supports your review; it does not replace professional judgement or guarantee acceptance by another application.'],
 ],
};

export default function StatementToExcel(){return <PublicProductGuide page={guide}/>;}
