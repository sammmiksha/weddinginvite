import type { CSSProperties } from "react";
import { useReducedMotion } from "../useScrollProgress";

/** Blush petals drifting down: CSS only, a dozen at most. */
const PETALS = Array.from({ length: 12 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 9 + ((i * 7) % 8),
  duration: 13 + ((i * 5) % 9),
  delay: -((i * 2.3) % 14),
  sway: 18 + ((i * 11) % 26),
  hue: i % 3,
}));
const PETAL_TONES = ["#F2C4C6", "#E7A9B1", "#F7DCD9"];

/**
 * Pink petals drifting down the whole screen while the invitation is open, over the page and under the
 * navigation. Fixed to the viewport, so they fall the same on every section; nothing to click.
 */
export function Petals() {
  if (useReducedMotion()) return null;
  return (
    <div aria-hidden="true" className="petals pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {PETALS.map((p, i) => (
        <span
          key={i}
          className="petal"
          style={
            {
              left: `${p.left}%`,
              width: p.size,
              height: p.size * 0.72,
              background: PETAL_TONES[p.hue],
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              "--sway": `${p.sway}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
