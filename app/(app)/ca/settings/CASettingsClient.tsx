'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import InlineConfirm from '@/app/components/InlineConfirm';
import { ThemeSegmentedControl } from '@/app/components/ThemeToggle';
import { workspaceCookieValue } from '@/lib/ca-workspace-request';
import styles from '@/app/components/SettingsLayout.module.css';

export default function CASettingsClient({
  workspaceId,
  workspaceName,
  isOwner,
  deleting = false,
  saved = false,
  section = 'general',
}: {
  workspaceId: string;
  workspaceName: string;
  isOwner: boolean;
  canManageBilling?: boolean;
  deleting?: boolean;
  saved?: boolean;
  section?: 'general' | 'security';
}) {
  const [name, setName] = useState(workspaceName);
  const [savedName, setSavedName] = useState(workspaceName);
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState(saved ? 'Workspace name saved.' : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [pendingDeletion, setPendingDeletion] = useState(deleting);

  const href = (path: string) =>
    path + (path.includes('?') ? '&' : '?') + new URLSearchParams({ workspaceId });
  const endpoint = '/api/ca/workspaces/' + encodeURIComponent(workspaceId);
  const isDirty = name.trim() !== savedName && name.trim().length >= 2;

  async function rename(event: React.FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    setSaving(true);
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Could not rename this practice. Please retry.');
      // Reload the same explicit workspace so navigation and selectors reflect the saved name.
      setSavedName(result.name);
      setName(result.name);
      setMessage('Workspace name saved.');
      window.location.assign(href('/ca/settings') + '&saved=1');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not rename this practice. Please retry.');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setMessage('');
    setError('');
    setRemoving(true);
    try {
      let remaining = Infinity;
      // Small server batches keep cleanup retryable; one confirmation finishes the practice.
      while (true) {
        const response = await fetch(endpoint, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmation: savedName }),
        });
        const result = await response.json();
        if (result.pending) setPendingDeletion(true);
        if (!response.ok) throw Error(result.error || 'Could not delete this practice. Please retry.');
        setPendingDeletion(true);
        if (result.deleted) break;
        if (typeof result.remaining !== 'number' || result.remaining >= remaining) {
          throw Error('Cleanup could not advance. Retry deletion to finish.');
        }
        remaining = result.remaining;
        setMessage('Removing practice data… ' + remaining + ' items remaining.');
      }
      if (workspaceCookieValue(document.cookie) === workspaceId) {
        document.cookie = 'bankverto_ca_workspace=; Path=/; Max-Age=0; SameSite=Lax; Secure';
      }
      window.location.assign(new URL('/workspaces', window.location.origin).href);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete this practice. Please retry.');
      return false;
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className={styles.sections}>
      {(error || message || pendingDeletion) && (
        <div className={styles.feedbackStack}>
          {error && (
            <p className={`status warn ${styles.feedback}`} role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className={`status ok ${styles.feedback}`} role="status">
              {message}
            </p>
          )}
          {pendingDeletion && (
            <p className={`status warn ${styles.feedback}`} role="status">
              Deletion has started. This practice is reserved for cleanup; resume deletion below.
            </p>
          )}
        </div>
      )}

      {section === 'security' ? (
        <section id="sign-in" className={styles.group} aria-labelledby="ca-sessions-heading">
          <h2 id="ca-sessions-heading" className={styles.sectionHeading}>
            Sign-in &amp; active sessions
          </h2>
          <div className={styles.card}>
            <div className={styles.row}>
              <div className={styles.rowLabel}>
                <span className={styles.rowTitle}>Account security</span>
                <p className={styles.rowHelper}>
                  Password and active session controls are managed on your personal account, separate from this practice.
                </p>
              </div>
              <Link className={styles.capsuleLink} href="/settings?tab=security">
                Manage security
                <ArrowRight size={14} strokeWidth={2} aria-hidden="true" className={styles.arrowIcon} />
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section id="practice" className={styles.group} aria-labelledby="ca-workspace-heading">
            <h2 id="ca-workspace-heading" className={styles.sectionHeading}>
              Workspace
            </h2>
            <div className={styles.card}>
              {isOwner ? (
                <div className={styles.row}>
                  <label className={styles.rowLabel} htmlFor="practice-name">
                    <span className={styles.rowTitle}>Workspace name</span>
                    <p className={styles.rowHelper}>Shown across navigation, reports, and client exports.</p>
                  </label>
                  <form className={styles.inlineForm} onSubmit={rename} aria-busy={saving}>
                    <input
                      id="practice-name"
                      name="name"
                      className={styles.textInput}
                      minLength={2}
                      maxLength={100}
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={saving || removing || pendingDeletion}
                    />
                    <button
                      type="submit"
                      className={`${styles.actionBtn} ${isDirty ? styles.primaryBtn : ''}`}
                      disabled={saving || removing || pendingDeletion || !isDirty}
                    >
                      {saving ? 'Saving…' : 'Save'}
                    </button>
                  </form>
                </div>
              ) : (
                <div className={styles.row}>
                  <div className={styles.rowLabel}>
                    <span className={styles.rowTitle}>Workspace name</span>
                    <p className={styles.rowHelper}>Only the workspace owner can rename or delete this practice.</p>
                  </div>
                  <span className={styles.emailText}>{savedName}</span>
                </div>
              )}
            </div>
          </section>

          <section id="appearance" className={styles.group} aria-labelledby="ca-appearance-heading">
            <h2 id="ca-appearance-heading" className={styles.sectionHeading}>
              Appearance
            </h2>
            <div className={styles.card}>
              <div className={styles.row}>
                <div className={styles.rowLabel}>
                  <span className={styles.rowTitle}>Appearance</span>
                  <p className={styles.rowHelper}>System follows your device setting automatically.</p>
                </div>
                <ThemeSegmentedControl layoutId="ca-settings-theme-thumb" />
              </div>
            </div>
          </section>

          <section id="workspaces" className={styles.group} aria-labelledby="ca-workspaces-heading">
            <h2 id="ca-workspaces-heading" className={styles.sectionHeading}>
              Workspaces
            </h2>
            <div className={styles.card}>
              <div className={styles.row}>
                <div className={styles.rowLabel}>
                  <span className={styles.rowTitle}>Workspaces</span>
                  <p className={styles.rowHelper}>Switch between CA practices or return to all workspaces.</p>
                </div>
                <Link className={styles.capsuleLink} href="/workspaces?choose=1">
                  All workspaces
                  <ArrowRight size={14} strokeWidth={2} aria-hidden="true" className={styles.arrowIcon} />
                </Link>
              </div>
            </div>
          </section>

          <section id="privacy" className={styles.group} aria-labelledby="ca-legal-heading">
            <h2 id="ca-legal-heading" className={styles.sectionHeading}>
              Legal &amp; privacy
            </h2>
            <div className={styles.card}>
              <div className={styles.row}>
                <span className={styles.rowTitle}>Policies</span>
                <div className={styles.legalLinks}>
                  <Link className={styles.legalLink} href="/privacy#privacy-preferences">
                    Privacy
                  </Link>
                  <Link className={styles.legalLink} href="/terms">
                    Terms
                  </Link>
                  <Link className={styles.legalLink} href="/security">
                    Security
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {isOwner && (
            <section id="delete-workspace" className={styles.group} aria-labelledby="ca-danger-heading">
              <h2 id="ca-danger-heading" className={`${styles.sectionHeading} ${styles.dangerHeading}`}>
                Danger zone
              </h2>
              <div className={`${styles.dangerCard} ${styles.dangerTint}`}>
                <div className={styles.rowStacked}>
                  <div className={styles.rowLabel}>
                    <span className={styles.rowTitle}>Delete workspace</span>
                    <p className={styles.rowHelper}>
                      Permanently remove this practice’s clients, statements, source files, exports and team access. Your Personal workspace and other practices stay separate. Billing and audit history are retained.
                    </p>
                  </div>
                  <label className={styles.dangerField} htmlFor="delete-practice-name">
                    <span>
                      Type <strong>{savedName}</strong> to confirm
                    </span>
                    <input
                      id="delete-practice-name"
                      className={styles.textInput}
                      autoComplete="off"
                      value={confirmation}
                      onChange={(e) => setConfirmation(e.target.value)}
                      disabled={removing || saving}
                    />
                  </label>
                  <div>
                    <InlineConfirm
                      keepLabel="Keep workspace"
                      label={pendingDeletion ? 'Resume deletion' : 'Delete workspace'}
                      title={'Delete ' + savedName + '?'}
                      description="This permanently removes the data and files in this practice. You cannot undo this action."
                      confirmLabel="Delete workspace"
                      className={styles.dangerBtn}
                      disabled={confirmation !== savedName || saving}
                      busy={removing}
                      error={error}
                      onConfirm={remove}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
