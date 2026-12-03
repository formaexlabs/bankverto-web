/** Mechanical, print-press motion constants shared by the public site. */
export const MECHANICAL_EASE = [0.22, 1, 0.36, 1] as const;

export const TACTILE_SPRING = {type: 'spring', stiffness: 450, damping: 32, mass: 0.8} as const;

export const STAMP_SPRING = {type: 'spring', stiffness: 520, damping: 26} as const;
