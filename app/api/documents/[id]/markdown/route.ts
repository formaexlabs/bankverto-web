import {createClient} from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const privateHeaders = {'Cache-Control': 'private, no-store'};

export async function GET(_request: Request, {params}: {params: Promise<{id: string}>}) {
  const client = await createClient();
  const {data: {user}} = await client.auth.getUser();
  if (!user) return Response.json({error: 'Sign in to download the extraction.'}, {status: 401, headers: privateHeaders});

  const {id} = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({error: 'Extraction unavailable.'}, {status: 404, headers: privateHeaders});
  }

  const {data, error} = await client.from('document_markdown').select('markdown').eq('document_id', id).maybeSingle();
  if (error) return Response.json({error: 'Could not read the extraction.'}, {status: 503, headers: privateHeaders});
  if (!data) return Response.json({error: 'Extraction unavailable or expired.'}, {status: 404, headers: privateHeaders});

  return new Response(data.markdown, {
    headers: {
      ...privateHeaders,
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': 'attachment; filename="statement-extraction.md"',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
