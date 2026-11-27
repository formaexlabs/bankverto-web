import {cookies,headers} from 'next/headers';
import {notFound,redirect} from 'next/navigation';
import {anonymousPreviewConfig,PREVIEW_COOKIE} from '@/lib/anonymous-preview';
import PreviewUpload from './PreviewUpload';
import styles from '../Preview.module.css';
export const metadata={title:'Select a statement | Bankverto',robots:{index:false,follow:false}};
export default async function Page(){
 const config=anonymousPreviewConfig();
 if(!config||(await headers()).get('host')!==config.host)notFound();
 if(!/^[a-f0-9]{64}$/.test((await cookies()).get(PREVIEW_COOKIE)?.value||''))redirect('/try-converter');
 return <main className={styles.main}><a className={styles.back} href="/try-converter">← Verification</a>
  <h1>Choose one statement.</h1>
  <p>Your one-use verification is valid for three minutes. Only choose an authorized PDF (up to five pages), JPEG or PNG (3 MB or less). Password-protected documents require the signed-in workflow.</p>
  <PreviewUpload/>
  <p><a href="/privacy#anonymous-preview">Privacy notice</a> · <a href="/upload">Full signed-in conversion</a></p>
 </main>
}
