import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {anonymousPreviewConfig} from '@/lib/anonymous-preview';
import {ANONYMOUS_PREVIEW_ACTION,ANONYMOUS_PREVIEW_NOTICE} from '@/lib/anonymous-preview-contract';
import styles from './Preview.module.css';

export const metadata={title:'Limited statement preview | Bankverto',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{status?:string}>}){
 const config=anonymousPreviewConfig();
 if(!config||(await headers()).get('host')!==config.host)notFound();
 const status=(await searchParams).status;
 const nonce=(await headers()).get('x-nonce')||undefined;
 return <main className={styles.main}>
  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full document navigation must discard the challenge script */}
  <a className={styles.back} href="/">← Back to Bankverto</a>
  <h1>Try a limited statement preview.</h1>
  <p>Read up to five pages from one PDF or a JPEG/PNG under 3 MB, without an account. This preview returns up to 250 AI-read rows for you to check, not a saved ledger or verified accounting export. Availability is limited.</p>
  <p>Use a fictional or redacted example where possible. Never submit another person’s records without authority or any child’s records.</p>
  {status&&<p role="alert" className="status warn">{status==='capacity'?'The trial capacity or your daily allowance has been reached. Try later or use the signed-in workflow.':status==='verification'?'Check all confirmations and complete the human verification again.':'Preview verification is unavailable. Try again later.'}</p>}
  <form action="/api/anonymous-preview/verify" method="post" className={styles.panel}>
   <label><input type="checkbox" name="adult" value="yes" required/>I am at least 18 years old and eligible to use the service.</label>
   <label><input type="checkbox" name="authority" value="yes" required/>I am authorized to process the statement and it does not contain a child’s records.</label>
   <label><input type="checkbox" name="consent" value={ANONYMOUS_PREVIEW_NOTICE} required/>I understand and agree that the rendered statement pages and embedded text may be sent to Cloudflare Workers AI for extraction; the preview is not saved to a workspace. Cloudflare Turnstile verifies the request. Please read the privacy notice before choosing a file.</label>
   <p><a href="/privacy#anonymous-preview">Preview privacy notice</a> · <a href="/terms">Terms</a></p>
   <div className="cf-turnstile" data-sitekey={config.siteKey} data-action={ANONYMOUS_PREVIEW_ACTION} data-size="flexible"/>
   <button type="submit" className="btn primary">Verify and choose a file</button>
   <noscript>JavaScript is required for verification. No file is uploaded on this screen.</noscript>
  </form>
  {/* A full navigation separates the challenge script from file selection. */}
  <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" nonce={nonce} async defer/>
 </main>
}
