'use client';

import Link from 'next/link';
import {motion} from 'framer-motion';
import {SPRING_MICRO} from '@/lib/motion';

export type TransactionViewKey='all'|'credit'|'debit'|'review';

export default function TransactionsViewSegments({
  items,
  activeView,
}: {
  items: ReadonlyArray<{view: TransactionViewKey; label: string; href: string}>;
  activeView: TransactionViewKey;
}) {
  return (
    <nav className="tx-segmented-control" aria-label="Transaction views">
      {items.map(({view, label, href}) => {
        const isActive = activeView === view;
        return (
          <Link
            key={view}
            href={href}
            className={`tx-segment-item${isActive ? ' is-active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
          >
            {isActive && (
              <motion.span
                layoutId="tx-view-active-pill"
                className="tx-segment-pill"
                transition={SPRING_MICRO}
                aria-hidden="true"
              />
            )}
            <span className="tx-segment-label">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
