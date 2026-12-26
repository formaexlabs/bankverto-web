'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { SPRING_MICRO } from '@/lib/motion';
import styles from './SettingsLayout.module.css';

export type SettingsTabKey = 'general' | 'billing' | 'security' | 'support';

export default function SettingsTabs({
  label,
  path,
  tabs,
  active,
  query = {},
  layoutId = 'settings-tab-thumb',
}: {
  label: string;
  path: string;
  tabs: readonly (readonly [SettingsTabKey, string])[];
  active: SettingsTabKey;
  query?: Record<string, string | string[] | undefined>;
  layoutId?: string;
}) {
  return (
    <nav className={styles.tabBar} aria-label={label}>
      {tabs.map(([key, title]) => {
        const params = new URLSearchParams();
        for (const [name, value] of Object.entries(query)) {
          if (typeof value === 'string' && ['workspaceId', 'clientId'].includes(name)) {
            params.set(name, value);
          }
        }
        if (key !== 'general') params.set('tab', key);
        const search = params.toString();
        const href = search ? `${path}?${search}` : path;
        const selected = active === key;

        return (
          <Link
            key={key}
            href={href}
            className={styles.tabLink}
            aria-current={selected ? 'page' : undefined}
          >
            {selected ? (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_MICRO}
                className={styles.tabThumb}
                aria-hidden="true"
              />
            ) : null}
            <span className={styles.tabLabel}>{title}</span>
          </Link>
        );
      })}
    </nav>
  );
}
