export type ReconcilerRow = {
  direction: 'credit' | 'debit';
  amount?: number | string | null;
  rawNarration?: string | null;
  narration?: string | null;
  merchant_raw?: string | null;
  bank_reference?: string | null;
  counterparty?: string | null;
  merchant_name?: string | null;
  title?: string | null;
  category?: string | null;
  paymentRail?: string | null;
  payment_rail?: string | null;
  confidence?: number | null;
  reconciliation?: {
    type: string;
    pair_key: string;
    net_amount?: number;
  };
  ca_review_reason?: string;
  [key: string]: unknown;
};

export type ReconcilerTelemetry = {
  reconciled_pairs: number;
  exact_reversals: number;
  partial_refunds: number;
  party_names_aligned: number;
  entity_categories_aligned: number;
  rail_label_fixes: number;
  review_flagged_rows: number;
};

export function pairStatementReversals<T extends ReconcilerRow>(rows: T[]): {
  rows: T[];
  reconciledPairs: number;
  exactReversals: number;
  partialRefunds: number;
  partyNamesAligned: number;
  matchedCreditIndices: Set<number>;
};

export function reconcileEntityConsistency<T extends ReconcilerRow>(rows: T[]): {
  rows: T[];
  entityCategoriesAligned: number;
};

export function reconcileStatementClassifications<T extends ReconcilerRow>(rows: T[]): {
  rows: T[];
  telemetry: ReconcilerTelemetry;
};
