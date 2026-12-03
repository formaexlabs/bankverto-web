'use client';
import Link from 'next/link';
import {motion} from 'motion/react';
import type {ReactNode} from 'react';
import {TACTILE_SPRING} from '@/lib/motion';

const MotionLink = motion.create(Link);
type Variant = 'primary' | 'outline' | 'dark' | 'paper';

/** Capsule action with a tactile press detent. Labels stay short and literal. */
export default function CapsuleButton({href, children, variant = 'primary', large = false, className = ''}:
  {href: string; children: ReactNode; variant?: Variant; large?: boolean; className?: string}) {
  const cls = ['bv2-btn', large && 'bv2-btn-lg', variant === 'outline' && 'bv2-btn-outline', variant === 'dark' && 'bv2-btn-dark', variant === 'paper' && 'bv2-btn-paper', className]
    .filter(Boolean).join(' ');
  return <MotionLink href={href} className={cls} whileHover={{scale: 1.02}} whileTap={{scale: 0.96, y: 1}} transition={TACTILE_SPRING}>{children}</MotionLink>;
}
