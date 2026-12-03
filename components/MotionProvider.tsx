'use client';
import {MotionConfig} from 'motion/react';
import type {ReactNode} from 'react';

/** App-wide motion policy: honour the visitor's reduced-motion setting everywhere. */
export default function MotionProvider({children}:{children:ReactNode}){
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
