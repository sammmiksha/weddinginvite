import { useRef } from "react";
import { SplitText, useInView } from "./Motion";

const EASE = "cubic-bezier(0.22,1,0.36,1)";

/**
 * Hairline rules either side of a small diamond, drawn in the current text colour. The rules draw outward
 * from the diamond once in view (or when `show` turns true).
 */
export function Ornament({ className = "text-gold", show, delay = 0 }: { className?: string; show?: boolean; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const on = show ?? inView;
  const rule = (origin: string) => ({
    transform: `scaleX(${on ? 1 : 0})`,
    transformOrigin: origin,
    transition: `transform 1.4s ${EASE} ${delay + 0.25}s`,
  });
  return (
    <div ref={ref} className={`flex items-center justify-center gap-2.5 ${className}`} aria-hidden="true">
      <span className="h-px w-12 bg-gradient-to-r from-transparent to-current sm:w-16" style={rule("right")} />
      <span
        className="h-1.5 w-1.5 rounded-[2px] bg-current"
        style={{
          transform: `rotate(${on ? 45 : -135}deg) scale(${on ? 1 : 0})`,
          transition: `transform 1s ${EASE} ${delay}s`,
        }}
      />
      <span className="h-px w-12 bg-gradient-to-l from-transparent to-current sm:w-16" style={rule("left")} />
    </div>
  );
}

/** Section title: eyebrow rising in, capitals focusing in letter by letter, ornament drawing outward. */
export function SectionHeading({ eyebrow, title, className = "mb-10 sm:mb-14" }: { eyebrow?: string; title: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const on = useInView(ref, 0.4);
  return (
    <div ref={ref} className={`text-center ${className}`}>
      {eyebrow && <SplitText text={eyebrow} show={on} stagger={0.04} className="eyebrow block text-maroon/60" />}
      <h2 className="mt-3 font-display text-[2.1rem] font-light uppercase leading-tight tracking-[0.14em] text-maroon-deep sm:text-5xl">
        <SplitText text={title} by="char" effect="blur" show={on} delay={0.2} stagger={0.045} />
      </h2>
      <Ornament className="mt-4 text-gold" show={on} delay={0.7} />
    </div>
  );
}
