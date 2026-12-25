/** Standardized Apple-inspired spring presets (Motion / Framer Motion). */
export const SPRING_DEFAULT = {
  type: "spring",
  visualDuration: 0.4,
  bounce: 0,
} as const;

export const SPRING_MICRO = {
  type: "spring",
  visualDuration: 0.24,
  bounce: 0,
} as const;

export const SPRING_SHEET = {
  type: "spring",
  visualDuration: 0.4,
  bounce: 0.15,
} as const;

/** Legacy aliases retained during Phase 1 for existing callers. */
export const MECHANICAL_EASE = [0.22, 1, 0.36, 1] as const;

export const TACTILE_SPRING = SPRING_MICRO;

export const STAMP_SPRING = {
  type: "spring",
  stiffness: 520,
  damping: 26,
} as const;
