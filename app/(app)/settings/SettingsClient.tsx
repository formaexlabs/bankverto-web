'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, ChevronRight } from 'lucide-react';
import { clearUploadResumeState } from '@/lib/upload-resume';
import { createClient } from '@/lib/supabase/browser';
import { ThemeSegmentedControl } from '@/app/components/ThemeToggle';
import SemanticPrivacyPreference from '@/app/components/SemanticPrivacyPreference';
import styles from '@/app/components/SettingsLayout.module.css';

export default function SettingsClient({
  email,
  emailConfirmed,
  createdAt,
  section = 'general',
}: {
  email: string;
  emailConfirmed: boolean;
  createdAt: string;
  section?: 'general' | 'security';
}) {
  const router = useRouter();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [globalSignOutPending, setGlobalSignOutPending] = useState(false);

  async function updatePassword(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setUpdating(true);
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) throw error;
      setPassword('');
      setConfirm('');
      setMessage('Password updated successfully.');
      setPasswordOpen(false);
    } catch {
      setError('Password could not be updated. Refresh the page and try again.');
    } finally {
      setUpdating(false);
    }
  }

  async function signOut(scope: 'local' | 'global') {
    clearUploadResumeState();
    setSigningOut(true);
    setError('');
    try {
      const { error } = await createClient().auth.signOut({ scope });
      if (error) throw error;
      router.replace('/');
      router.refresh();
    } catch {
      setError('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }

  const joined = new Date(createdAt).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  const passwordMismatch = Boolean(confirm && password !== confirm);
  const canSubmitPassword = !updating && !signingOut && password.length >= 8 && password === confirm;

  return (
    <div className={styles.sections}>
      {(error || message) && (
        <div className={styles.feedbackStack}>
          {error && (
            <div className={`status warn ${styles.feedback}`} role="alert">
              {error}
            </div>
          )}
          {message && (
            <div className={`status ok ${styles.feedback}`} role="status">
              {message}
            </div>
          )}
        </div>
      )}

      {section === 'security' ? (
        <>
          <section className={styles.group} aria-labelledby="personal-password-heading">
            <h2 id="personal-password-heading" className={styles.sectionHeading}>
              Password
            </h2>
            <div className={styles.card}>
              <div className={styles.disclosure} id="security">
                <button
                  type="button"
                  className={styles.disclosureTrigger}
                  aria-expanded={passwordOpen}
                  aria-controls="personal-password-panel"
                  onClick={() => setPasswordOpen((open) => !open)}
                >
                  <div className={styles.rowLabel}>
                    <span className={styles.rowTitle}>Change password</span>
                    <p className={styles.rowHelper}>Update the password used to sign in to your account.</p>
                  </div>
                  <ChevronRight
                    size={18}
                    strokeWidth={2}
                    aria-hidden="true"
                    className={`${styles.disclosureChevron} ${passwordOpen ? styles.disclosureChevronOpen : ''}`}
                  />
                </button>
                {passwordOpen && (
                  <div id="personal-password-panel" className={styles.disclosurePanel}>
                    <form onSubmit={updatePassword} className={styles.passwordForm} aria-busy={updating}>
                      <div className={styles.formGrid}>
                        <label className={styles.field}>
                          New password
                          <input
                            className={styles.textInput}
                            minLength={8}
                            maxLength={128}
                            required
                            type="password"
                            autoComplete="new-password"
                            value={password}
                            disabled={updating || signingOut}
                            onChange={(e) => setPassword(e.target.value)}
                          />
                        </label>
                        <label className={styles.field}>
                          Confirm password
                          <input
                            className={styles.textInput}
                            minLength={8}
                            maxLength={128}
                            required
                            type="password"
                            autoComplete="new-password"
                            value={confirm}
                            disabled={updating || signingOut}
                            aria-invalid={passwordMismatch}
                            aria-describedby="password-confirm-feedback"
                            onChange={(e) => setConfirm(e.target.value)}
                          />
                        </label>
                      </div>
                      <div className={styles.formFooter}>
                        <p id="password-confirm-feedback" className={styles.formHint} role="status" aria-live="polite">
                          {passwordMismatch
                            ? 'Passwords do not match.'
                            : 'Use at least 8 characters and enter the same password twice.'}
                        </p>
                        <button
                          className={`${styles.actionBtn} ${styles.primaryBtn}`}
                          disabled={!canSubmitPassword}
                        >
                          {updating ? 'Updating…' : 'Update password'}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section id="session" className={styles.group} aria-labelledby="personal-sessions-heading">
            <h2 id="personal-sessions-heading" className={styles.sectionHeading}>
              Sign-in &amp; active sessions
            </h2>
            <div className={styles.card}>
              <div className={styles.row}>
                <div className={styles.rowLabel}>
                  <span className={styles.rowTitle}>Signed-in session</span>
                  <p className={styles.rowHelper}>Sign out of this device.</p>
                </div>
                <button
                  className={styles.actionBtn}
                  type="button"
                  disabled={signingOut || updating}
                  onClick={() => void signOut('local')}
                >
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
              <div className={styles.row}>
                <div className={styles.rowLabel}>
                  <span className={styles.rowTitle}>All devices</span>
                  <p className={styles.rowHelper}>
                    Sign out everywhere, including this device, if a device is lost or shared. Other devices may remain signed in until their current session expires.
                  </p>
                </div>
                {globalSignOutPending ? (
                  <div className={styles.inlineActions}>
                    <button
                      className={styles.actionBtn}
                      type="button"
                      disabled={signingOut || updating}
                      onClick={() => setGlobalSignOutPending(false)}
                    >
                      Cancel
                    </button>
                    <button
                      className={`${styles.actionBtn} ${styles.primaryBtn}`}
                      type="button"
                      disabled={signingOut || updating}
                      onClick={() => void signOut('global')}
                    >
                      {signingOut ? 'Signing out…' : 'Confirm sign out everywhere'}
                    </button>
                  </div>
                ) : (
                  <button
                    className={styles.actionBtn}
                    type="button"
                    disabled={signingOut || updating}
                    onClick={() => setGlobalSignOutPending(true)}
                  >
                    Sign out on all devices
                  </button>
                )}
              </div>
            </div>
          </section>
        </>
      ) : (
        <>
          <section id="account" className={styles.group} aria-labelledby="personal-account-heading">
            <h2 id="personal-account-heading" className={styles.sectionHeading}>
              Account
            </h2>
            <div className={styles.card}>
              <div className={styles.row}>
                <span className={styles.rowTitle}>Email</span>
                <div className={styles.rowValue}>
                  <span className={styles.emailText}>{email}</span>
                  <span className={`${styles.statusPill} ${emailConfirmed ? styles.statusOk : styles.statusWarn}`}>
                    {emailConfirmed && <CheckCircle2 size={12} strokeWidth={2.2} aria-hidden="true" />}
                    {emailConfirmed ? 'Verified' : 'Verification pending'}
                  </span>
                </div>
              </div>
              <div className={styles.row}>
                <span className={styles.rowTitle}>Member since</span>
                <span className={styles.mutedValue}>{joined}</span>
              </div>
            </div>
          </section>

          <section id="appearance" className={styles.group} aria-labelledby="personal-appearance-heading">
            <h2 id="personal-appearance-heading" className={styles.sectionHeading}>
              Appearance
            </h2>
            <div className={styles.card}>
              <div className={styles.row}>
                <div className={styles.rowLabel}>
                  <span className={styles.rowTitle}>Appearance</span>
                  <p className={styles.rowHelper}>System follows your device setting automatically.</p>
                </div>
                <ThemeSegmentedControl layoutId="personal-settings-theme-thumb" />
              </div>
            </div>
          </section>

          <section id="workspaces" className={styles.group} aria-labelledby="personal-workspaces-heading">
            <h2 id="personal-workspaces-heading" className={styles.sectionHeading}>
              Workspaces
            </h2>
            <div className={styles.card}>
              <div className={styles.row}>
                <div className={styles.rowLabel}>
                  <span className={styles.rowTitle}>Workspaces</span>
                  <p className={styles.rowHelper}>Switch between your Personal workspace and CA practices.</p>
                </div>
                <Link className={styles.capsuleLink} href="/workspaces?choose=1">
                  All workspaces
                  <ArrowRight size={14} strokeWidth={2} aria-hidden="true" className={styles.arrowIcon} />
                </Link>
              </div>
            </div>
          </section>

          <section id="legal" className={styles.group} aria-labelledby="personal-legal-heading">
            <h2 id="personal-legal-heading" className={styles.sectionHeading}>
              Legal &amp; privacy
            </h2>
            <div className={styles.card}>
              <div className={styles.rowStacked}>
                <div className={styles.rowLabel}>
                  <span className={styles.rowTitle}>Enhanced AI processing</span>
                  <p className={styles.rowHelper}>
                    Manage optional enhanced AI processing for future uploads.
                  </p>
                </div>
                <div className={styles.semanticPreference}>
                  <SemanticPrivacyPreference />
                </div>
              </div>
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
        </>
      )}
    </div>
  );
}
