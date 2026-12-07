import { transactionWorkbook } from './workbook';
import type { TallyLedger } from '../tally-ledgers';

export type SuspenseQueryRow = {
  id: string;
  transaction_date: string;
  bank_account_name: string;
  narration: string;
  direction: 'debit' | 'credit';
  amount: string;
};

export type SuspenseReplyProposal = {
  transactionId: string;
  clientExplanation: string;
  proposedLedger: string | null;
  confidence: 'high' | 'medium' | 'low';
  matchedBy: 'exact_ledger' | 'fuzzy_ledger' | 'unmatched';
};

export function buildSuspenseQueryWorkbook(rows: SuspenseQueryRow[], clientName: string) {
  const headers = [
    'Transaction ID (Do Not Edit)',
    'Date',
    'Bank Account',
    'Narration',
    'Debit (INR)',
    'Credit (INR)',
    'Client Explanation / Party Name',
  ];
  const sheetRows = rows.map((r) => [
    r.id,
    r.transaction_date,
    r.bank_account_name || 'Primary Bank',
    r.narration,
    r.direction === 'debit' ? r.amount : '',
    r.direction === 'credit' ? r.amount : '',
    '',
  ]);
  return transactionWorkbook(headers, sheetRows, [
    {
      name: 'Instructions',
      headers: ['Client', 'Notes'],
      rows: [
        [
          clientName,
          'Fill in the "Client Explanation / Party Name" column for each Suspense entry. Do not modify the Transaction ID column.',
        ],
      ],
    },
  ]);
}

function scoreLedgerMatch(explanation: string, ledgerName: string): number {
  const q = explanation.trim().toLowerCase();
  const target = ledgerName.trim().toLowerCase();
  if (!q || !target) return 0;
  if (q === target) return 1.0;
  if (target.includes(q) || q.includes(target)) return 0.85;
  const qWords = new Set(q.split(/[^a-z0-9]+/).filter((w) => w.length >= 2));
  const tWords = new Set(target.split(/[^a-z0-9]+/).filter((w) => w.length >= 2));
  if (!qWords.size || !tWords.size) return 0;
  let overlap = 0;
  for (const w of qWords) if (tWords.has(w)) overlap++;
  return overlap / Math.max(qWords.size, tWords.size);
}

export function matchSuspenseReplies(
  entries: Array<{ transactionId: string; clientExplanation: string }>,
  ledgers: TallyLedger[],
): SuspenseReplyProposal[] {
  return entries
    .filter((e) => e.transactionId.trim() && e.clientExplanation.trim())
    .map((entry) => {
      let bestLedger: string | null = null;
      let bestScore = 0;
      for (const ledger of ledgers) {
        const s = scoreLedgerMatch(entry.clientExplanation, ledger.name);
        if (s > bestScore) {
          bestScore = s;
          bestLedger = ledger.name;
        }
      }
      if (bestScore >= 0.99 && bestLedger) {
        return {
          transactionId: entry.transactionId.trim(),
          clientExplanation: entry.clientExplanation.trim(),
          proposedLedger: bestLedger,
          confidence: 'high',
          matchedBy: 'exact_ledger',
        };
      }
      if (bestScore >= 0.45 && bestLedger) {
        return {
          transactionId: entry.transactionId.trim(),
          clientExplanation: entry.clientExplanation.trim(),
          proposedLedger: bestLedger,
          confidence: bestScore >= 0.7 ? 'medium' : 'low',
          matchedBy: 'fuzzy_ledger',
        };
      }
      return {
        transactionId: entry.transactionId.trim(),
        clientExplanation: entry.clientExplanation.trim(),
        proposedLedger: null,
        confidence: 'low',
        matchedBy: 'unmatched',
      };
    });
}
