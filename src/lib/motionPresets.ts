import type { Transition, Variants } from 'motion/react';

export const OMEGA_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const AETHERION_SPRING: Transition = {
  type: 'spring',
  stiffness: 280,
  damping: 26,
  mass: 0.9,
};

export const PAGE_ENTER_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: OMEGA_EASE },
  },
};

export const HERO_CHAMBER_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 12, scale: 0.992 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.3, ease: OMEGA_EASE },
  },
};

export const STAGGER_GRID_VARIANTS: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.02,
    },
  },
};

export const KPI_CARD_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.22, ease: OMEGA_EASE },
  },
};

export const TIMELINE_ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, x: -6 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.2, ease: OMEGA_EASE },
  },
};

export const MODAL_BACKDROP_VARIANTS: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.16 } },
  exit: { opacity: 0, transition: { duration: 0.14 } },
};

export const MODAL_PANEL_VARIANTS: Variants = {
  hidden: { opacity: 0, scale: 0.98, y: 6 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: 0.18, ease: OMEGA_EASE },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: 4,
    transition: { duration: 0.12 },
  },
};

export const DRAWER_SLIDE_VARIANTS: Variants = {
  hidden: { opacity: 0, x: 18 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.22, ease: OMEGA_EASE },
  },
  exit: {
    opacity: 0,
    x: 18,
    transition: { duration: 0.16 },
  },
};

export const SECTION_REVEAL_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: OMEGA_EASE },
  },
};

