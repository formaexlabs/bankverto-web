'use client';

import {useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {CheckCheck} from 'lucide-react';
import InlineConfirm from '@/app/components/InlineConfirm';
import {bulkMarkReviewedAction, type BulkTransactionFilters} from './actions';

export default function BulkReviewBanner({
  count,
  filters,
}: {
  count: number;
  filters: BulkTransactionFilters;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [busy, setBusy] = useState(false);

  if (count <= 0) return null;

  async function handleConfirmAll() {
    setBusy(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const result = await bulkMarkReviewedAction({
        scope: 'all_matching',
        onlyUnreviewed: true,
        filters,
      });
      if (!result.ok) {
        setErrorMessage(result.message);
        return false;
      }
      setStatusMessage(result.message);
      startTransition(() => {
        router.refresh();
      });
      return true;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not confirm transactions.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tx-confirm-all-wrap">
      {statusMessage && (
        <p role="status" className="tx-inline-status">
          {statusMessage}
        </p>
      )}
      <InlineConfirm
        label={
          <span className="tx-confirm-all-label">
            <CheckCheck size={15} aria-hidden="true" />
            <span>Confirm all ({count})</span>
          </span>
        }
        ariaLabel={`Confirm all ${count} transactions needing review`}
        title={`Mark all ${count} matching unreviewed transactions as reviewed?`}
        description="This clears review flags across all matching rows under your current filters without overwriting your manually edited categories or descriptions."
        confirmLabel={`Mark ${count} reviewed`}
        keepLabel="Cancel"
        className="btn small tx-confirm-all-btn"
        busy={busy || isPending}
        error={errorMessage}
        onConfirm={handleConfirmAll}
      />
    </div>
  );
}
