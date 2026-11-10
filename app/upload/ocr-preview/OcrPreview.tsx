'use client';

import {useEffect, useState, type FormEvent} from 'react';
import {createClient} from '@/lib/supabase/browser';

const BUCKET = 'bv-statement-inputs';
const MAX_BYTES = 25 * 1024 * 1024;
const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];

type PreviewDocument = {id: string; object_key: string};
type Job = {status: string; error_code: string | null};
type Row = {
  row_number: number;
  transaction_date: string;
  description: string;
  direction: 'credit' | 'debit';
  amount: string;
  running_balance: string;
};

export default function OcrPreview() {
  const [file, setFile] = useState<File>();
  const [document, setDocument] = useState<PreviewDocument>();
  const [jobId, setJobId] = useState<string>();
  const [job, setJob] = useState<Job>();
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!jobId) return;
    const controller = new AbortController();
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout>;

    async function poll(id: string) {
      const {data, error} = await supabase.from('bv_jobs')
        .select('status,error_code').eq('document_id', id).abortSignal(controller.signal).maybeSingle();
      if (controller.signal.aborted) return;
      if (error || !data) {
        setMessage('Could not read the job. Retrying.');
      } else {
        setMessage('');
        setJob(data);
        if (data.status === 'verified') {
          const result = await supabase.from('bv_transactions')
            .select('row_number,transaction_date,description,direction,amount::text,running_balance::text')
            .eq('document_id', id).order('row_number').abortSignal(controller.signal);
          if (controller.signal.aborted) return;
          if (!result.error) {
            setRows(result.data as Row[]);
            return;
          }
          setMessage('Could not read the verified rows. Retrying.');
        }
        if (data.status === 'review' || data.status === 'failed') return;
      }
      timer = setTimeout(() => void poll(id), 5000);
    }

    void poll(jobId);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [jobId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || jobId || !file) return;
    if (!FILE_TYPES.includes(file.type) || file.size < 1 || file.size > MAX_BYTES) {
      setMessage('Choose a PDF, PNG or JPEG up to 25 MiB.');
      return;
    }

    const values = new FormData(event.currentTarget);
    const supabase = createClient();
    setSubmitting(true);
    setMessage('');
    try {
      let prepared = document;
      if (!prepared) {
        const {data, error} = await supabase.from('bv_documents').insert({
          date_order: values.get('dateOrder'),
          allow_ai: values.has('allowAi'),
        }).select('id,object_key').single();
        if (error) throw new Error('Could not initialize the preview upload.');
        prepared = data as PreviewDocument;
        setDocument(prepared);
      }
      const bucket = supabase.storage.from(BUCKET);
      const upload = await bucket.upload(prepared.object_key, file, {contentType: file.type, upsert: false});
      if (upload.error) {
        const {data: uploaded} = await bucket.exists(prepared.object_key);
        if (!uploaded) throw new Error('Could not upload the file. Retry with the same file.');
      }
      const {data: queued, error} = await supabase.rpc('bv_enqueue', {p_document: prepared.id});
      if (error || queued !== prepared.id) throw new Error('The file is saved. Retry to enqueue it.');
      setJobId(prepared.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not submit the preview file.');
    } finally {
      setSubmitting(false);
    }
  }

  const locked = submitting || Boolean(document);
  return (
    <main className="container">
      <h1>OCR integration preview</h1>
      <p>Use synthetic statements for this preview. Results stay in the standalone preview queue.</p>
      <form onSubmit={submit}>
        <label>
          Synthetic statement
          <input type="file" accept={FILE_TYPES.join(',')} disabled={locked} required={!document}
            onChange={event => setFile(event.currentTarget.files?.[0])} />
        </label>
        <label>
          Date order
          <select name="dateOrder" disabled={locked} defaultValue="dmy">
            <option value="dmy">Day, month, year</option>
            <option value="mdy">Month, day, year</option>
          </select>
        </label>
        <label>
          <input type="checkbox" name="allowAi" disabled={locked} />
          Allow Cloudflare to interpret anonymized token positions and categories
        </label>
        <button type="submit" className="btn primary" disabled={submitting || Boolean(jobId) || !file}>
          {submitting ? 'Submitting…' : document ? 'Retry submission' : 'Submit preview'}
        </button>
      </form>
      <p role="status">{message || (job ? `Job status: ${job.status}${job.error_code ? ` (${job.error_code})` : ''}` : jobId ? 'Waiting for the worker…' : '')}</p>
      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="table">
            <caption>Verified preview transactions</caption>
            <thead><tr><th>Date</th><th>Description</th><th>Direction</th><th>Amount</th><th>Balance</th></tr></thead>
            <tbody>{rows.map(row => (
              <tr key={row.row_number}>
                <td>{row.transaction_date}</td><td>{row.description}</td><td>{row.direction}</td>
                <td>{row.amount}</td><td>{row.running_balance}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </main>
  );
}
