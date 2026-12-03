import {Children, cloneElement, isValidElement, type ReactNode} from 'react';
import BusinessDisclosure from '@/app/components/BusinessDisclosure';
import SupportContact from '@/app/components/SupportContact';
import LegalToc from './LegalToc';

type Props = {title: string; children: ReactNode; summary?: string; version: string; reviewed?: string; showContact?: boolean; contents?: ReadonlyArray<{id: string; label: string}>};

/** Shared reading layout for legal and security pages: charcoal banner, sticky contents, cream reading panel. */
export default function LegalDocumentLayout({title, children, summary, version, reviewed, showContact = true, contents}: Props) {
  const headings: Array<{id: string; label: string}> = [];
  const body = Children.map(children, (child, index) => {
    if (!isValidElement<{id?: string; children?: ReactNode}>(child) || child.type !== 'h2') return child;
    const label = Children.toArray(child.props.children).filter(value => typeof value === 'string' || typeof value === 'number').join(' ');
    const id = child.props.id || 'section-' + index;
    if (label) headings.push({id, label});
    return cloneElement(child, {id});
  });
  const labels = new Map(contents?.map(item => [item.id, item.label]));
  const links = [...headings.map(item => ({...item, label: labels.get(item.id) || item.label})), ...(contents || []).filter(item => !headings.some(heading => heading.id === item.id))];
  return <main className="bv2-main legal-page">
    <header className="bv2-legal-banner on-dark" id="policy-top">
      <h1>{title}</h1>
      <dl><div><dt>Entity</dt><dd>Formaexlabs, Mumbai, India</dd></div><div><dt>Version</dt><dd>{version}</dd></div>{reviewed && reviewed !== version && <div><dt>Last reviewed</dt><dd>{reviewed}</dd></div>}</dl>
    </header>
    <div className="bv2-legal-grid">
      {links.length > 0 ? <LegalToc links={links} /> : <div />}
      <article className="bv2-reading">
        {summary && <aside className="bv2-callout" aria-label="Plain-English summary"><strong>In plain English: </strong>{summary}</aside>}
        {body}
        {showContact && <section aria-label="Contact"><BusinessDisclosure /><SupportContact /></section>}
      </article>
    </div>
  </main>;
}
