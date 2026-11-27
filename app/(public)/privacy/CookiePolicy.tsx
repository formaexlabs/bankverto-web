import TableFrame from "@/app/components/TableFrame";
import {AnalyticsPreferenceButton} from '../../components/OptionalAnalytics';

export default function CookiePolicy(){
 return <section aria-labelledby="cookies"><h2 id="cookies">Cookie policy</h2><p className="muted">Disclosure version: November 22, 2026</p><p>Necessary browser storage keeps sign-in and uploads working. If you choose, optional PostHog analytics measure broad page visits without collecting financial records. No advertising cookies are used.</p>
  <h3>Necessary storage</h3>
  <p>Only necessary cookies are set by Bankverto; these and essential browser storage keep sessions secure and let you resume uploads and exports. Optional analytics are off until you explicitly allow them. You can decline or change your preference at any time.</p>

  <h3>Storage used by Bankverto</h3>
  <p>Necessary browser storage supports secure account sessions, workspace selection, resumable file transfers, background exports and any preference retained from earlier visits. Blocking session cookies prevents sign-in.</p>
  <TableFrame label="Cookie details" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Name</th><th scope="col">Purpose</th><th scope="col">Duration</th></tr></thead><tbody>
   <tr><td data-label="Name">__Secure-bv-preview (limited trial, when enabled)</td><td data-label="Purpose">Necessary secure one-use verification ticket for the optional trial. No statement contents are stored in this cookie.</td><td data-label="Duration">Three minutes or until the trial is used.</td></tr>
   <tr><td data-label="Name">Supabase session cookies (sb-…)</td><td data-label="Purpose">Maintain and securely refresh your authenticated session.</td><td data-label="Duration">Up to 30 days per refreshed cookie; signing out or revoking sessions may end access sooner.</td></tr>
   <tr><td data-label="Name">bankverto_last_workspace</td><td data-label="Purpose">Remember whether you last used Personal finance or a CA workspace. The server checks workspace access again before opening it.</td><td data-label="Duration">Current browser session; cleared on sign-out.</td></tr>
   <tr><td data-label="Name">bankverto_ca_workspace</td><td data-label="Purpose">Remember the CA workspace you selected. Permissions are checked separately on the server.</td><td data-label="Duration">Current browser session.</td></tr>
   <tr><td data-label="Name">bankverto_analytics_consent (local storage)</td><td data-label="Purpose">Remember whether you allow optional PostHog analytics.</td><td data-label="Duration">Until you change the choice or clear browser storage.</td></tr>
   <tr><td data-label="Name">bankverto_analytics_visitor (local storage)</td><td data-label="Purpose">Random analytics-only identifier; created only after consent and deleted on refusal.</td><td data-label="Duration">Until you revoke consent or clear browser storage.</td></tr>
   <tr><td data-label="Name">bankverto_analytics_session (session storage)</td><td data-label="Purpose">Separate random identifier to measure an opted-in browsing session.</td><td data-label="Duration">Until the browser tab closes, or earlier if you revoke consent.</td></tr>
   <tr><td data-label="Name">bankverto_cookie_consent</td><td data-label="Purpose">Legacy notice preference from earlier visits; it does not enable optional tracking.</td><td data-label="Duration">Expires within 180 days of the earlier notice choice.</td></tr>
   <tr><td data-label="Name">bankverto:export:… (local storage)</td><td data-label="Purpose">Remember a background export reference so you can check it after leaving the page. It contains no transaction rows and does not grant access to another account.</td><td data-label="Duration">Removed on download, a failed or expired status check, or when you return to export controls after seven days.</td></tr>
   <tr><td data-label="Name">tus::… (local storage)</td><td data-label="Purpose">Remember resumable transfer information for an interrupted statement upload. Server authorization remains required.</td><td data-label="Duration">Removed after a successful transfer. Interrupted-transfer information remains until you resume successfully or clear browser storage.</td></tr>
  </tbody></table></TableFrame>

  <h3>Optional analytics</h3>
  <p>With your permission, Bankverto sends coarse page categories, workspace type, a random visitor/session ID and a limited referral category to PostHog in the United States. Page URLs are stripped of query strings and account, client, document and workspace identifiers. We do not send transaction rows, statement content, form values, names, emails, payment credentials or balances. We disable automatic click capture, recordings, heatmaps and console capture.</p>
  <p>These events are disabled until you choose Allow analytics. Refusing does not restrict Bankverto features. Your choice can be revised here:</p>
  <p><AnalyticsPreferenceButton/></p>
  <h3>Payment checkout</h3>
  <p>When you open payment checkout, Razorpay may use its own storage for payment security and completing your transaction. Its privacy and cookie notices apply to that checkout.</p>

  <h3>Browser controls</h3>
  <p>You can remove stored cookies and local data using your browser settings. Blocking necessary session cookies may prevent sign-in or interrupt uploads. Optional analytics are off unless you grant permission using the choice shown above.</p>
 </section>;
}
