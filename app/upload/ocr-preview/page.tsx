import {notFound} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import OcrPreview from './OcrPreview';

export const metadata = {
  title: 'OCR integration preview | Bankverto',
  robots: {index: false, follow: false},
};

export default async function OcrPreviewPage() {
  if (process.env.VERCEL_ENV === 'production') notFound();

  const supabase = await createClient();
  const {data: {user}, error} = await supabase.auth.getUser();
  if (error || !user || user.is_anonymous || user.app_metadata.bankverto_ocr_preview !== true) {
    notFound();
  }

  return <OcrPreview />;
}
