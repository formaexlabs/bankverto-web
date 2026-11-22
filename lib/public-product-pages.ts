export type PublicProductPage={slug:string;name:string;title:string;description:string;intro:string;sections:string[][]};
export const publicProductPages:PublicProductPage[]=[
  {
    "slug": "personal-finance",
    "name": "Personal Finance",
    "title": "Personal Finance, Budget & Subscription Tracker",
    "description": "Track spending, budgets and subscriptions from bank statements. Explore your transactions with Bankverto’s AI Money Assistant on eligible Personal Finance plans.",
    "intro": "Use your bank statements to track expenses, set budgets and review subscriptions in one Personal Finance workspace. On eligible plans, ask the AI Money Assistant about the transactions you’ve imported.",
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
      ],
      [
        "Can I track subscriptions and recurring payments?",
        "Eligible Personal Finance plans include subscription tracking alongside expense and budget tools. Use your reviewed statement transactions to see recurring spending in the context of your other expenses."
      ],
      [
        "What can I ask the AI Money Assistant?",
        "Ask about spending in your imported transaction history, such as how much you spent on groceries last month. Available history depends on your plan. Check important figures against your reviewed transactions."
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
