'use client';
import {MotionConfig} from 'motion/react';
import type {ReactNode} from 'react';

/** Respects the visitor's reduced-motion setting for every animation beneath it. */
export default function PublicShell({children}: {children: ReactNode}) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
