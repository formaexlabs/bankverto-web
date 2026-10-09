import TableFrame from "@/app/components/TableFrame";
import LegalLayout from '../components/LegalLayout';

export default function Cookies(){
 return <LegalLayout title="Cookie Policy" version="October 5, 2026" summary="Bankverto currently uses necessary storage for sign-in, workspace selection and interrupted workflows. Optional advertising and audience-analytics cookies are not currently used. You can reopen your cookie choices from the footer.">
  <h2>Cookie choices</h2>
  <p>Bankverto shows a cookie prompt when you first visit. You can accept the site&apos;s current cookie use or choose essential-only storage. Bankverto does not currently run optional advertising or audience-analytics cookies.</p>
  <p>You can reopen the cookie choices from the Cookie Choices button in the footer or <a href="/settings#privacy">Settings → Privacy & cookies</a>.</p>

  <h2>Storage used by Bankverto</h2>
  <p>Necessary browser storage supports secure account sessions, workspace selection, resumable file transfers, background exports and your saved cookie preference. Blocking session cookies prevents sign-in.</p>
  <TableFrame label="Cookie details" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Name</th><th scope="col">Purpose</th><th scope="col">Duration</th></tr></thead><tbody>
   <tr><td data-label="Name">Supabase session cookies (sb-…)</td><td data-label="Purpose">Maintain and securely refresh your authenticated session.</td><td data-label="Duration">Up to 400 days, refreshed while your session remains valid; cleared on sign-out or revocation.</td></tr>
   <tr><td data-label="Name">bankverto_ca_workspace</td><td data-label="Purpose">Remember the CA workspace you selected. Permissions are checked separately on the server.</td><td data-label="Duration">Current browser session.</td></tr>
   <tr><td data-label="Name">bankverto_cookie_consent</td><td data-label="Purpose">Remember whether you accepted the current cookie notice or chose essential-only storage.</td><td data-label="Duration">180 days.</td></tr>
   <tr><td data-label="Name">bankverto:export:… (local storage)</td><td data-label="Purpose">Remember a background export reference so you can check it after leaving the page. It contains no transaction rows and does not grant access to another account.</td><td data-label="Duration">Removed on download, a failed or expired status check, or when you return to export controls after seven days.</td></tr>
   <tr><td data-label="Name">tus::… (local storage)</td><td data-label="Purpose">Remember resumable transfer information for an interrupted statement upload. Server authorization remains required.</td><td data-label="Duration">Removed after a successful transfer. Interrupted-transfer information remains until you resume successfully or clear browser storage.</td></tr>
  </tbody></table></TableFrame>

  <h2>Payment checkout</h2>
  <p>When you open payment checkout, Razorpay may use its own storage for payment security and completing your transaction. Its privacy and cookie notices apply to that checkout.</p>

  <h2>Your choices</h2>
  <p>You can change your Bankverto cookie choice from the footer or Settings, or remove cookies in browser settings. Necessary authentication cookies remain required for signed-in features. If optional tracking is introduced later, Bankverto must keep it disabled until the applicable choice has been made.</p>
 </LegalLayout>;
}
