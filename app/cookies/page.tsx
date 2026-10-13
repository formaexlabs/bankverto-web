import TableFrame from "@/app/components/TableFrame";
import LegalLayout from '../components/LegalLayout';

export default function Cookies(){
 return <LegalLayout title="Cookie Policy" version="October 13, 2026" summary="Bankverto uses necessary cookies and local storage for sign-in, workspace selection and interrupted workflows. We do not currently set optional advertising or audience-analytics cookies.">
  <h2>Necessary storage</h2>
  <p>Only necessary cookies and browser storage are in use. They help keep sessions secure and allow you to resume uploads and exports. Because no optional tracking cookies are enabled, there is no separate consent banner to configure.</p>

  <h2>Storage used by Bankverto</h2>
  <p>Necessary browser storage supports secure account sessions, workspace selection, resumable file transfers, background exports and any preference retained from earlier visits. Blocking session cookies prevents sign-in.</p>
  <TableFrame label="Cookie details" className="table-wrap"><table className="mobile-card-table"><thead><tr><th scope="col">Name</th><th scope="col">Purpose</th><th scope="col">Duration</th></tr></thead><tbody>
   <tr><td data-label="Name">Supabase session cookies (sb-…)</td><td data-label="Purpose">Maintain and securely refresh your authenticated session.</td><td data-label="Duration">Up to 30 days per refreshed cookie; signing out or revoking sessions may end access sooner.</td></tr>
   <tr><td data-label="Name">bankverto_ca_workspace</td><td data-label="Purpose">Remember the CA workspace you selected. Permissions are checked separately on the server.</td><td data-label="Duration">Current browser session.</td></tr>
   <tr><td data-label="Name">bankverto_cookie_consent</td><td data-label="Purpose">Legacy notice preference from earlier visits; it does not enable optional tracking.</td><td data-label="Duration">Expires within 180 days of the earlier notice choice.</td></tr>
   <tr><td data-label="Name">bankverto:export:… (local storage)</td><td data-label="Purpose">Remember a background export reference so you can check it after leaving the page. It contains no transaction rows and does not grant access to another account.</td><td data-label="Duration">Removed on download, a failed or expired status check, or when you return to export controls after seven days.</td></tr>
   <tr><td data-label="Name">tus::… (local storage)</td><td data-label="Purpose">Remember resumable transfer information for an interrupted statement upload. Server authorization remains required.</td><td data-label="Duration">Removed after a successful transfer. Interrupted-transfer information remains until you resume successfully or clear browser storage.</td></tr>
  </tbody></table></TableFrame>

  <h2>Payment checkout</h2>
  <p>When you open payment checkout, Razorpay may use its own storage for payment security and completing your transaction. Its privacy and cookie notices apply to that checkout.</p>

  <h2>Browser controls</h2>
  <p>You can remove stored cookies and local data using your browser settings. Blocking necessary session cookies may prevent sign-in or interrupt uploads. If optional tracking is introduced, we will provide the applicable choice before enabling it.</p>
 </LegalLayout>;
}
