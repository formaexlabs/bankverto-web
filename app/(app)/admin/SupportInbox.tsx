'use client';

import {useState} from 'react';
import {formatDateTime} from '@/lib/display-date';
import {supportDeadlines} from '@/lib/support-deadlines';
import styles from './AdminWorkspace.module.css';

type Request = {id: string; kind: string; message: string; status: string; response: string | null; created_at: string};
type Reply = {id: string; author_role: 'admin' | 'customer'; body: string; created_at: string};

export default function SupportInbox({items, loadError = false}: {items: Request[]; loadError?: boolean}) {
  const [tickets, setTickets] = useState(items);
  const [open, setOpen] = useState('');
  const [threads, setThreads] = useState<Record<string, Reply[]>>({});
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [reference, setReference] = useState('');
  const [loadingThread, setLoadingThread] = useState('');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [feedback, setFeedback] = useState('');

  const visible = tickets.filter((t) => {
    const matchesStatus =
      filter === 'all' ||
      (filter === 'open' ? t.status === 'open' || t.status === 'in_progress' : t.status === 'resolved' || t.status === 'closed');
    const query = reference.trim().toLowerCase();
    const matchesQuery = !query || [t.id, t.kind].some((value) => value.toLowerCase().includes(query));
    return matchesStatus && matchesQuery;
  });

  async function refresh(id: string) {
    const r = await fetch('/api/support/messages?ticketId=' + encodeURIComponent(id), {
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });
    const v = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(v.error || 'Could not read ticket conversation');
    setThreads((p) => ({...p, [id]: v.messages || []}));
    return v.status as string;
  }

  async function select(id: string) {
    if (open === id) {
      setOpen('');
      return;
    }
    setOpen(id);
    setLoadingThread(id);
    setFeedback('');
    try {
      await refresh(id);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Could not load conversation');
    } finally {
      setLoadingThread((current) => (current === id ? '' : current));
    }
  }

  async function send(id: string) {
    const message = draft[id]?.trim() || '';
    if (message.length < 2 || busy) return;
    setBusy(id);
    setFeedback('');
    try {
      const r = await fetch('/api/support/messages', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ticketId: id, message}),
        signal: AbortSignal.timeout(30000),
      });
      const v = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(v.error || 'Reply failed');
      const status = await refresh(id);
      setDraft((p) => ({...p, [id]: ''}));
      setTickets((p) => p.map((t) => (t.id === id ? {...t, status} : t)));
      setFeedback('Reply recorded. The requester can read it in Help and send a follow-up or close the ticket.');
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Could not send reply');
    } finally {
      setBusy('');
    }
  }

  async function changeStatus(id: string, status: string) {
    if (busy) return;
    setBusy(id);
    setFeedback('');
    try {
      const r = await fetch('/api/support/messages', {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ticketId: id, status}),
        signal: AbortSignal.timeout(30000),
      });
      const v = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(v.error || 'Status change failed');
      setTickets((p) => p.map((t) => (t.id === id ? {...t, status} : t)));
      setFeedback('Ticket marked ' + status.replaceAll('_', ' ') + '.');
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Status change failed');
    } finally {
      setBusy('');
    }
  }

  const active = tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length;

  return (
    <section className="workspace-card" aria-labelledby="support-inbox-heading">
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeadingGroup}>
          <p className="eyebrow">Customer requests</p>
          <h2 id="support-inbox-heading">Support inbox</h2>
          <p className={`${styles.sectionCopy} ${styles.tabular}`}>
            {loadError
              ? 'Request counts unavailable.'
              : `${active.toLocaleString('en-IN')} open · ${tickets.length.toLocaleString('en-IN')} loaded (up to 100). Admin replies appear under Help for the submitting user.`}
          </p>
        </div>
      </div>

      {feedback && (
        <p role="status" className={`status ${styles.feedback}`}>
          {feedback}
        </p>
      )}
      {loadError && (
        <p role="alert" className={`status warn ${styles.feedback}`}>
          Support requests could not load. Refresh this page to try again.
        </p>
      )}

      {!loadError && tickets.length > 0 && (
        <div className={`workspace-well ${styles.filters}`}>
          <label className={styles.searchField}>
            Find a request
            <input
              type="search"
              className="workspace-input"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Reference or request type"
            />
          </label>
          <div className={styles.filterBar}>
            <div className={styles.filterButtons} role="group" aria-label="Support inbox status">
              {(['all', 'open', 'resolved'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`capsule-sm ${filter === value ? styles.filterActive : ''}`}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {value === 'all' ? 'All' : value === 'open' ? 'Open' : 'Resolved'}
                </button>
              ))}
            </div>
            <span className={styles.resultCount} role="status">
              {visible.length.toLocaleString('en-IN')} of {tickets.length.toLocaleString('en-IN')} shown
            </span>
          </div>
        </div>
      )}

      {!tickets.length ? (
        <div className={`empty-state ${styles.emptyStateWrap}`}>
          <h3>{loadError ? 'Requests unavailable' : 'Inbox clear'}</h3>
          <p className="muted">
            {loadError ? 'Refresh this page to retry loading tickets.' : 'No support or privacy requests right now.'}
          </p>
        </div>
      ) : visible.length === 0 ? (
        <div className={`empty-state ${styles.emptyStateWrap}`}>
          <h3>No matching requests</h3>
          <p className="muted">No tickets match the current filter or reference query.</p>
          <button
            type="button"
            className="capsule-sm"
            onClick={() => {
              setFilter('all');
              setReference('');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className={styles.ticketList}>
          {visible.map((t) => (
            <article key={t.id} className={`workspace-subcard ${styles.ticket}`}>
              <button
                type="button"
                className={styles.ticketToggle}
                aria-expanded={open === t.id}
                aria-controls={open === t.id ? `support-thread-${t.id}` : undefined}
                onClick={() => void select(t.id)}
              >
                <span className={styles.ticketTitle}>
                  <span>{t.kind}</span>
                  <span className={styles.ticketReference}>Ref {t.id.slice(0, 8)}</span>
                </span>
                <span className="pill-tag">{t.status.replaceAll('_', ' ')}</span>
              </button>

              <p className={styles.deadline}>
                <span>
                  <strong>Received</strong> {formatDateTime(t.created_at)}
                </span>
                <span>
                  <strong>Acknowledge by</strong> {formatDateTime(supportDeadlines(t.created_at).acknowledgementBy)}
                </span>
                <span>
                  <strong>Resolution target</strong> {formatDateTime(supportDeadlines(t.created_at).resolutionBy)}
                </span>
              </p>

              {open === t.id && (
                <div className={styles.thread} id={`support-thread-${t.id}`} aria-busy={loadingThread === t.id}>
                  {loadingThread === t.id && (
                    <p role="status" className="muted">
                      Loading conversation…
                    </p>
                  )}
                  <div className={styles.threadHistory}>
                    <div className={styles.threadMessage}>
                      <p className={styles.messageLabel}>
                        <strong>Customer · Original request</strong>
                      </p>
                      <p className={styles.messageBody}>{t.message}</p>
                    </div>
                    {t.response && (
                      <div className={styles.threadMessage}>
                        <p className={styles.messageLabel}>
                          <strong>Previous admin reply</strong>
                        </p>
                        <p className={styles.messageBody}>{t.response}</p>
                      </div>
                    )}
                    {(threads[t.id] || []).map((m) => (
                      <div key={m.id} className={styles.threadMessage}>
                        <strong className={styles.messageLabel}>
                          {m.author_role === 'admin' ? 'Bankverto support' : 'Customer'} · {formatDateTime(m.created_at)}
                        </strong>
                        <p className={styles.messageBody}>{m.body}</p>
                      </div>
                    ))}
                  </div>

                  <label className={styles.replyField}>
                    Reply to requester
                    <textarea
                      rows={4}
                      maxLength={4000}
                      className={`workspace-input ${styles.replyTextarea}`}
                      value={draft[t.id] || ''}
                      onChange={(e) => setDraft((p) => ({...p, [t.id]: e.target.value}))}
                      placeholder="Your response will appear in their Help ticket."
                    />
                  </label>

                  <div className={styles.ticketActions}>
                    <button
                      type="button"
                      className="btn primary capsule"
                      disabled={busy === t.id || (draft[t.id] || '').trim().length < 2}
                      onClick={() => void send(t.id)}
                    >
                      {busy === t.id ? 'Updating…' : 'Send reply'}
                    </button>
                    {(['open', 'in_progress', 'resolved', 'closed'] as const)
                      .filter((v) => v !== t.status)
                      .map((v) => (
                        <button
                          key={v}
                          type="button"
                          className="capsule-sm"
                          disabled={busy === t.id}
                          onClick={() => void changeStatus(t.id, v)}
                        >
                          {v === 'resolved' ? 'Mark resolved' : v === 'closed' ? 'Close' : v === 'in_progress' ? 'In progress' : 'Reopen'}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
