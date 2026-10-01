import LegalLayout from '../components/LegalLayout';

export default function Cookies(){
 return <LegalLayout title="Cookie Policy">
  <h2>Cookie choices</h2>
  <p>Bankverto shows a cookie prompt when you first visit. You can accept the site's current cookie use or choose essential-only storage. Bankverto does not currently run optional advertising or audience-analytics cookies.</p>
  <p>You can reopen the cookie choices from <a href="/settings#privacy">Settings → Privacy & cookies</a>.</p>

  <h2>Storage used by Bankverto</h2>
  <p>Necessary browser storage supports secure account sessions, workspace selection, and your saved cookie preference. Blocking session cookies prevents sign-in.</p>
  <div className="table-wrap"><table><thead><tr><th>Name</th><th>Purpose</th><th>Duration</th></tr></thead><tbody>
   <tr><td>Supabase session cookies (sb-…)</td><td>Maintain and securely refresh your authenticated session.</td><td>Up to 400 days, refreshed while your session remains valid; cleared on sign-out or revocation.</td></tr>
   <tr><td>bankverto_ca_workspace</td><td>Remember the CA workspace you selected. Permissions are checked separately on the server.</td><td>Browser-defined workspace preference duration.</td></tr>
   <tr><td>bankverto_cookie_consent</td><td>Remember whether you accepted the current cookie notice or chose essential-only storage.</td><td>180 days.</td></tr>
  </tbody></table></div>

  <h2>Payment checkout</h2>
  <p>When you open payment checkout, Razorpay may use its own storage for payment security and completing your transaction. Its privacy and cookie notices apply to that checkout.</p>

  <h2>Your choices</h2>
  <p>You can change your Bankverto cookie choice from Settings or remove cookies in browser settings. Necessary authentication cookies remain required for signed-in features. If optional tracking is introduced later, Bankverto must keep it disabled until the applicable choice has been made.</p>
 </LegalLayout>;
}
