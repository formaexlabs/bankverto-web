type Topic = {
 path: `/personal-finance/${string}`;
 title: string;
 description: string;
 intro: string;
 sections: readonly (readonly [string,string])[];
 example: {heading:string; columns:readonly string[]; rows:readonly (readonly string[])[]; explanation:string};
 faqs: readonly (readonly [string,string])[];
 related: readonly (readonly [string,string])[];
};

export const subscriptionTracker = {
 path: '/personal-finance/subscription-tracker',
 title: 'Bank Statement Subscription Tracker',
 description: 'Find subscriptions and recurring payments in your bank statements. Review charge frequency, estimated renewal dates and price changes on eligible Bankverto plans.',
 intro: 'See which subscriptions and other recurring payments are showing up in your bank statements. Start with your transaction history to review what you paid, when it last appeared and how often it repeats.',
 sections: [
  ['Find regular charges in your statements', 'Import consecutive statement periods and review the transaction descriptions and categories. In the Subscriptions view, Bankverto separates transactions classified as subscriptions from other repeated debits, such as regular bill payments. A repeated charge alone does not prove a subscription contract.'],
  ['Compare charges by merchant and currency', 'Review the latest charge, average amount, number of occurrences and observed frequency. Use the merchant link to inspect the underlying debits. If two differently named merchants appear to be the same service, compare their source descriptions before changing a category or merchant name. Values in different currencies are kept separate.'],
  ['Review estimated renewal dates', 'On eligible plans, the subscription calendar estimates upcoming dates from past intervals and shows changes between recent charges. Check the merchant for the actual renewal date, price or cancellation options. A skipped charge, annual billing cycle, promotion or cancellation can change the pattern; an estimate is not a scheduled payment.'],
  ['Distinguish subscriptions from other recurring debits', 'A monthly insurance premium, utility bill or loan repayment can be recurring without being a subscription. Review the source transaction and the merchant invoice, especially for payment processors that represent several unrelated businesses. Do not treat an equal amount or matching date as proof that two charges belong together.'],
  ['Check whether the statement history is complete', 'A missing month, a different payment account or a shift from card to direct debit may hide a renewal. Import the relevant periods into the correct accounts and verify the dates. If the history is too short to establish a cadence, the calendar may have no reliable estimate.'],
  ['Use the results alongside your budget', 'After reviewing the underlying transactions, compare the charge with spending in the same category and currency. Update the spending limit only if it reflects the plan you want. Bankverto does not cancel subscriptions, contact merchants, move money or change payment instructions.'],
 ],
 example:{heading:'Example: review a recurring charge',columns:['Statement date','Merchant (fictional)','Charge'],rows:[['2 August','Example Streaming','₹299'],['2 September','Example Streaming','₹299'],['2 October','Example Streaming','₹349']],explanation:'The latest debit is ₹50 higher than the previous one. This is a price-change signal, not proof of a new tariff: compare the merchant receipt for taxes, add-ons, promotions or a plan change. All values are invented; no statement was processed.'},
 faqs:[
  ['Can I find subscriptions from PDF bank statements?','Yes, after importing a supported statement and reviewing its extracted transactions. Subscription insights depend on sufficient classified transaction history and the available plan.'],
  ['Does the tracker access my bank automatically?','No. It works from statements imported into the Personal Finance workspace and does not connect to a bank account to discover future debits.'],
  ['Can I cancel a subscription from Bankverto?','No. Use the merchant or payment provider’s official cancellation process; check the confirmation and subsequent statements.'],
  ['Why is a recurring charge missing?','The statement period may be incomplete, the merchant name may differ, the transaction may not be classified yet, or there may not be enough recent observations. Review the source records first.'],
  ['Does an estimated renewal mean money will be withdrawn?','No. Estimates are historical patterns only, not confirmation from the merchant or bank.'],
 ],
 related:[['Personal Finance and budgets','/personal-finance'],['Money Assistant for spending','/personal-finance/ai-money-assistant'],['Credit card statement conversion','/features/credit-card-statement-converter'],['PDF bank statement to Excel','/features/pdf-bank-statement-converter']],
} as const satisfies Topic;

export const aiMoneyAssistant = {
 path: '/personal-finance/ai-money-assistant',
 title: 'Money Assistant for Spending and Budgets',
 description: 'Summarise spending and cash flow from imported bank statements and generate editable budget templates from recent spending in Bankverto.',
 intro: 'Ask questions about the bank statement transactions in your Personal Finance workspace. Use the Money Assistant to explore spending and cash flow over a period you choose.',
 sections: [
  ['Start with a specific question', 'Try “What is my net cash flow?” or “What were my biggest expense categories this quarter?” Review your transaction categories first so the answer reflects how you want to group your spending. Choose a clearly defined question and period rather than assuming the assistant has access to every account you own.'],
  ['Check the period behind the answer', 'Choose a date range or let Bankverto use the latest available transactions within your plan’s history limit. The answer shows the dates used. Compare important totals with your reviewed transactions and check that all relevant statements were imported. An answer for a partial month is not a full-month result.'],
  ['Understand cash flow and spending separately', 'A cash-flow summary describes money coming in and going out. Spending analytics treats confirmed transfers and card repayments separately and accounts for linked purchase refunds according to the reviewed records. A transfer between two accounts is not automatically an expense just because the balance of one account decreased. Check the transaction links before comparing the views.'],
  ['Review amounts in their source currency', 'If your uploaded statements cover INR and another currency, do not combine displayed totals as though they were the same unit. Use the currency and dates shown with the result and compare them with Analytics. Review outstanding or ambiguous transactions before relying on a summary.'],
  ['Build an editable budget template', 'Generate suggested monthly limits from your largest spending categories across two completed months. Check whether those months contained unusual or one-off expenses, then edit and select the limits you want to apply in Budgets. Budget calculations use the workspace records; the template is not applied without your selection.'],
  ['Know what the assistant cannot establish', 'The assistant can summarise available records, but missing periods, incomplete extraction and categorisation errors can change the answer. It cannot verify funds held outside the workspace, guarantee future spending, or make financial decisions on your behalf. Use Analytics, Transactions and original statements to check important figures.'],
 ],
 example:{heading:'Example: ask for monthly spending',columns:['Category (fictional)','Reviewed spending in October'],rows:[['Groceries','₹3,200'],['Transport','₹1,600'],['Internet','₹799']],explanation:'A useful question is “What were the largest spending categories in October?” In this invented list, groceries is the largest category. A budget template would instead use eligible completed-month history; this table illustrates a summary, not a recommendation or an actual AI result.'},
 faqs:[
  ['Does the Money Assistant need live bank access?','No. Its answers use processed transactions already available in your workspace. It cannot see an account that has not been imported.'],
  ['Can I ask about a specific month?','Yes. Select the period used by your question; the available history may depend on your plan. Check the dates supplied with the answer.'],
  ['Why does an answer differ from a statement balance?','A statement balance and a spending or cash-flow total answer different questions. Check the date range, account scope, currency, transfers and unresolved records.'],
  ['Will a suggested budget change my existing spending limits?','Only when you explicitly select and apply a template in Budgets. Review and edit the proposed limits before saving them.'],
  ['Can the assistant give investment or tax advice?','No. The feature is designed to explore recorded transactions and budgets, not recommend investments or replace a qualified adviser.'],
 ],
 related:[['Personal Finance workspace','/personal-finance'],['Subscription and recurring payments','/personal-finance/subscription-tracker'],['Convert bank statements to Excel','/features/pdf-bank-statement-converter'],['Bankverto plan comparison','/pricing']],
} as const satisfies Topic;
