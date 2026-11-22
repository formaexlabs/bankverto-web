import {notFound} from 'next/navigation';
import StatementConversionGuide from '../StatementConversionGuide';
import {statementConversionGuides} from '@/lib/statement-conversion-guides';
import {publicPageMetadata} from '@/lib/seo';

type Props = {params: Promise<{conversion: string}>};

function getGuide(slug: string) {
 const guide = statementConversionGuides.find(item => item.slug === slug);
 if (!guide) notFound();
 return guide;
}

export async function generateMetadata({params}: Props) {
 const guide = getGuide((await params).conversion);
 return publicPageMetadata({
  path: guide.path,
  title: guide.title + ' | Bankverto',
  description: guide.description,
 });
}

export default async function Page({params}: Props) {
 const guide = getGuide((await params).conversion);
 return <StatementConversionGuide guide={guide}/>;
}
