import Link from 'next/link';
import {notFound} from 'next/navigation';
import PageHeader from '@/app/components/PageHeader';
import {gemmaCredentials, gemmaPilotAvailable, MAX_PAGES_PER_RUN} from '@/lib/gemma-ocr';
import GemmaPilot from './GemmaPilot';

export default function GemmaOcrPage() {
  if (!gemmaPilotAvailable()) notFound();
  const configured = Boolean(gemmaCredentials());
  return <main className="shell dashboard admin-page">
    <PageHeader iconKey="admin">
      <div><h1>Gemma OCR pilot</h1><p className="muted">Test transaction extraction with synthetic or approved sample statements.</p></div>
      <Link className="btn" href="/admin">Back to admin</Link>
    </PageHeader>
    {configured
      ? <GemmaPilot maxPages={MAX_PAGES_PER_RUN} />
      : <p className="status warn">Set BANKVERTO_GEMMA_ACCOUNT_ID and BANKVERTO_GEMMA_API_TOKEN in the Vercel environment to enable the pilot.</p>}
  </main>;
}
