export const subscriptionTracker = {
 path: '/personal-finance/subscription-tracker',
 title: 'Bank Statement Subscription Tracker',
 description: 'Find subscriptions and recurring payments in your bank statements. Review charge frequency, estimated renewal dates and price changes on eligible Bankverto plans.',
 intro: 'See which subscriptions and other recurring payments are showing up in your bank statements. Start with your transaction history to review what you paid, when it last appeared and how often it repeats.',
 sections: [
  ['Find regular charges in your statements', 'Import consecutive statement periods and review the transaction descriptions and categories. In the Subscriptions view, Bankverto separates transactions classified as subscriptions from other repeated debits, such as regular bill payments.'],
  ['Compare charges by merchant and currency', 'Review the latest charge, average amount and observed frequency. For example, if a streaming service charged ₹299 before charging ₹349, compare the latest charge with the previous one to decide whether to check your receipt or plan.'],
  ['Review estimated renewal dates', 'On eligible plans, the subscription calendar estimates upcoming dates from past intervals and shows changes between recent charges. Check the merchant for the actual renewal date, price or cancellation options.'],
 ],
} as const;

export const aiMoneyAssistant = {
 path: '/personal-finance/ai-money-assistant',
 title: 'Money Assistant for Spending and Budgets',
 description: 'Summarise spending and cash flow from imported bank statements and generate editable budget templates from recent spending in Bankverto.',
 intro: 'Ask questions about the bank statement transactions in your Personal Finance workspace. Use the Money Assistant to explore spending and cash flow over a period you choose.',
 sections: [
  ['Start with a specific question', 'Try “What is my net cash flow?” or “What were my biggest expense categories this quarter?” Review your transaction categories first so the answer reflects how you want to group your spending.'],
  ['Check the period behind the answer', 'Choose a date range or let Bankverto use the latest available transactions within your plan’s history limit. The answer shows the dates used. Compare important totals with your reviewed transactions and check that all relevant statements were imported.'],
  ['Build a budget template', 'Generate suggested monthly limits from your largest spending categories across two completed months. Edit and select the limits you want to apply in Budgets. Calculations are performed within Bankverto.'],
 ],
} as const;
