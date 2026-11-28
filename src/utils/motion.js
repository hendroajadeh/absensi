import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * Trigger smooth scroll reveal on all elements matching the selector
 */
export function initScrollReveals(selector = '.scroll-reveal') {
  // Clear any existing ScrollTriggers with this selector to prevent duplicates
  ScrollTrigger.getAll().forEach((st) => {
    if (st.vars && st.vars.id && st.vars.id.startsWith('reveal-')) {
      st.kill();
    }
  });

  const elements = document.querySelectorAll(selector);
  elements.forEach((el, index) => {
    gsap.fromTo(
      el,
      {
        opacity: 0,
        y: 20,
      },
      {
        opacity: 1,
        y: 0,
        duration: 0.6,
        ease: 'power3.out',
        scrollTrigger: {
          id: `reveal-${index}`,
          trigger: el,
          start: 'top 90%',
          toggleActions: 'play none none none',
        },
      }
    );
  });

  ScrollTrigger.refresh();
}

/**
 * Framer Motion Animation Variants
 */
export const pageTransitionVariants = {
  initial: {
    opacity: 0,
    y: 12,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.35,
      ease: [0.25, 1, 0.5, 1],
    },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: {
      duration: 0.2,
      ease: 'easeIn',
    },
  },
};

export const listContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.05,
    },
  },
};

export const listItemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.35,
      ease: [0.25, 1, 0.5, 1],
    },
  },
};

export const cardEnterVariants = {
  hidden: { opacity: 0, scale: 0.98, y: 15 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      duration: 0.4,
      ease: [0.25, 1, 0.5, 1],
    },
  },
};

export const buttonMotion = {
  whileHover: { scale: 1.025, transition: { duration: 0.15 } },
  whileTap: { scale: 0.96, transition: { duration: 0.1 } },
};

export const pillMotion = {
  whileHover: { scale: 1.04, y: -1, transition: { duration: 0.15 } },
  whileTap: { scale: 0.95, transition: { duration: 0.1 } },
};
