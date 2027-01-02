'use client';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight } from 'lucide-react';

export default function CrossAccountTransferBanner({
  count,
  mode,
  caClientId,
  workspaceId,
}: {
  count: number;
  mode: 'personal' | 'ca';
  caClientId?: string | null;
  workspaceId?: string | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (count <= 0 && !message) return null;

  async function runCaContraPair() {
    if (mode !== 'ca' || !caClientId || busy || isPending) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const query = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : '';
      const response = await fetch(`/api/ca/clients/${encodeURIComponent(caClientId)}/contra-pair${query}`, {
        method: 'POST',
        signal: AbortSignal.timeout(20000),
      });
      const body = (await response.json().catch(() => ({}))) as { pairedCount?: number; error?: string };
      if (!response.ok) {
        throw new Error(body.error || 'Could not run contra pairing.');
      }
      const paired = Number(body.pairedCount ?? 0);
      setMessage(
        paired > 0
          ? `Paired ${paired} contra transaction${paired === 1 ? '' : 's'} and excluded them from cash flow.`
          : 'Contra scan complete. No additional unmatched pairs remained.',
      );
      startTransition(() => {
        router.refresh();
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not run contra pairing.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="region"
      aria-label="Potential self-transfers and card payments"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '12px 16px',
        borderRadius: 12,
        border: '1px solid rgba(252, 80, 0, 0.25)',
        background: 'rgba(252, 80, 0, 0.05)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: '1 1 260px' }}>
        <span
          aria-hidden="true"
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: 'rgba(252, 80, 0, 0.12)',
            color: 'var(--color-orange, #fc5000)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <ArrowLeftRight size={17} />
        </span>
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: 'block', fontSize: 14, color: 'var(--color-ink, #28231f)' }}>
            {message ||
              `${count} potential self-transfers / card payments detected. Review and exclude from cash flow`}
          </strong>
          {error && (
            <span role="alert" style={{ display: 'block', marginTop: 4, fontSize: 13, color: 'var(--color-orange, #fc5000)' }}>
              {error}
            </span>
          )}
        </div>
      </div>

      {!message && (
        mode === 'personal' ? (
          <Link
            href="/transactions?tab=transfers"
            className="btn small primary"
            style={{ borderRadius: 8, minHeight: 44, display: 'inline-flex', alignItems: 'center' }}
          >
            Review &amp; exclude
          </Link>
        ) : (
          caClientId && (
            <button
              type="button"
              className="btn small primary"
              style={{ borderRadius: 8, minHeight: 44 }}
              disabled={busy || isPending}
              onClick={() => void runCaContraPair()}
            >
              {busy || isPending ? 'Pairing…' : 'Review & exclude'}
            </button>
          )
        )
      )}
    </div>
  );
}
