import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(reducedMotionQuery);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
export const useReducedMotion = () =>
  useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia(reducedMotionQuery).matches);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 0 when the section's top reaches the top of the screen, 1 when its bottom reaches the bottom. */
export function pinnedProgress(rect: DOMRect, vh: number) {
  const travel = rect.height - vh;
  return travel > 0 ? clamp01(-rect.top / travel) : 1;
}

/** 0 when the element's top enters at the bottom of the screen, 1 when its bottom leaves at the top. */
function passageProgress(rect: DOMRect, vh: number) {
  return clamp01((vh - rect.top) / (vh + rect.height));
}

/** Re-measures `ref` with `measure` once per animation frame while the page scrolls or resizes. */
function useScrollMeasure(ref: RefObject<HTMLElement | null>, measure: (rect: DOMRect, vh: number) => number) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = ref.current;
      if (el) setProgress(measure(el.getBoundingClientRect(), window.innerHeight));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [ref, measure]);

  return progress;
}

/** How far the page has scrolled through a tall "pinned" section (see `pinnedProgress`). */
export const useScrollProgress = (ref: RefObject<HTMLElement | null>) => useScrollMeasure(ref, pinnedProgress);

/** How far an element has travelled through the viewport (see `passageProgress`); drives parallax. */
export const useViewProgress = (ref: RefObject<HTMLElement | null>) => useScrollMeasure(ref, passageProgress);

/** Eased 0→1 as `p` moves from `from` to `to`. */
export const ramp = (p: number, from: number, to: number) => {
  const t = clamp01((p - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/**
 * Scroll position `u` in whole steps (cards, frames) → displayed position that rests on each step for `hold`
 * of its share of the scroll and eases across to the next in between, so a phone guest who stops scrolling
 * lands on a whole card rather than between two.
 */
export const dwell = (u: number, hold = 0.4) => {
  const k = Math.floor(u);
  return k + ramp(u - k, hold / 2, 1 - hold / 2);
};
